import { useEffect, useRef, useState } from 'react';
import { BoxRow, ColumnInfo, fetchPlayer, LabError, PlayerCard, SeasonType, seasonTypeOptions, Sport } from './api';
import { formatStat } from './StatsTable';

// A player's card from the stats table: who they are, a line per season and career (totals or
// per game) for every table they appear in, and the box score of every game in one season.
// Opens on the table's season, game type and table; each can be changed inside.
interface Props {
    sport: Sport;
    playerId: string;
    name: string;
    kind: string;
    season: number;
    stype: SeasonType;
    onClose: () => void;
}

const TYPE_TAG: Record<string, string> = { postseason: 'PO', playin: 'PI' };

function perGame(v: number | string | null | undefined, games: number, c: ColumnInfo): number | string | null {
    if (v == null || typeof v !== 'number' || !c.total || !games) return v ?? null;
    return Math.round((v / games) * 10) / 10;
}

function shortDate(iso: string): string {
    const d = new Date(`${iso}T12:00:00`);
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export default function PlayerModal({ sport, playerId, name, kind: kind0, season: season0, stype: stype0, onClose }: Props) {
    const [kind, setKind] = useState(kind0);
    const [season, setSeason] = useState<number>(season0);
    const [stype, setStype] = useState<SeasonType>(stype0);
    const [per, setPer] = useState<'totals' | 'per_game'>('totals');
    const [data, setData] = useState<PlayerCard | null>(null);
    const [busy, setBusy] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const dialog = useRef<HTMLDivElement>(null);

    useEffect(() => {
        let alive = true;
        setBusy(true); setError(null);
        fetchPlayer({ sport, player_id: playerId, kind, season, stype })
            .then(r => { if (alive) setData(r); })
            .catch((e: LabError) => { if (alive) setError(e.status === 403 ? 'Lab Pro members only.' : e.message); })
            .finally(() => { if (alive) setBusy(false); });
        return () => { alive = false; };
    }, [sport, playerId, kind, season, stype]);

    // Escape closes; the page behind does not scroll; focus moves into the dialog and back
    useEffect(() => {
        const before = document.activeElement as HTMLElement | null;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        const overflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        dialog.current?.focus();
        return () => {
            document.removeEventListener('keydown', onKey);
            document.body.style.overflow = overflow;
            before?.focus?.();
        };
    }, [onClose]);

    const p = data?.player;
    const ki = data?.kinds.find(k => k.key === data.kind) ?? data?.kinds[0];
    const cols = ki?.columns.filter(c => c.key !== 'games') ?? [];
    const show = (v: number | string | null | undefined, games: number, c: ColumnInfo) =>
        formatStat(per === 'per_game' ? perGame(v, games, c) : (v ?? null), { ...c, scaled: per === 'per_game' && c.total });
    const info = [p?.team_name ?? p?.team, p?.position,
        p?.bats || p?.throws ? `B/T ${p?.bats ?? '?'}/${p?.throws ?? '?'}` : null].filter(Boolean).join(' Â· ');

    return (
        <div className="lab-modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="lab-modal" role="dialog" aria-modal="true" aria-labelledby="lab-modal-title" tabIndex={-1} ref={dialog}>
                <div className="lab-modal-head">
                    <div className="lab-modal-avatar" aria-hidden="true">{(p?.name ?? name).split(' ').map(w => w[0]).slice(0, 2).join('')}</div>
                    <div className="lab-modal-who">
                        <h2 id="lab-modal-title">{p?.name ?? name}</h2>
                        <div className="lab-muted">{info || 'Â '}</div>
                    </div>
                    <button className="lab-modal-close" onClick={onClose} aria-label="Close">Ã—</button>
                </div>

                <div className="lab-controls lab-modal-controls">
                    {data && data.kinds.length > 1 && (
                        <div className="lab-field lab-field-auto">
                            <label>Table</label>
                            <div className="lab-toggle">
                                {data.kinds.map(k => <button key={k.key} className={k.key === data.kind ? 'on' : ''} onClick={() => setKind(k.key)}>{k.label}</button>)}
                            </div>
                        </div>
                    )}
                    <div className="lab-field">
                        <label>Games</label>
                        <select value={stype} onChange={e => setStype(e.target.value as SeasonType)}>
                            {seasonTypeOptions(sport).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                        </select>
                    </div>
                    <div className="lab-field lab-field-auto">
                        <label>Mode</label>
                        <div className="lab-toggle">
                            <button className={per === 'totals' ? 'on' : ''} onClick={() => setPer('totals')}>Totals</button>
                            <button className={per === 'per_game' ? 'on' : ''} onClick={() => setPer('per_game')}>Per game</button>
                        </div>
                    </div>
                </div>

                {error && <div className="lab-error">{error}</div>}
                {!error && data && !ki && <div className="lab-muted">No {seasonTypeOptions(sport).find(o => o.value === stype)?.label.toLowerCase()} games on record.</div>}
                {ki && (
                    <>
                        <h3 className="lab-modal-h">By season{busy ? <span className="lab-muted"> Â· loadingâ€¦</span> : null}</h3>
                        <div className="lab-table-wrap lab-modal-table">
                            <table className="lab-table lab-stats">
                                <thead>
                                    <tr><th>Season</th><th>Team</th><th className="num">GP</th>{cols.map(c => <th key={c.key} className="num" title={c.label}>{c.label}</th>)}</tr>
                                </thead>
                                <tbody>
                                    {ki.seasons.map(s => (
                                        <tr key={s.season} className={s.season === data?.season ? 'lab-row-on' : ''}>
                                            <td><button className="lab-link lab-cell-link" onClick={() => setSeason(s.season)} title="Show this season's games">{s.label}</button></td>
                                            <td>{s.team ?? ''}</td>
                                            <td className="num">{s.games}</td>
                                            {cols.map(c => <td key={c.key} className="num">{show(s[c.key], s.games, c)}</td>)}
                                        </tr>
                                    ))}
                                </tbody>
                                {ki.seasons.length > 1 && (
                                    <tfoot>
                                        <tr>
                                            <td><b>Career</b></td><td></td>
                                            <td className="num"><b>{ki.career.games}</b></td>
                                            {cols.map(c => <td key={c.key} className="num"><b>{show(ki.career[c.key], ki.career.games, c)}</b></td>)}
                                        </tr>
                                    </tfoot>
                                )}
                            </table>
                        </div>

                        <div className="lab-log-head">
                            <h3 className="lab-modal-h">Game log</h3>
                            <div className="lab-field lab-field-auto lab-inline-field">
                                <label htmlFor="lab-modal-season">Season</label>
                                <select id="lab-modal-season" value={data?.season ?? ''} onChange={e => setSeason(Number(e.target.value))}>
                                    {ki.seasons.map(s => <option key={s.season} value={s.season}>{s.label}</option>)}
                                </select>
                            </div>
                        </div>
                        <div className="lab-table-wrap lab-modal-table">
                            <table className="lab-table lab-stats">
                                <thead>
                                    <tr><th>Date</th><th>Opp</th><th>Result</th>{cols.map(c => <th key={c.key} className="num" title={c.label}>{c.label}</th>)}</tr>
                                </thead>
                                <tbody>
                                    {data!.log.map((g: BoxRow, i) => (
                                        <tr key={`${g.date}-${i}`}>
                                            <td>{shortDate(g.date)}{TYPE_TAG[g.type] ? <span className="lab-tag" title={g.type === 'playin' ? 'Play-in' : 'Playoffs'}>{TYPE_TAG[g.type]}</span> : null}</td>
                                            <td>{g.home ? 'vs' : '@'} {g.opp ?? '?'}</td>
                                            <td className={g.result === 'W' ? 'pos' : g.result === 'L' ? 'neg' : ''}>{g.result ? `${g.result} ${g.score}` : 'â€”'}</td>
                                            {cols.map(c => <td key={c.key} className="num">{formatStat(g[c.key] as number | string | null, { ...c, scaled: false })}</td>)}
                                        </tr>
                                    ))}
                                    {!data!.log.length && <tr><td colSpan={cols.length + 3} className="lab-muted">No games.</td></tr>}
                                </tbody>
                            </table>
                        </div>
                        <div className="lab-fine">{data!.log.length} games Â· {data!.label} Â· newest first. Season rates (FG%, AVG, ERA, SV%â€¦) come from the summed columns, so per-game mode leaves them unchanged.</div>
                    </>
                )}
                {!data && busy && <div className="lab-muted">Loadingâ€¦</div>}
            </div>
        </div>
    );
}
