import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { Sport } from './api';

// A Lab Pro surface shown to someone who is not a member: a blurred PREVIEW under the offer.
//
// The preview is placeholder content generated here, never the real answer. The server
// refuses the data with 403 (401 when signed out), so there is nothing real on the page to
// un-blur: a CSS filter is cosmetic, and anyone can remove one in the browser's devtools.
// Blurring the real rows would hand the product to whoever looks at the network tab. The
// blurred layer is also inert (no pointer events, no selection, hidden from screen readers)
// so the card on top is the only thing a non-member can interact with.
export type LockStatus = 401 | 403;

export function ProLocked({ status, title, blurb, children }: { status: LockStatus; title: string; blurb: string; children: ReactNode }) {
    return (
        <div className="lab-locked" data-testid="lab-locked">
            <div className="lab-locked-blur" aria-hidden="true">{children}</div>
            <div className="lab-locked-card">
                <div className="lab-limit">
                    <h3>{title}</h3>
                    <p>{blurb}</p>
                    <p><b>$4.99/month or $29/year</b> · founding rate <b>$2.99/month locked for life</b> (first 100).</p>
                    <Link className="lab-cta" to="/pro">{status === 401 ? 'Log in with Discord →' : 'Go unlimited with Lab Pro →'}</Link>
                    {status === 401 && <p className="lab-fine">Free members get 3 prop-tool lookups and 3 price checks a day. The stats tables and the Pro desk are Lab Pro.</p>}
                </div>
            </div>
        </div>
    );
}

// ---- placeholder content ---------------------------------------------------------------
// Deterministic pseudo-numbers so the preview looks like a table and never like a real
// line: the same cell always shows the same digits, and nothing here comes from the API.
function seeded(i: number, j: number, lo: number, hi: number, dp = 0): string {
    const x = Math.abs(Math.sin(i * 12.9898 + j * 78.233) * 43758.5453) % 1;
    const v = lo + x * (hi - lo);
    return dp ? v.toFixed(dp) : String(Math.round(v));
}

const PREVIEW_COLUMNS: Record<Sport, string[]> = {
    nba: ['GP', 'MIN', 'PTS', 'REB', 'AST', 'STL', 'BLK', 'FG%', '3P%', 'FT%', 'TOV', '+/-'],
    mlb: ['G', 'PA', 'AB', 'H', '2B', 'HR', 'RBI', 'BB', 'SO', 'AVG', 'OBP', 'SLG'],
    nhl: ['GP', 'G', 'A', 'PTS', 'SOG', 'HIT', 'BLK', 'TOI', 'PIM', '+/-'],
    nfl: ['G', 'ATT', 'YDS', 'TD', 'REC', 'TGT', 'REC YDS', 'REC TD', 'FUM'],
};
const PREVIEW_TEAMS = ['AAA', 'BBB', 'CCC', 'DDD', 'EEE', 'FFF'];
const PREVIEW_ROWS = 14;

export function StatsPreview({ sport }: { sport: Sport }) {
    const cols = PREVIEW_COLUMNS[sport] ?? PREVIEW_COLUMNS.nba;
    return (
        <>
            <div className="lab-log-head">
                <span className="lab-muted">{seeded(1, 1, 300, 600)} players · preview</span>
            </div>
            <div className="lab-table-wrap">
                <table className="lab-table lab-stats">
                    <thead>
                        <tr>
                            <th>#</th><th>Player</th><th>Team</th><th>Pos</th>
                            {cols.map(c => <th key={c} className="num">{c}</th>)}
                        </tr>
                    </thead>
                    <tbody>
                        {Array.from({ length: PREVIEW_ROWS }, (_, i) => (
                            <tr key={i}>
                                <td className="lab-muted">{i + 1}</td>
                                <td>Player {String.fromCharCode(65 + (i % 26))}. Sample</td>
                                <td>{PREVIEW_TEAMS[i % PREVIEW_TEAMS.length]}</td>
                                <td>{['G', 'F', 'C'][i % 3]}</td>
                                {cols.map((c, j) => <td key={c} className="num">{c.includes('%') || /AVG|OBP|SLG/.test(c) ? seeded(i, j, 0.2, 0.6, 3) : seeded(i, j, 1, 40, j % 3 === 0 ? 0 : 1)}</td>)}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </>
    );
}

const PREVIEW_SPORTS = ['NBA', 'MLB', 'NHL', 'NFL'];
const PREVIEW_BOOKS = ['Book A', 'Book B', 'Book C'];
const PREVIEW_STATS = ['points', 'assists', 'hits', 'shots on goal', 'rebounds', 'total bases', 'receptions'];

export function DeskPreview() {
    const rows = Array.from({ length: 10 }, (_, i) => i);
    return (
        <div className="lab-tool lab-desk">
            <div className="lab-log-head"><span className="lab-muted">Pro desk · preview · refreshes every 5 minutes</span></div>
            <section className="lab-desk-section">
                <h2 className="lab-desk-h">Scanner <span className="lab-muted">· {rows.length}</span></h2>
                <div className="lab-table-wrap">
                    <table className="lab-table lab-stats">
                        <thead><tr><th>Tier</th><th>Play</th><th>Book</th><th className="num">Price</th><th className="num">Fair</th><th className="num">EV</th><th className="num">Play to</th><th>Category record</th></tr></thead>
                        <tbody>
                            {rows.map(i => (
                                <tr key={i}>
                                    <td><span className="lab-tier">{i % 3 === 0 ? 'above the bar' : i % 3 === 1 ? 'below the bar' : 'unproven'}</span></td>
                                    <td><b>{PREVIEW_SPORTS[i % 4]} Player {String.fromCharCode(65 + i)}. Sample</b> {PREVIEW_STATS[i % PREVIEW_STATS.length]} {i % 2 ? 'Over' : 'Under'} {seeded(i, 1, 0.5, 30, 1)}</td>
                                    <td>{PREVIEW_BOOKS[i % 3]}</td>
                                    <td className="num">{i % 2 ? '+' : '-'}{seeded(i, 2, 100, 160)}</td>
                                    <td className="num">{seeded(i, 3, 45, 60)}%</td>
                                    <td className="num pos">+{seeded(i, 4, 2, 14, 1)}%</td>
                                    <td className="num">{i % 2 ? '-' : '+'}{seeded(i, 5, 100, 140)}</td>
                                    <td className="lab-muted">{seeded(i, 6, 20, 500)} graded · CLV +0.0{seeded(i, 7, 10, 90)} · ROI {i % 2 ? '+' : '-'}{seeded(i, 8, 0, 12, 1)}%</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>
            <section className="lab-desk-section">
                <h2 className="lab-desk-h">Ranked board <span className="lab-muted">· 3</span></h2>
                <ul className="lab-desk-list">
                    {[0, 1, 2].map(i => <li key={i}><b>{PREVIEW_BOOKS[i]}</b> — {seeded(i, 9, 1.8, 6, 2)}x · {seeded(i, 10, 20, 60)}% to hit · stake {seeded(i, 11, 0.5, 2, 2)}% · Player {String.fromCharCode(68 + i)}. Sample {PREVIEW_STATS[i]} Under {seeded(i, 12, 0.5, 20, 1)}</li>)}
                </ul>
            </section>
            <section className="lab-desk-section">
                <h2 className="lab-desk-h">Best-price gaps <span className="lab-muted">· 4</span></h2>
                <ul className="lab-desk-list">
                    {[0, 1, 2, 3].map(i => <li key={i}>{PREVIEW_SPORTS[i]} Player {String.fromCharCode(72 + i)}. Sample {PREVIEW_STATS[i + 1]} {i % 2 ? 'Over' : 'Under'} {seeded(i, 13, 0.5, 25, 1)} · best {i % 2 ? '+' : '-'}{seeded(i, 14, 100, 150)} at {PREVIEW_BOOKS[i % 3]} · worst {i % 2 ? '-' : '+'}{seeded(i, 15, 100, 150)}</li>)}
                </ul>
            </section>
            <section className="lab-desk-section">
                <h2 className="lab-desk-h">Sharp moves <span className="lab-muted">· 3</span></h2>
                <ul className="lab-desk-list">
                    {[0, 1, 2].map(i => <li key={i}>{PREVIEW_SPORTS[i + 1]} Player {String.fromCharCode(76 + i)}. Sample {PREVIEW_STATS[i + 2]} · {seeded(i, 16, 0.5, 25, 1)} → {seeded(i, 17, 0.5, 25, 1)} · fair {seeded(i, 18, 45, 62)}% ({i % 2 ? '+' : '-'}{seeded(i, 19, 2, 9)}%)</li>)}
                </ul>
            </section>
        </div>
    );
}
