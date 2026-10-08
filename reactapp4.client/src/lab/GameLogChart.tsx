import { GameRow } from './api';

// A player's game log as bars with the line drawn across: green over the line, red under,
// grey on a push. Oldest on the left so the eye reads it as time.
export default function GameLogChart({ rows, line, side, max = 40 }: { rows: GameRow[]; line: number; side: 'over' | 'under'; max?: number }) {
    const data = rows.slice(0, max).reverse().filter(r => r.value != null);
    if (!data.length) return null;
    const W = 960, H = 220, padL = 36, padB = 34, padT = 12;
    const vals = data.map(r => r.value as number);
    const top = Math.max(...vals, line) * 1.15 || 1;
    const bw = (W - padL - 8) / data.length;
    const y = (v: number) => padT + (H - padT - padB) * (1 - v / top);
    const hitColor = (r: GameRow) => r.hit === 'push' ? '#8b949e' : (r.hit === 'hit') === (side === 'over') ? (r.hit === 'hit' ? '#3fb950' : '#f85149') : (r.hit === 'hit' ? '#3fb950' : '#f85149');
    return (
        <svg className="lab-chart" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="game log">
            {[0, 0.25, 0.5, 0.75, 1].map(f => (
                <g key={f}>
                    <line x1={padL} x2={W - 4} y1={y(top * f)} y2={y(top * f)} stroke="#2a2f36" strokeWidth={1} />
                    <text x={padL - 6} y={y(top * f) + 4} fontSize={11} fill="#8b949e" textAnchor="end">{Math.round(top * f)}</text>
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
