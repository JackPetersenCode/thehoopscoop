import { american, BOOK, fairOdds, LABEL_HELP, LABEL_TEXT, Ladder, pct, Rung, RungLabel } from './api';

// The ladder: every line the books quote for a prop, the fair chance of each side, the
// best price each side and how far it is from fair, and a label saying how much to trust
// the number. The main line is the sharp price itself; the rest are derived from it.

export function ev(p: number, best: [number, string] | null): number | null {
    return best ? p * best[0] - 1 : null;
}

// An edge is only called out on a rung whose price can carry it: the sharp main line or a
// sharp-anchored alternate. On an estimate the gap is as likely to be the estimate's error
// as the book's, so the price is shown and the edge is not.
function EvCell({ p, best, label }: { p: number; best: [number, string] | null; label: RungLabel }) {
    if (!best) return <td className="num lab-muted">—</td>;
    const e = ev(p, best)!;
    const trusted = label !== 'estimate';
    return (
        <td className={`num ${trusted && e >= 0.05 ? 'pos' : trusted && e >= 0 ? '' : 'lab-muted'}`} title={trusted ? `${BOOK[best[1]] ?? best[1]}: ${(e * 100).toFixed(1)}% vs fair` : 'estimate: the gap to fair is not reliable this far out'}>
            {american(best[0])} <span className="lab-book">{BOOK[best[1]] ?? best[1]}</span>
            {trusted && e >= 0 && <span className="lab-ev"> +{(e * 100).toFixed(1)}%</span>}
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
                            <td className="num" title="the fair chance, and the odds that chance is worth">{pct(r.fair_over)} <span className="lab-fair-odds">{fairOdds(r.fair_over)}</span></td>
                            <td className="num" title="the fair chance, and the odds that chance is worth">{pct(r.fair_under)} <span className="lab-fair-odds">{fairOdds(r.fair_under)}</span></td>
                            <EvCell p={r.fair_over} best={r.best_over} label={r.label} />
                            <EvCell p={r.fair_under} best={r.best_under} label={r.label} />
                            <td className="lab-muted">{r.n_books || '—'}{r.pickem?.map(p => (
                                <span key={p.book} className="lab-book" title="a pick'em quote: a leg on a multi-pick slip, not a single bet">
                                    {' '}{BOOK[p.book] ?? p.book}{p.over_mult != null ? ` o×${p.over_mult}` : ''}{p.under_mult != null ? ` u×${p.under_mult}` : ''}
                                </span>
                            ))}</td>
                            <td><LabelTag label={r.label} /></td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
