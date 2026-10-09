import { useEffect, useRef, useState } from 'react';
import { american, BOOK, fetchProp, isLimit, LabError, pct, PlayerHit, PropResult, Rate, searchPlayers, SeasonType, seasonTypeOptions, Sport, SportMeta } from './api';
import GameLogChart from './GameLogChart';
import { FreeLeftChip, LimitNotice } from './LimitNotice';

// The prop tool: a player, a stat, a line -> how often it hit, split every way a bettor
// asks (season or career, home/away, versus this opponent, the last N), the game log, and
// the market's number for that stat today. Every number is a box score or a price.

function RateCard({ label, r, side }: { label: string; r: Rate; side: string }) {
    const good = r.rate != null && r.rate >= 0.6;
    const bad = r.rate != null && r.rate <= 0.4;
    return (
        <div className={`lab-card ${good ? 'lab-good' : bad ? 'lab-bad' : ''}`}>
            <div className="lab-card-label">{label}</div>
            <div className="lab-card-value">{r.games ? pct(r.rate) : '—'}</div>
            <div className="lab-card-sub">{r.games ? `${r.hits} of ${r.games} ${side}` : 'no games'}{r.avg != null ? ` · avg ${r.avg.toFixed(1)}` : ''}</div>
        </div>
    );
}

export default function PropTool({ sport, meta }: { sport: Sport; meta: SportMeta }) {
    const [q, setQ] = useState('');
    const [hits, setHits] = useState<PlayerHit[]>([]);
    const [player, setPlayer] = useState<PlayerHit | null>(null);
    const [stat, setStat] = useState(meta.prop_stats[0]?.key ?? '');
    const [line, setLine] = useState<string>('');
    const [side, setSide] = useState<'over' | 'under'>('over');
    const [season, setSeason] = useState<string>(String(meta.seasons[0]?.season ?? ''));
    const [venue, setVenue] = useState<'all' | 'home' | 'away'>('all');
    const [opponent, setOpponent] = useState<string>('');
    const [last, setLast] = useState<string>('');
    // every counted game by default: a playoff or play-in game is as real a sample for a prop
    const [stype, setStype] = useState<SeasonType>('all');
    const [result, setResult] = useState<PropResult | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [limited, setLimited] = useState(false);
    const [showLog, setShowLog] = useState(false);
    const timer = useRef<number | null>(null);

    useEffect(() => { setPlayer(null); setHits([]); setQ(''); setResult(null); setStat(meta.prop_stats[0]?.key ?? ''); setSeason(String(meta.seasons[0]?.season ?? '')); setOpponent(''); }, [sport, meta]);

    useEffect(() => {
        if (timer.current) window.clearTimeout(timer.current);
        if (q.trim().length < 2) { setHits([]); return; }
        timer.current = window.setTimeout(() => {
            searchPlayers(sport, q).then(setHits).catch(() => setHits([]));
        }, 200);
    }, [q, sport]);

    const seasonNum = season === '' ? null : Number(season);
    const teams = seasonNum != null ? (meta.teams[String(seasonNum)] ?? []) : Object.values(meta.teams).flat().filter((t, i, a) => a.findIndex(x => x.team_id === t.team_id) === i).sort((a, b) => a.abbrev.localeCompare(b.abbrev));

    useEffect(() => {
        const ln = parseFloat(line);
        if (!player || !stat || isNaN(ln)) { setResult(null); return; }
        let alive = true;
        setBusy(true); setError(null); setLimited(false);
        fetchProp({ sport, player_id: player.player_id, stat, line: ln, side, season: seasonNum, home: venue === 'all' ? null : venue === 'home', opponent: opponent || null, last: last ? Number(last) : null, stype })
            .then(r => { if (alive) setResult(r); })
            .catch((e: LabError) => { if (alive) { setResult(null); if (isLimit(e)) setLimited(true); else setError(e.status === 401 ? 'Log in with Discord to use the Lab — free members get 3 players a day.' : e.status === 403 ? 'Lab Pro members only.' : e.message); } })
            .finally(() => { if (alive) setBusy(false); });
        return () => { alive = false; };
    }, [player, stat, line, side, seasonNum, venue, opponent, last, stype, sport]);

    const s = result?.summary;
    const m = result?.market;

    return (
        <div className="lab-tool">
            <div className="lab-controls">
                <div className="lab-field lab-field-wide">
                    <label>Player</label>
                    {player ? (
                        <div className="lab-chip">
                            <b>{player.name}</b>{player.position ? ` · ${player.position}` : ''}{player.team ? ` · ${player.team}` : ''}
                            <button className="lab-chip-x" onClick={() => { setPlayer(null); setResult(null); }} aria-label="clear">×</button>
                        </div>
                    ) : (
                        <div className="lab-search">
                            <input value={q} onChange={e => setQ(e.target.value)} placeholder={`Search ${meta.name} players`} autoFocus />
                            {hits.length > 0 && (
                                <ul className="lab-search-list">
                                    {hits.map(h => (
                                        <li key={h.player_id} onClick={() => { setPlayer(h); setHits([]); setQ(''); }}>
                                            <b>{h.name}</b> <span className="lab-muted">{h.position ?? ''} {h.team ?? ''} · {h.games} games{h.last_game ? ` · last ${h.last_game}` : ''}</span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    )}
                </div>
                <div className="lab-field">
                    <label>Stat</label>
                    <select value={stat} onChange={e => setStat(e.target.value)}>
                        {meta.prop_stats.map(st => <option key={st.key} value={st.key}>{st.label}</option>)}
                    </select>
                </div>
                <div className="lab-field lab-field-narrow">
                    <label>Line</label>
                    <input type="number" step="0.5" value={line} onChange={e => setLine(e.target.value)} placeholder="e.g. 24.5" />
                </div>
                <div className="lab-field lab-field-narrow">
                    <label>Last</label>
                    <select value={last} onChange={e => setLast(e.target.value)}>
                        <option value="">All</option><option value="5">5</option><option value="10">10</option><option value="20">20</option><option value="50">50</option>
                    </select>
                </div>
                <div className="lab-field lab-field-narrow">
                    <label>Side</label>
                    <div className="lab-toggle">
                        <button className={side === 'over' ? 'on' : ''} onClick={() => setSide('over')}>Over</button>
                        <button className={side === 'under' ? 'on' : ''} onClick={() => setSide('under')}>Under</button>
                    </div>
                </div>
                <div className="lab-field">
                    <label>Season</label>
                    <select value={season} onChange={e => { setSeason(e.target.value); setOpponent(''); }}>
                        <option value="">Career (all seasons)</option>
                        {meta.seasons.map(se => <option key={se.season} value={se.season}>{se.label}</option>)}
                    </select>
                </div>
                <div className="lab-field">
                    <label>Games</label>
                    <select value={stype} onChange={e => setStype(e.target.value as SeasonType)}>
                        {seasonTypeOptions(sport).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                </div>
                <div className="lab-field lab-field-narrow">
                    <label>Venue</label>
                    <select value={venue} onChange={e => setVenue(e.target.value as any)}>
                        <option value="all">All</option><option value="home">Home</option><option value="away">Away</option>
                    </select>
                </div>
                <div className="lab-field">
                    <label>Opponent</label>
                    <select value={opponent} onChange={e => setOpponent(e.target.value)}>
                        <option value="">Any</option>
                        {teams.map(t => <option key={t.team_id} value={t.team_id}>{t.abbrev} · {t.name}</option>)}
                    </select>
                </div>
            </div>

            {!player && <div className="lab-empty">Pick a player, a stat and a line. Every season in the warehouse, back to 2016.</div>}
            {player && !line && <div className="lab-empty">Enter a line to see how often {player.name} has gone {side} it.</div>}
            {error && <div className="lab-error">{error}</div>}
            {limited && <LimitNotice what="players" />}
            {busy && <div className="lab-muted">Loading…</div>}

            {result && s && (
                <>
                    <div className="lab-headline">
                        <b>{result.player.name}</b> {result.stat.label} <b>{side} {result.line}</b>
                        <span className="lab-muted"> · {seasonNum == null ? 'career' : meta.seasons.find(x => x.season === seasonNum)?.label}{stype !== 'all' ? ` · ${seasonTypeOptions(sport).find(o => o.value === stype)?.label.toLowerCase()}` : ''}{venue !== 'all' ? ` · ${venue}` : ''}{opponent ? ` · vs ${teams.find(t => t.team_id === opponent)?.abbrev ?? opponent}` : ''}{last ? ` · last ${last}` : ''}</span>
                    </div>
                    <div className="lab-cards">
                        <RateCard label={seasonNum == null ? 'Career' : 'Season'} r={s.all} side={side} />
                        <RateCard label="Last 5" r={s.last5} side={side} />
                        <RateCard label="Last 10" r={s.last10} side={side} />
                        <RateCard label="Last 20" r={s.last20} side={side} />
                        <RateCard label="Home" r={s.home} side={side} />
                        <RateCard label="Away" r={s.away} side={side} />
                        <div className={`lab-card lab-market ${m?.nearest ? '' : 'lab-market-none'}`}>
                            <div className="lab-card-label">Market today</div>
                            {m?.nearest ? (
                                <>
                                    <div className="lab-card-value">{pct(side === 'over' ? m.nearest.fair_over : m.nearest.fair_under)}</div>
                                    <div className="lab-card-sub">
                                        fair {side} at line {m.nearest.line}{m.nearest.line !== result.line ? ' (nearest quoted)' : ''} · {m.nearest.source}
                                        <br />
                                        {(side === 'over' ? m.nearest.best_over : m.nearest.best_under) ? `best ${side} ${american((side === 'over' ? m.nearest.best_over : m.nearest.best_under)![0])} at ${BOOK[(side === 'over' ? m.nearest.best_over : m.nearest.best_under)![1]] ?? ''}` : 'no sportsbook price logged'}
                                    </div>
                                </>
                            ) : (
                                <div className="lab-card-sub">not quoted today</div>
                            )}
                        </div>
                    </div>

                    {m && m.lines.length > 1 && (
                        <div className="lab-lines">
                            <span className="lab-muted">Lines quoted today (alternates anchored to the sharp main line): </span>
                            {m.lines.map(l => (
                                <button key={l.line} className={`lab-line-pill ${l.line === result.line ? 'on' : ''} ${l.label ? `lab-pill-${l.label}` : ''}`} onClick={() => setLine(String(l.line))} title={l.source}>
                                    {l.line} <span className="lab-muted">o {pct(l.fair_over)} / u {pct(l.fair_under)}</span>
                                </button>
                            ))}
                        </div>
                    )}

                    <GameLogChart rows={result.rows} line={result.line} side={side} />

                    {seasonNum == null && s.by_season.length > 1 && (
                        <table className="lab-table lab-table-compact">
                            <thead><tr><th>Season</th><th>Games</th><th>Hits</th><th>Rate</th><th>Avg</th></tr></thead>
                            <tbody>
                                {s.by_season.map(b => (
                                    <tr key={b.season}><td>{b.label}</td><td>{b.games}</td><td>{b.hits}</td><td className={b.rate != null && b.rate >= 0.6 ? 'pos' : b.rate != null && b.rate <= 0.4 ? 'neg' : ''}>{pct(b.rate)}</td><td>{b.avg?.toFixed(1) ?? '—'}</td></tr>
                                ))}
                            </tbody>
                        </table>
                    )}

                    <div className="lab-log-head">
                        <span className="lab-muted">{result.rows.length} games</span>
                        <button className="lab-link" onClick={() => setShowLog(v => !v)}>{showLog ? 'hide game log' : 'show game log'}</button>
                    </div>
                    {showLog && (
                        <table className="lab-table lab-table-compact">
                            <thead><tr><th>Date</th><th>Opp</th><th>Score</th><th>{result.stat.label}</th><th></th></tr></thead>
                            <tbody>
                                {result.rows.map((r, i) => (
                                    <tr key={i}>
                                        <td>{r.date}</td><td>{r.home ? 'vs' : '@'} {r.opp ?? ''}</td><td>{r.score ?? ''}</td><td><b>{r.value ?? '—'}</b></td>
                                        <td className={r.hit === 'hit' ? 'pos' : r.hit === 'miss' ? 'neg' : 'lab-muted'}>{r.hit ?? ''}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                    <div className="lab-fine">Hit = the box score cleared the line; pushes are left out of the rate. Fair = sharp consensus with the vig removed. Data, not a pick. 21+.</div>
                    <FreeLeftChip left={result.free_left} />
                </>
            )}
        </div>
    );
}
