import { GameRow } from './api';

// Gridline values for a chart whose bars reach `peak`: whole numbers on a "nice" step
// (1, 2 or 5 x 10^k) giving at most about five lines, ending at or above the peak. Quarter
// fractions of a small peak rounded to repeated labels ("1, 1, 1, 0, 0" for a 0-or-1 stat).
export function niceTicks(peak: number): number[] {
    const p = Math.max(peak, 1);
    const raw = p / 4;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = Math.max(1, [1, 2, 5, 10].map(m => m * mag).find(s => s >= raw) ?? 10 * mag);
    const ticks: number[] = [];
    for (let t = 0; t < p + step; t += step) {
        ticks.push(Math.round(t * 1000) / 1000);
        if (t >= p) break;
    }
    return ticks;
}

// A player's game log as bars with the line drawn across: green over the line, red under,
// grey on a push. Oldest on the left so the eye reads it as time.
export default function GameLogChart({ rows, line, side, max = 40 }: { rows: GameRow[]; line: number; side: 'over' | 'under'; max?: number }) {
    const data = rows.slice(0, max).reverse().filter(r => r.value != null);
    if (!data.length) return null;
    const W = 960, H = 220, padL = 36, padB = 34, padT = 12;
    const vals = data.map(r => r.value as number);
    const peak = Math.max(...vals, line);
    const ticks = niceTicks(peak);
    // headroom above the tallest bar for its value label, and never below the last gridline
    const top = Math.max(ticks[ticks.length - 1], peak * 1.15, 1);
    const bw = (W - padL - 8) / data.length;
    const y = (v: number) => padT + (H - padT - padB) * (1 - v / top);
    const hitColor = (r: GameRow) => r.hit === 'push' ? '#8b949e' : (r.hit === 'hit') === (side === 'over') ? (r.hit === 'hit' ? '#3fb950' : '#f85149') : (r.hit === 'hit' ? '#3fb950' : '#f85149');
    return (
        <svg className="lab-chart" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="game log">
            {ticks.map(t => (
                <g key={t}>
                    <line x1={padL} x2={W - 4} y1={y(t)} y2={y(t)} stroke="#2a2f36" strokeWidth={1} />
                    <text x={padL - 6} y={y(t) + 4} fontSize={11} fill="#8b949e" textAnchor="end">{t}</text>
                </g>
            ))}
            {data.map((r, i) => {
                const v = r.value as number;
                const x = padL + i * bw + bw * 0.15;
                const h = Math.max(1, y(0) - y(v));
                return (
                    <g key={i}>
                        <rect x={x} y={y(v)} width={bw * 0.7} height={h} rx={2} fill={hitColor(r)} opacity={0.9}>
                            <title>{`${r.date} ${r.home ? 'vs' : '@'} ${r.opp ?? ''}: ${v}`}</title>
                        </rect>
                        {data.length <= 24 && <text x={x + bw * 0.35} y={y(v) - 4} fontSize={10} fill="#c9d1d9" textAnchor="middle">{v}</text>}
                        {data.length <= 24 && <text x={x + bw * 0.35} y={H - padB + 14} fontSize={10} fill="#8b949e" textAnchor="middle">{r.opp ?? ''}</text>}
                        {data.length <= 24 && <text x={x + bw * 0.35} y={H - padB + 26} fontSize={9} fill="#6e7681" textAnchor="middle">{r.date.slice(5)}</text>}
                    </g>
                );
            })}
            <line x1={padL} x2={W - 4} y1={y(line)} y2={y(line)} stroke="#ffd700" strokeWidth={2} strokeDasharray="6 4" />
            <text x={W - 6} y={y(line) - 5} fontSize={11} fill="#ffd700" textAnchor="end">line {line}</text>
        </svg>
    );
}
