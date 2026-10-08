import { useEffect, useRef, useState } from 'react';
import {
    american, BOOK, fetchFair, fetchLog, fetchParlay, FairResult, isLimit, LabError, LogResult,
    Meta, ParlayLegIn, ParlayResult, pct, PlayerHit, searchPlayers, Sport, SPORTS,
} from './api';
import { FreeLeftChip, LimitNotice } from './LimitNotice';

// Price check: the Discord bots (/fair, /parlay, /log) behind a UI, so nobody has to type
// a command. Every answer is the market's number — fair probability with the vig removed,
// what a slip should pay — never a pick. Each check is an explicit button press: a free
// member spends one of 3 daily lookups per distinct question (repeats are free), so the
// tool asks before it answers rather than burning the allowance on keystrokes.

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
        if (e.status === 404) return e.message;
        return e.message;
    }
    return 'Something went wrong. Try again.';
}

function evLine(side: string, p: number, best: [number, string] | null) {
    if (!best) return null;
    const ev = p * best[0] - 1;
    return (
        <div className={ev >= 0.05 ? 'pos' : ev >= 0 ? '' : 'lab-muted'}>
            {side} at {american(best[0])} ({BOOK[best[1]] ?? best[1]}): <b>{(ev >= 0 ? '+' : '') + (ev * 100).toFixed(1)}% vs fair</b>{ev >= 0.05 ? ' ← worth a look' : ''}
        </div>
    );
}

// ---------------------------------------------------------------- /fair
function FairTab({ sport, meta }: { sport: Sport; meta: Meta }) {
    const stats = meta.sports[sport].prop_stats;
    const [player, setPlayer] = useState('');
    const [stat, setStat] = useState(stats[0]?.key ?? '');
    const [line, setLine] = useState('');
    const [result, setResult] = useState<FairResult | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [limited, setLimited] = useState(false);
    const [busy, setBusy] = useState(false);

    useEffect(() => { setStat(stats[0]?.key ?? ''); setResult(null); setError(null); }, [sport]);

    const run = () => {
        const ln = parseFloat(line);
        if (!player.trim() || isNaN(ln)) { setError('Give a player, a stat and a line.'); return; }
        setBusy(true); setError(null); setLimited(false);
        fetchFair({ sport, player: player.trim(), stat, line: ln })
            .then(r => setResult(r))
            .catch(e => { setResult(null); if (isLimit(e)) setLimited(true); else setError(errText(e)); })
            .finally(() => setBusy(false));
    };

    return (
        <div>
            <div className="lab-controls">
                <div className="lab-field lab-field-wide"><label>Player</label><PlayerInput sport={sport} value={player} onChange={setPlayer} /></div>
                <div className="lab-field"><label>Stat</label>
                    <select value={stat} onChange={e => setStat(e.target.value)}>{stats.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}</select>
                </div>
                <div className="lab-field lab-field-narrow"><label>Line</label><input type="number" step="0.5" value={line} onChange={e => setLine(e.target.value)} placeholder="e.g. 24.5" /></div>
                <div className="lab-field lab-field-narrow"><label>&nbsp;</label><button className="lab-go" onClick={run} disabled={busy}>{busy ? '…' : 'Check the price'}</button></div>
            </div>
            {error && <div className="lab-error">{error}</div>}
            {limited && <LimitNotice what="price checks" />}
            {result && (
                <div className="lab-check-result">
                    <div className="lab-headline"><b>{result.player}</b> {result.stat} {result.line} <span className="lab-muted">({result.sport.toUpperCase()})</span></div>
                    <div className="lab-cards">
                        <div className="lab-card"><div className="lab-card-label">Fair over</div><div className="lab-card-value">{pct(result.p_over)}</div><div className="lab-card-sub">fair odds {american(result.fair_dec_over)}</div></div>
                        <div className="lab-card"><div className="lab-card-label">Fair under</div><div className="lab-card-value">{pct(result.p_under)}</div><div className="lab-card-sub">fair odds {american(result.fair_dec_under)}</div></div>
                        <div className="lab-card lab-market">
                            <div className="lab-card-label">Best prices</div>
                            <div className="lab-card-sub">
                                {result.best_over ? `over ${american(result.best_over[0])} at ${BOOK[result.best_over[1]] ?? result.best_over[1]}` : 'no over price logged'}<br />
                                {result.best_under ? `under ${american(result.best_under[0])} at ${BOOK[result.best_under[1]] ?? result.best_under[1]}` : 'no under price logged'}
                            </div>
                        </div>
                    </div>
                    {evLine('Over', result.p_over, result.best_over)}
                    {evLine('Under', result.p_under, result.best_under)}
                    <div className="lab-fine">Source: {result.source}. The market&apos;s number with the vig removed — data, not a pick. 21+.</div>
                    <FreeLeftChip left={result.free_left} />
                </div>
            )}
        </div>
    );
}

// ---------------------------------------------------------------- /parlay
const emptyLeg = (sport: Sport, meta: Meta): ParlayLegIn => ({ sport, player: '', stat: meta.sports[sport].prop_stats[0]?.key ?? '', line: NaN, side: 'over' });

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
                    Check the name and use the book&apos;s stat wording.
                </div>
            )}
            {result && result.ok && (
                <div className="lab-check-result">
                    <div className="lab-headline"><b>{result.legs!.length}-leg slip</b> — fair chance all hit: <b>{pct(result.joint!, 1)}</b> → fair payout <b>{result.fair_payout!.toFixed(1)}x</b> ({american(result.fair_payout!)})</div>
                    <ul className="lab-leg-list">
                        {result.legs!.map((l, i) => (
                            <li key={i}>{l.sport.toUpperCase()} <b>{l.player}</b> {l.stat} {l.side} {l.line}: fair {pct(l.p)}{l.best ? ` · best ${american(l.best[0])} at ${BOOK[l.best[1]] ?? l.best[1]}` : ''}</li>
                        ))}
                    </ul>
                    {result.best_product != null && <div>Best prices multiplied: <b>{result.best_product.toFixed(1)}x</b> {result.best_product > result.fair_payout! ? '— above fair' : '— below fair'}</div>}
                    {result.ev != null && <div className={result.ev >= 0 ? 'pos' : 'neg'}>At {result.payout}x this slip is <b>{(result.ev >= 0 ? '+' : '') + (result.ev * 100).toFixed(1)}% EV</b>.</div>}
                    <div className="lab-fine">Legs priced as independent; same-game legs are correlated. Data, not a pick. 21+.</div>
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

    const run = () => {
        const ln = parseFloat(line);
        if (!player.trim() || isNaN(ln)) { setError('Give a player, a stat and a line.'); return; }
        setBusy(true); setError(null); setLimited(false);
        fetchLog({ sport, player: player.trim(), stat, line: ln })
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
                <div className="lab-field lab-field-narrow"><label>&nbsp;</label><button className="lab-go" onClick={run} disabled={busy}>{busy ? '…' : 'Show the log'}</button></div>
            </div>
            {error && <div className="lab-error">{error}</div>}
            {limited && <LimitNotice what="price checks" />}
            {result && (
                <div className="lab-check-result">
                    <div className="lab-headline">
                        <b>{result.player}</b> {result.stat} {result.line}: over hit <b>{pct(result.hit_over)}</b> of the last {vals.length}
                        {result.fair_over != null && <span className="lab-muted"> · market says {pct(result.fair_over)} today</span>}
                    </div>
                    <div className="lab-bars">
                        {vals.slice().reverse().map((v, i) => (
                            <div key={i} className={`lab-bar ${v > result.line ? 'hit' : v < result.line ? 'miss' : 'push'}`}
                                 style={{ height: `${Math.max(6, (v / maxV) * 100)}%` }} title={String(v)}><span>{v}</span></div>
                        ))}
                        <div className="lab-bar-line" style={{ bottom: `${(result.line / maxV) * 100}%` }} />
                    </div>
                    <div className="lab-fine">
                        Newest game on the right; the yellow line is {result.line}.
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
                {tab === 'fair' && 'What a line is actually worth: the sharp consensus with the vig removed, and the best price quoted on each side.'}
                {tab === 'parlay' && 'What a slip SHOULD pay: the fair chance every leg hits, against what your book offers.'}
                {tab === 'log' && 'The last games against a line, with what the market says about it today.'}
            </p>
            {tab === 'fair' && <FairTab sport={sport} meta={meta} />}
            {tab === 'parlay' && <ParlayTab sport={sport} meta={meta} />}
            {tab === 'log' && <LogTab sport={sport} meta={meta} />}
        </div>
    );
}
