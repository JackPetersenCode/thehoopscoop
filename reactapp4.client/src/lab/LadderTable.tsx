import { american, BOOK, LABEL_HELP, LABEL_TEXT, Ladder, pct, Rung, RungLabel } from './api';

// The ladder: every line the books quote for a prop, the fair chance of each side, the
// best price each side and how far it is from fair, and a label saying how much to trust
// the number. The main line is the sharp price itself; the rest are derived from it.

export function ev(p: number, best: [number, string] | null): number | null {
    return best ? p * best[0] - 1 : null;
}

function EvCell({ p, best }: { p: number; best: [number, string] | null }) {
    if (!best) return <td className="num lab-muted">—</td>;
    const e = ev(p, best)!;
    return (
        <td className={`num ${e >= 0.05 ? 'pos' : e >= 0 ? '' : 'lab-muted'}`} title={`${BOOK[best[1]] ?? best[1]}: ${(e * 100).toFixed(1)}% vs fair`}>
            {american(best[0])} <span className="lab-book">{BOOK[best[1]] ?? best[1]}</span>
            {e >= 0 && <span className="lab-ev"> +{(e * 100).toFixed(1)}%</span>}
        </td>
    );
}

export function LabelTag({ label }: { label: RungLabel }) {
    return <span className={`lab-tag lab-tag-${label}`} title={LABEL_HELP[label]}>{LABEL_TEXT[label]}</span>;
}

export function Legend() {
    return (
        <div className="lab-legend">
            {(['sharp', 'anchored', 'estimate'] as RungLabel[]).map(l => (
                <span key={l}><LabelTag label={l} /> {LABEL_HELP[l]}</span>
            ))}
        </div>
    );
}

export default function LadderTable({ ladder, selected, onPick }: { ladder: Ladder; selected?: number | null; onPick?: (r: Rung) => void }) {
    if (!ladder.rungs.length) return null;
    return (
        <div className="lab-table-wrap lab-ladder-wrap">
            <table className="lab-table lab-ladder">
                <thead>
                    <tr><th>Line</th><th className="num">Fair over</th><th className="num">Fair under</th><th className="num">Best over</th><th className="num">Best under</th><th>Books</th><th>Trust</th></tr>
                </thead>
                <tbody>
                    {ladder.rungs.map(r => (
                        <tr key={r.line} className={`${r.main ? 'lab-rung-main' : ''} ${selected === r.line ? 'lab-rung-on' : ''} ${onPick ? 'lab-rung-click' : ''}`} onClick={() => onPick?.(r)}>
                            <td><b>{r.line}</b>{r.main && <span className="lab-muted"> main</span>}</td>
                            <td className="num">{pct(r.fair_over)}</td>
                            <td className="num">{pct(r.fair_under)}</td>
                            <EvCell p={r.fair_over} best={r.best_over} />
                            <EvCell p={r.fair_under} best={r.best_under} />
                            <td className="lab-muted">{r.n_books || '—'}</td>
                            <td><LabelTag label={r.label} /></td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
