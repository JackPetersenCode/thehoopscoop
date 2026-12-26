import { useEffect, useRef, useState } from 'react';
import {
    american, BOOK, fairOdds, fetchLadder, fetchLog, fetchParlay, FairResult, isLimit, LabError, Ladder, LogResult,
    Meta, ParlayLegIn, ParlayResult, pct, PlayerHit, Rung, RungLabel, searchPlayers, Sport, SPORTS,
} from './api';
import LadderTable, { LabelTag, Legend, ev } from './LadderTable';
import { FreeLeftChip, LimitNotice } from './LimitNotice';

// Price check: the Discord bots (/fair, /parlay, /log) behind a UI, so nobody has to type
// a command. Every answer is the market's number — fair probability with the vig removed,
// what a slip should pay — never a pick. The ladder (2026-10-08) is the fix for guessing:
// instead of typing a line and hoping a book quotes it, you see every line the books
// quote, each with a fair price anchored to the sharp consensus at the main line.
// Metering: a ladder is one lookup per player+stat; clicking its rungs is free.

function PlayerInput({ sport, value, onChange, placeholder }: { sport: Sport; value: string; onChange: (v: string) => void; placeholder?: string }) {
    const [hits, setHits] = useState<PlayerHit[]>([]);
    const [open, setOpen] = useState(false);
    const timer = useRef<number | null>(null);

    useEffect(() => {
        if (timer.current) window.clearTimeout(timer.current);
        if (!open || value.trim().length < 2) { setHits([]); return; }
        timer.current = window.setTimeout(() => {
            searchPlayers(sport, value).then(h => setHits(h)).catch(() => setHits([]));
        }, 200);
    }, [value, sport, open]);

    return (
        <div className="lab-search">
            <input value={value} placeholder={placeholder ?? 'Player name'}
                   onChange={e => { onChange(e.target.value); setOpen(true); }}
                   onBlur={() => window.setTimeout(() => setOpen(false), 150)} />
            {open && hits.length > 0 && (
                <ul className="lab-search-list">
                    {hits.map(h => (
                        <li key={h.player_id} onMouseDown={() => { onChange(h.name); setOpen(false); }}>
                            <b>{h.name}</b> <span className="lab-muted">{h.position ?? ''} {h.team ?? ''}</span>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

function errText(e: unknown): string {
    if (e instanceof LabError) {
        if (e.status === 401) return 'Log in with Discord to use the tools (3 free checks a day).';
        return e.message;
    }
    return 'Something went wrong. Try again.';
}

function evLine(side: string, p: number, best: [number, string] | null, label?: RungLabel) {
    if (!best) return null;
    const e = ev(p, best)!;
    if (label === 'estimate') {
        // the gap to an estimate is as likely the estimate's error as the book's: no call-out
        return <div className="lab-muted">{side} at {american(best[0])} ({BOOK[best[1]] ?? best[1]}) — an estimate this far from the main line is a guide, not an edge.</div>;
    }
    return (
        <div className={e >= 0.05 ? 'pos' : e >= 0 ? '' : 'lab-muted'}>
            {side} at {american(best[0])} ({BOOK[best[1]] ?? best[1]}): <b>{(e >= 0 ? '+' : '') + (e * 100).toFixed(1)}% vs fair</b>{e >= 0.05 ? ' ← worth a look' : ''}
        </div>
    );
}

// One line's full answer: both sides, fair odds, best prices, how each price compares.
function RungDetail({ player, stat, line, pOver, pUnder, bestOver, bestUnder, label, source }:
    { player: string; stat: string; line: number; pOver: number; pUnder: number; bestOver: [number, string] | null; bestUnder: [number, string] | null; label?: RungLabel; source?: string }) {
    return (
        <div className="lab-check-result">
            <div className="lab-headline"><b>{player}</b> {stat} <b>{line}</b> {label && <LabelTag label={label} />}</div>
            <div className="lab-cards">
                <div className="lab-card"><div className="lab-card-label">Fair over</div><div className="lab-card-value">{pct(pOver)}</div><div className="lab-card-sub">fair odds {fairOdds(pOver)}</div></div>
                <div className="lab-card"><div className="lab-card-label">Fair under</div><div className="lab-card-value">{pct(pUnder)}</div><div className="lab-card-sub">fair odds {fairOdds(pUnder)}</div></div>
                <div className="lab-card lab-market">
                    <div className="lab-card-label">Best prices</div>
                    <div className="lab-card-sub">
                        {bestOver ? `over ${american(bestOver[0])} at ${BOOK[bestOver[1]] ?? bestOver[1]}` : 'no over price at this line'}<br />
                        {bestUnder ? `under ${american(bestUnder[0])} at ${BOOK[bestUnder[1]] ?? bestUnder[1]}` : 'no under price at this line'}
                    </div>
                </div>
            </div>
            {evLine('Over', pOver, bestOver, label)}
            {evLine('Under', pUnder, bestUnder, label)}
            {source && <div className="lab-fine">Source: {source}.</div>}
        </div>
    );
}

function matchup(l: Ladder): string {
    if (!l.game) return '';
    const when = l.game.commence_ts ? new Date(l.game.commence_ts).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : '';
    return `${l.game.away ?? ''} @ ${l.game.home ?? ''}${when ? ` · ${when}` : ''}`;
}

// ---------------------------------------------------------------- /fair (the ladder)
function FairTab({ sport, meta }: { sport: Sport; meta: Meta }) {
    const stats = meta.sports[sport].prop_stats;
    const [player, setPlayer] = useState('');
    const [stat, setStat] = useState(stats[0]?.key ?? '');
    const [line, setLine] = useState('');
    const [ladder, setLadder] = useState<(Ladder & { typed?: FairResult | null }) | null>(null);
    const [picked, setPicked] = useState<Rung | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [limited, setLimited] = useState(false);
    const [busy, setBusy] = useState(false);

    useEffect(() => { setStat(stats[0]?.key ?? ''); setLadder(null); setPicked(null); setError(null); }, [sport]);

    const run = () => {
        if (!player.trim()) { setError('Give a player and a stat; the line is optional.'); return; }
        const ln = line.trim() === '' ? null : parseFloat(line);
        if (ln !== null && isNaN(ln)) { setError('The line must be a number, like 24.5.'); return; }
        setBusy(true); setError(null); setLimited(false); setPicked(null);
        fetchLadder({ sport, player: player.trim(), stat, line: ln })
            .then(l => { setLadder(l); const m = l.rungs.find(r => r.main); if (!l.typed && m) setPicked(m); })
            .catch(e => { setLadder(null); if (isLimit(e)) setLimited(true); else setError(errText(e)); })
            .finally(() => setBusy(false));
    };

    const statLabel = stats.find(s => s.key === stat)?.label ?? stat;
    const shown = picked ?? null;

    return (
        <div>
            <div className="lab-controls">
                <div className="lab-field lab-field-wide"><label>Player</label><PlayerInput sport={sport} value={player} onChange={setPlayer} /></div>
                <div className="lab-field"><label>Stat</label>
                    <select value={stat} onChange={e => setStat(e.target.value)}>{stats.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}</select>
                </div>
                <div className="lab-field lab-field-narrow"><label>Line (optional)</label><input type="number" step="0.5" value={line} onChange={e => setLine(e.target.value)} placeholder="any" /></div>
                <div className="lab-field lab-field-narrow"><label>&nbsp;</label><button className="lab-go" onClick={run} disabled={busy}>{busy ? '…' : 'Show the ladder'}</button></div>
            </div>
            {error && <div className="lab-error">{error}</div>}
            {limited && <LimitNotice what="price checks" />}
            {ladder && !ladder.rungs.length && <div className="lab-empty">{ladder.note ?? 'Nobody is quoting that prop right now (or the name/stat didn’t match).'}</div>}
            {ladder && ladder.rungs.length > 0 && (
                <>
                    <div className="lab-headline">
                        <b>{ladder.player}</b> {statLabel} <span className="lab-muted">· {matchup(ladder)}</span>
                        {ladder.main_line != null && <span className="lab-muted"> · main line {ladder.main_line}{ladder.sharp_main != null ? ` (sharp: over ${pct(ladder.sharp_main)}, ${fairOdds(ladder.sharp_main)})` : ''}</span>}
                    </div>
                    {ladder.typed && (
                        <RungDetail player={ladder.player} stat={statLabel} line={ladder.typed.line} pOver={ladder.typed.p_over} pUnder={ladder.typed.p_under}
                                    bestOver={ladder.typed.best_over} bestUnder={ladder.typed.best_under} label={ladder.typed.label} source={ladder.typed.source} />
                    )}
                    {!ladder.typed && ladder.note && <div className={ladder.n_books === 0 ? 'lab-fine' : 'lab-error'}>{ladder.note}</div>}
                    {!ladder.typed && shown && (
                        <RungDetail player={ladder.player} stat={statLabel} line={shown.line} pOver={shown.fair_over} pUnder={shown.fair_under}
                                    bestOver={shown.best_over} bestUnder={shown.best_under} label={shown.label} />
                    )}
                    <div className="lab-log-head"><span className="lab-muted">Every line the books quote today · click a row for its full answer</span></div>
                    <LadderTable ladder={ladder} selected={ladder.typed ? null : shown?.line ?? null} onPick={r => { setPicked(r); setLadder({ ...ladder, typed: null }); }} />
                    <Legend />
                    <div className="lab-fine">Fair = sharp consensus with the vig removed at the main line; alternate lines are anchored to it. Data, not a pick. 21+.</div>
                    <FreeLeftChip left={ladder.free_left} />
                </>
            )}
        </div>
    );
}

// ---------------------------------------------------------------- /parlay
const emptyLeg = (sport: Sport, meta: Meta): ParlayLegIn => ({ sport, player: '', stat: meta.sports[sport].prop_stats[0]?.key ?? '', line: NaN, side: 'over' });

function LegLines({ leg, onPick }: { leg: ParlayLegIn; onPick: (line: number) => void }) {
    const [lad, setLad] = useState<Ladder | null>(null);
    const [busy, setBusy] = useState(false);
    const [msg, setMsg] = useState<string | null>(null);
    const [limited, setLimited] = useState(false);
    const load = () => {
        setBusy(true); setMsg(null);
        fetchLadder({ sport: leg.sport, player: leg.player.trim(), stat: leg.stat })
            .then(l => { setLad(l); if (!l.rungs.length) setMsg(l.note ?? 'not quoted'); })
            .catch(e => { if (isLimit(e)) setLimited(true); else setMsg(errText(e)); })
            .finally(() => setBusy(false));
    };
    if (limited) return <LimitNotice what="price checks" />;
    if (!lad) return <button className="lab-link" onClick={load} disabled={busy || !leg.player.trim()}>{busy ? '…' : 'quoted lines ▾'}</button>;
    if (!lad.rungs.length) return <span className="lab-muted">{msg ?? 'not quoted'}</span>;
    return (
        <select value={isNaN(leg.line) ? '' : leg.line} onChange={e => onPick(parseFloat(e.target.value))}>
            <option value="">pick a quoted line</option>
            {lad.rungs.map(r => <option key={r.line} value={r.line}>{r.line}{r.main ? ' (main)' : ''} · o {pct(r.fair_over)} / u {pct(r.fair_under)} · {r.label === 'sharp' ? 'sharp' : r.label === 'anchored' ? 'anchored' : 'estimate'}{r.pickem?.length ? ' · ' + r.pickem.map(p => BOOK[p.book] ?? p.book).join('/') : ''}{r.n_books === 0 ? ' · no sportsbook' : ''}</option>)}
        </select>
    );
}

function ParlayTab({ sport, meta }: { sport: Sport; meta: Meta }) {
    const [legs, setLegs] = useState<ParlayLegIn[]>([emptyLeg(sport, meta), emptyLeg(sport, meta)]);
    const [payout, setPayout] = useState('');
    const [result, setResult] = useState<ParlayResult | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [limited, setLimited] = useState(false);
    const [busy, setBusy] = useState(false);

    const set = (i: number, patch: Partial<ParlayLegIn>) => setLegs(ls => ls.map((l, j) => {
        if (j !== i) return l;
        const next = { ...l, ...patch };
        if (patch.sport && patch.sport !== l.sport) next.stat = meta.sports[patch.sport].prop_stats[0]?.key ?? '';
        return next;
    }));

    const run = () => {
        const ready = legs.filter(l => l.player.trim() && !isNaN(l.line));
        if (ready.length < 2) { setError('A slip needs at least 2 complete legs (player, stat and line).'); return; }
        setBusy(true); setError(null); setLimited(false);
        const pay = parseFloat(payout);
        fetchParlay(ready, isNaN(pay) ? null : pay)
            .then(r => setResult(r))
            .catch(e => { setResult(null); if (isLimit(e)) setLimited(true); else setError(errText(e)); })
            .finally(() => setBusy(false));
    };

    return (
        <div>
            {legs.map((l, i) => (
                <div className="lab-controls lab-leg" key={i}>
                    <div className="lab-field lab-field-narrow"><label>Sport</label>
                        <select value={l.sport} onChange={e => set(i, { sport: e.target.value as Sport })}>{SPORTS.map(s => <option key={s} value={s}>{s.toUpperCase()}</option>)}</select>
                    </div>
                    <div className="lab-field lab-field-wide"><label>Player</label><PlayerInput sport={l.sport} value={l.player} onChange={v => set(i, { player: v })} /></div>
                    <div className="lab-field"><label>Stat</label>
                        <select value={l.stat} onChange={e => set(i, { stat: e.target.value })}>{meta.sports[l.sport].prop_stats.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}</select>
                    </div>
                    <div className="lab-field lab-field-narrow"><label>Line</label><input type="number" step="0.5" value={isNaN(l.line) ? '' : l.line} onChange={e => set(i, { line: parseFloat(e.target.value) })} /></div>
                    <div className="lab-field"><label>Quoted lines</label><LegLines key={`${l.sport}:${l.player}:${l.stat}`} leg={l} onPick={ln => set(i, { line: ln })} /></div>
                    <div className="lab-field lab-field-narrow"><label>Side</label>
                        <div className="lab-toggle">
                            <button className={l.side === 'over' ? 'on' : ''} onClick={() => set(i, { side: 'over' })}>O</button>
                            <button className={l.side === 'under' ? 'on' : ''} onClick={() => set(i, { side: 'under' })}>U</button>
                        </div>
                    </div>
                    {legs.length > 2 && <button className="lab-chip-x" onClick={() => setLegs(ls => ls.filter((_, j) => j !== i))} aria-label="remove leg">×</button>}
                </div>
            ))}
            <div className="lab-controls">
                <button className="lab-link" onClick={() => setLegs(ls => [...ls, emptyLeg(sport, meta)])} disabled={legs.length >= 10}>+ add a leg</button>
                <div className="lab-field lab-field-narrow"><label>Payout (optional)</label><input type="number" step="0.1" value={payout} onChange={e => setPayout(e.target.value)} placeholder="e.g. 5.2x" /></div>
                <div className="lab-field lab-field-narrow"><label>&nbsp;</label><button className="lab-go" onClick={run} disabled={busy}>{busy ? '…' : 'Price the slip'}</button></div>
            </div>
            {error && <div className="lab-error">{error}</div>}
            {limited && <LimitNotice what="price checks" />}
            {result && !result.ok && (
                <div className="lab-error">
                    Nobody is quoting: {(result.missing ?? []).map(m => `${m.sport} ${m.player} ${m.stat} ${m.line}`).join('; ')}.
                    Check the name, use the book&apos;s stat wording, or pick a quoted line.
                </div>
            )}
            {result && result.ok && (
                <div className="lab-check-result">
                    <div className="lab-headline"><b>{result.legs!.length}-leg slip</b> — fair chance all hit: <b>{pct(result.joint!, 1)}</b> → fair payout <b>{result.fair_payout!.toFixed(1)}x</b> ({american(result.fair_payout!)})</div>
                    <ul className="lab-leg-list">
                        {result.legs!.map((l, i) => (
                            <li key={i}>{l.sport.toUpperCase()} <b>{l.player}</b> {l.stat} {l.side} {l.line}: fair {pct(l.p)} ({fairOdds(l.p)}){l.best ? ` · best ${american(l.best[0])} at ${BOOK[l.best[1]] ?? l.best[1]}` : ''}{l.source && !l.source.startsWith('sharp anchor') && !l.source.startsWith('consensus') ? <span className="lab-muted"> · {l.source.replace(', calibrated', '')}</span> : null}</li>
                        ))}
                    </ul>
                    {result.best_product != null && <div>Best prices multiplied: <b>{result.best_product.toFixed(1)}x</b> {result.best_product > result.fair_payout! ? '— above fair' : '— below fair'}</div>}
                    {result.ev != null && <div className={result.ev >= 0 ? 'pos' : 'neg'}>At {result.payout}x this slip is <b>{(result.ev >= 0 ? '+' : '') + (result.ev * 100).toFixed(1)}% EV</b>.</div>}
                    <div className="lab-fine">Legs priced as independent; same-game legs are correlated. Alternate lines are anchored to the sharp price at the main line. Data, not a pick. 21+.</div>
                    <FreeLeftChip left={result.free_left} />
                </div>
            )}
        </div>
    );
}

// ---------------------------------------------------------------- /log
function LogTab({ sport, meta }: { sport: Sport; meta: Meta }) {
    const stats = meta.sports[sport].prop_stats;
    const [player, setPlayer] = useState('');
    const [stat, setStat] = useState(stats[0]?.key ?? '');
    const [line, setLine] = useState('');
    const [result, setResult] = useState<LogResult | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [limited, setLimited] = useState(false);
    const [busy, setBusy] = useState(false);

    useEffect(() => { setStat(stats[0]?.key ?? ''); setResult(null); setError(null); }, [sport]);

    const run = (ln?: number) => {
        const l = ln ?? parseFloat(line);
        if (!player.trim() || isNaN(l)) { setError('Give a player, a stat and a line.'); return; }
        if (ln !== undefined) setLine(String(ln));
        setBusy(true); setError(null); setLimited(false);
        fetchLog({ sport, player: player.trim(), stat, line: l })
            .then(r => setResult(r))
            .catch(e => { setResult(null); if (isLimit(e)) setLimited(true); else setError(errText(e)); })
            .finally(() => setBusy(false));
    };

    const vals = (result?.values ?? []).filter((v): v is number => v != null);
    const maxV = Math.max(...vals, result?.line ?? 0, 1);

    return (
        <div>
            <div className="lab-controls">
                <div className="lab-field lab-field-wide"><label>Player</label><PlayerInput sport={sport} value={player} onChange={setPlayer} /></div>
                <div className="lab-field"><label>Stat</label>
                    <select value={stat} onChange={e => setStat(e.target.value)}>{stats.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}</select>
                </div>
                <div className="lab-field lab-field-narrow"><label>Line</label><input type="number" step="0.5" value={line} onChange={e => setLine(e.target.value)} /></div>
                <div className="lab-field lab-field-narrow"><label>&nbsp;</label><button className="lab-go" onClick={() => run()} disabled={busy}>{busy ? '…' : 'Show the log'}</button></div>
            </div>
            {error && <div className="lab-error">{error}</div>}
            {limited && <LimitNotice what="price checks" />}
            {result && (
                <div className="lab-check-result">
                    <div className="lab-headline">
                        <b>{result.player}</b> {result.stat} {result.line}: over hit <b>{pct(result.hit_over)}</b> of the last {vals.length}
                        {result.fair_over != null && <span className="lab-muted"> · market says {pct(result.fair_over)} today</span>}
                    </div>
                    {result.rungs && result.rungs.length > 0 && (
                        <div className="lab-lines">
                            <span className="lab-muted">Lines quoted today (click to move the line, free): </span>
                            {result.rungs.map(r => (
                                <button key={r.line} className={`lab-line-pill ${r.line === result.line ? 'on' : ''} lab-pill-${r.label}`} onClick={() => run(r.line)} title={r.label}>
                                    {r.line} <span className="lab-muted">o {pct(r.fair_over)}</span>
                                </button>
                            ))}
                        </div>
                    )}
                    <div className="lab-bars">
                        {vals.slice().reverse().map((v, i) => (
                            <div key={i} className={`lab-bar ${v > result.line ? 'hit' : v < result.line ? 'miss' : 'push'}`}
                                 style={{ height: `${Math.max(6, (v / maxV) * 100)}%` }} title={String(v)}><span>{v}</span></div>
                        ))}
                        <div className="lab-bar-line" style={{ bottom: `${(result.line / maxV) * 100}%` }} />
                    </div>
                    <div className="lab-fine">
                        Newest game on the right; the dashed line is {result.line}.
                        {result.best_over ? ` Best over today: ${american(result.best_over[0])} at ${BOOK[result.best_over[1]] ?? result.best_over[1]}.` : ''}
                        {' '}Hit = the box scores. Not a pick. 21+.
                    </div>
                    <FreeLeftChip left={result.free_left} />
                </div>
            )}
        </div>
    );
}

export default function PriceCheck({ sport, meta }: { sport: Sport; meta: Meta }) {
    const [tab, setTab] = useState<'fair' | 'parlay' | 'log'>('fair');
    return (
        <div className="lab-tool">
            <nav className="lab-tabs lab-tabs-mode">
                <button className={tab === 'fair' ? 'on' : ''} onClick={() => setTab('fair')}>Fair price</button>
                <button className={tab === 'parlay' ? 'on' : ''} onClick={() => setTab('parlay')}>Parlay check</button>
                <button className={tab === 'log' ? 'on' : ''} onClick={() => setTab('log')}>Game log</button>
            </nav>
            <p className="lab-muted">
                {tab === 'fair' && 'Every line the books quote for a prop, each with its fair price: the sharp consensus at the main line, and alternate lines anchored to it.'}
                {tab === 'parlay' && 'What a slip SHOULD pay: the fair chance every leg hits, against what your book offers. Pick quoted lines, alternates included.'}
                {tab === 'log' && 'The last games against a line, with what the market says about it today.'}
            </p>
            {tab === 'fair' && <FairTab sport={sport} meta={meta} />}
            {tab === 'parlay' && <ParlayTab sport={sport} meta={meta} />}
            {tab === 'log' && <LogTab sport={sport} meta={meta} />}
        </div>
    );
}
