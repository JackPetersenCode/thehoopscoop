import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { american, BOOK, fetchProDesk, LabError, pct, ProDesk as Desk, Tier } from './api';

// The Pro desk: everything the Pro Discord channel receives, on the website. The server
// builds it with the same functions as the Discord posts (lab/prodesk.py), so the numbers
// here are the numbers in #lab-pro. Discord keeps the push; this page keeps the record.
const REFRESH_MS = 5 * 60 * 1000;
// the tier is the verdict of the one category gate: proven = above the bar, efficient = enough
// plays and no edge, unproven = too few plays to judge. 'edge' survives only on older rows.
const TIER_LABEL: Record<Tier, string> = { proven: 'above the bar', edge: 'edge', price: 'price', model: 'model', unproven: 'unproven', efficient: 'below the bar' };
const EV_CAP = 0.25;

const bookName = (b: string) => BOOK[b] ?? (b ? b[0].toUpperCase() + b.slice(1) : '');
const title = (s: string) => s ? s[0].toUpperCase() + s.slice(1).toLowerCase() : '';
const evText = (ev: number) => `${ev > 0 ? '+' : ''}${(Math.min(ev, EV_CAP) * 100).toFixed(1)}%${ev > EV_CAP ? '+' : ''}`;
const clock = (iso: string | null) => iso ? new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : null;

function Section({ id, heading, count, posted, children, fine }: { id: string; heading: string; count: number; posted?: string | null; children: ReactNode; fine: string }) {
    return (
        <section className="lab-desk-section" id={id}>
            <div className="lab-log-head">
                <h2 className="lab-desk-h">{heading} <span className="lab-muted">· {count}</span></h2>
                {posted !== undefined && <span className="lab-muted">{posted ? `last posted to #lab-pro ${clock(posted)}` : 'not posted to #lab-pro yet today'}</span>}
            </div>
            {count ? children : <div className="lab-empty">Nothing right now.</div>}
            <div className="lab-fine">{fine}</div>
        </section>
    );
}

export default function ProDesk() {
    const [desk, setDesk] = useState<Desk | null>(null);
    const [error, setError] = useState<{ status: number; message: string } | null>(null);
    const [busy, setBusy] = useState(false);

    const load = useCallback((fresh = false) => {
        setBusy(true);
        fetchProDesk(fresh)
            .then(d => { setDesk(d); setError(null); })
            .catch((e: LabError) => setError({ status: e.status, message: e.message }))
            .finally(() => setBusy(false));
    }, []);

    useEffect(() => {
        load();
        const t = window.setInterval(() => load(), REFRESH_MS);
        return () => window.clearInterval(t);
    }, [load]);

    if (error?.status === 403 || error?.status === 401) {
        return (
            <div className="lab-limit">
                <h3>The Pro desk is for Lab Pro members</h3>
                <p>Everything the Pro Discord channel gets, here on the site: the scanner every cycle, the full best-price,
                sharp-move and hit-rate lists, the ranked board and the alert log.</p>
                <p><b>$4.99/month or $29/year</b> · founding rate <b>$2.99/month locked for life</b> (first 100).</p>
                <Link className="lab-cta" to="/pro">{error.status === 401 ? 'Log in with Discord →' : 'Go unlimited with Lab Pro →'}</Link>
            </div>
        );
    }
    if (error) return <div className="lab-error lab-error-big">{error.message}</div>;
    if (!desk) return <div className="lab-empty">Loading the desk…</div>;

    const rec = desk.board.record;
    const conviction = desk.board.rows.filter(r => r.conviction && !r.started);

    return (
        <div className="lab-tool lab-desk">
            <div className="lab-log-head">
                <span className="lab-muted">
                    Pro desk · {desk.date} · built {clock(desk.generated)}{busy ? ' · refreshing…' : ''} · refreshes every 5 minutes
                </span>
                <button className="lab-link" onClick={() => load(true)} disabled={busy}>refresh now</button>
            </div>

            <Section id="scanner" heading="Scanner" count={desk.signals.length} posted={desk.posted.signals}
                fine="Every flagged +EV play today whose game has not started, in the ranker's order, with the category's own record. 'Above the bar' means the category has 40+ settled plays, a realized ROI of 2% or more, no negative closing-line value, and an anchor that does not overstate it; 'below the bar' means it has the plays and fails; 'unproven' means too few plays to judge. Scanner output, not picks.">
                <div className="lab-table-wrap">
                    <table className="lab-table lab-stats">
                        <thead><tr><th>Tier</th><th>Play</th><th>Book</th><th className="num">Price</th><th className="num">Fair</th><th className="num">EV</th><th className="num">Play to</th><th>Category record</th></tr></thead>
                        <tbody>
                            {desk.signals.map((s, i) => (
                                <tr key={i}>
                                    <td><span className={`lab-tier lab-tier-${s.tier}`}>{TIER_LABEL[s.tier] ?? s.tier}</span></td>
                                    <td><b>{s.sport.toUpperCase()} {s.player}</b> {s.stat} {title(s.side)} {s.line}{s.matchup ? <span className="lab-muted"> · {s.matchup}</span> : null}</td>
                                    <td>{bookName(s.book)}</td>
                                    <td className="num">{american(s.price)}</td>
                                    <td className="num">{pct(s.fair)}</td>
                                    <td className={`num ${s.ev >= 0.05 ? 'pos' : ''}`}>{evText(s.ev)}</td>
                                    <td className="num">{s.fair ? american(1 / s.fair) : '—'}</td>
                                    <td className="lab-muted">{s.cat_n && s.cat_clv != null && s.cat_roi != null ? `${s.cat_n} graded · CLV ${s.cat_clv >= 0 ? '+' : ''}${s.cat_clv.toFixed(3)} · ROI ${s.cat_roi >= 0 ? '+' : ''}${(s.cat_roi * 100).toFixed(1)}%` : 'no category record yet'}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </Section>

            <Section id="board" heading="Ranked board" count={desk.board.rows.length}
                fine="Everything that cleared the bar today, ranked by expected bankroll growth; stakes are quarter-Kelly. The same board the free picks site shows, with the stake column.">
                <p className="lab-muted">
                    {rec.n ? <>Verified record: <b>{rec.wins}-{rec.losses}</b> · ROI <b>{rec.roi != null ? `${rec.roi >= 0 ? '+' : ''}${(rec.roi * 100).toFixed(1)}%` : '—'}</b> · beat the close <b>{pct(rec.clv_pos)}</b> ({rec.n.toLocaleString()} graded)</> : 'No graded record yet.'}
                </p>
                {conviction.length > 0 && (
                    <>
                        <h3 className="lab-desk-h3">🎯 Conviction board — what we'd actually bet today</h3>
                        <ul className="lab-desk-list">
                            {conviction.map(r => <li key={`c${r.rank}`}><b>{bookName(r.book)}</b> — {r.payout.toFixed(2)}x · {pct(r.p)} to hit · stake {((r.conviction_stake ?? r.stake) * 100).toFixed(2)}%{r.kind === 'entry' ? ' · entry' : ''}<br /><span className="lab-muted">{r.label}</span></li>)}
                        </ul>
                        <h3 className="lab-desk-h3">Full board</h3>
                    </>
                )}
                <ul className="lab-desk-list">
                    {desk.board.rows.map(r => (
                        <li key={r.rank} className={r.started ? 'lab-muted' : ''}>
                            <span className={`lab-tier lab-tier-${r.tier}`}>{r.tier}</span> <b>{r.rank}. {bookName(r.book)}</b>{r.conviction ? ' 🎯' : ''} — {r.payout.toFixed(2)}x · {pct(r.p)} to hit · stake {(r.stake * 100).toFixed(2)}%{r.kind === 'entry' ? ' · entry' : ''}{r.started ? ' · started' : ''}
                            <br /><span className="lab-muted">{r.label}</span>
                        </li>
                    ))}
                </ul>
            </Section>

            <Section id="prices" heading="Best-price gaps" count={desk.prices.length} posted={desk.posted.prices}
                fine="Same bet, more at one book: the best price against the worst across the books quoting it today. The free post shows 5. The price, not a pick.">
                <div className="lab-table-wrap">
                    <table className="lab-table lab-stats">
                        <thead><tr><th>Bet</th><th>Best</th><th className="num">Price</th><th className="num">Elsewhere</th><th className="num">Better payout</th><th className="num">Books</th></tr></thead>
                        <tbody>
                            {desk.prices.map((g, i) => (
                                <tr key={i}>
                                    <td><b>{g.sport.toUpperCase()} {g.player}</b> {g.stat} {g.line} {title(g.side)}</td>
                                    <td>{bookName(g.book)}</td>
                                    <td className="num">{american(g.best)}</td>
                                    <td className="num">{american(g.worst)}</td>
                                    <td className="num pos">+{(g.edge * 100).toFixed(0)}%</td>
                                    <td className="num">{g.n_books}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </Section>

            <Section id="moves" heading="Sharp moves" count={desk.moves.length} posted={desk.posted.moves}
                fine="Today's flagged props whose sharp probability moved most since we first priced them. The book quoted may not have moved. The free post shows 6. Data, not picks.">
                <div className="lab-table-wrap">
                    <table className="lab-table lab-stats">
                        <thead><tr><th>Play</th><th className="num">Fair at open</th><th className="num">Fair now</th><th className="num">Move</th><th>Direction</th><th>Book still</th></tr></thead>
                        <tbody>
                            {desk.moves.map((m, i) => (
                                <tr key={i}>
                                    <td><b>{m.sport.toUpperCase()} {m.player}</b> {m.stat} {m.line} {title(m.side)}{m.recommended ? <span className="lab-tag lab-tag-anchored" style={{ marginLeft: 6 }}>flagged</span> : null}</td>
                                    <td className="num">{pct(m.open)}</td>
                                    <td className="num">{pct(m.now)}</td>
                                    <td className={`num ${m.toward_us ? 'pos' : 'neg'}`}>{m.move > 0 ? '+' : ''}{(m.move * 100).toFixed(0)}%</td>
                                    <td>{m.toward_us ? 'toward our side' : 'against'}</td>
                                    <td>{bookName(m.book)} {american(m.price)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </Section>

            <Section id="sheet" heading="Hit-rate sheet" count={desk.sheet.length} posted={desk.posted.sheet}
                fine="Players who hit a side of today's line in at least 75% of their last 10 counted games, beside the market's fair number and the best price. Mispriced = the best price clears +5% against fair. The free post shows 10. Not picks.">
                <div className="lab-table-wrap">
                    <table className="lab-table lab-stats">
                        <thead><tr><th>Player</th><th>Prop</th><th className="num">Hits</th><th className="num">Fair</th><th className="num">Best</th><th className="num">EV</th><th>Market</th><th>Last 10</th></tr></thead>
                        <tbody>
                            {desk.sheet.map((p, i) => (
                                <tr key={i}>
                                    <td><b>{p.sport.toUpperCase()} {p.player}</b>{p.matchup ? <span className="lab-muted"> · {p.matchup}</span> : null}</td>
                                    <td>{p.stat} {p.line} {title(p.side)}</td>
                                    <td className="num">{p.hits}/{p.games}</td>
                                    <td className="num">{pct(p.fair)}</td>
                                    <td className="num">{american(p.best[0])} {bookName(p.best[1])}</td>
                                    <td className={`num ${p.mispriced ? 'pos' : ''}`}>{evText(p.ev)}</td>
                                    <td>{p.mispriced ? <b className="pos">MISPRICED</b> : <span className="lab-muted">priced in</span>}</td>
                                    <td className="lab-muted">{p.last.map(v => v == null ? '–' : v).join(' ')}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </Section>

            <Section id="alerts" heading="Alert log" count={desk.alerts.length}
                fine="The pregame price-gap alerts the channel was sent in the last 24 hours, newest first. Discord delivers these as they happen; this is the record. Same bet, better price; not betting advice.">
                <div className="lab-table-wrap">
                    <table className="lab-table lab-stats">
                        <thead><tr><th>Sent</th><th>Bet</th><th>Best</th><th className="num">Price</th><th className="num">Elsewhere</th><th className="num">Better payout</th></tr></thead>
                        <tbody>
                            {desk.alerts.map((a, i) => (
                                <tr key={i}>
                                    <td className="lab-muted">{clock(a.at)}</td>
                                    <td><b>{(a.sport || '').toUpperCase()} {a.player}</b> {a.market === 'prop' ? a.stat : (a.market || '').toUpperCase()}{a.line != null && a.market !== 'h2h' ? ` ${a.line}` : ''} {title(a.side)}</td>
                                    <td>{bookName(a.book)}</td>
                                    <td className="num">{american(a.best)}</td>
                                    <td className="num">{american(a.worst)}</td>
                                    <td className="num pos">+{(a.edge * 100).toFixed(0)}%</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </Section>

            <div className="lab-fine lab-coverage">{desk.note}</div>
        </div>
    );
}
