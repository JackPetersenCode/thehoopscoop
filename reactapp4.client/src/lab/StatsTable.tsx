import { useCallback, useEffect, useMemo, useState } from 'react';
import { ColumnInfo, fetchTable, LabError, SeasonType, seasonTypeOptions, Sport, SportMeta, TableResult, TableRow } from './api';
import PlayerModal from './PlayerModal';
import { LockStatus, ProLocked, StatsPreview } from './ProLocked';

// Season totals or per-game averages for every player, every column of the box table,
// sorted on the server by any column. Four sports, every season with box scores. Defaults
// to the regular season, so a line matches what NBA.com, ESPN and the league sites show.
const PAGE = 100;

export function formatStat(v: number | string | null, c: ColumnInfo): string {
    if (v == null) return '—';
    if (typeof v !== 'number') return v;
    if (c.pct) return `${v.toFixed(1)}%`;
    if (c.dp != null) {
        // three-place rates read the way baseball and hockey write them: .250, .915, 1.000
        const s = v.toFixed(c.dp);
        return c.dp === 3 && v >= 0 && v < 1 ? s.slice(1) : s;
    }
    // a per-game value reads to one decimal like the league sites (3.5, 0.4, 26.6) -- it showed
    // "3.50" next to "26.5" -- and a count stays a whole number
    if (c.scaled) return v.toFixed(1);
    // innings are stored as true decimals (6.333) and written in outs, the way box scores do: 6.1
    if (c.key === 'ip') {
        const whole = Math.floor(v + 1e-9);
        return `${whole}.${Math.min(2, Math.round((v - whole) * 3))}`;
    }
    return Number.isInteger(v) ? String(v) : v.toFixed(1);
}

export default function StatsTable({ sport, meta }: { sport: Sport; meta: SportMeta }) {
    const [season, setSeason] = useState<number>(meta.seasons[0]?.season ?? 0);
    const [stype, setStype] = useState<SeasonType>('regular');
    const [kind, setKind] = useState<string>(meta.kinds[0]?.key ?? '');
    const [per, setPer] = useState<'totals' | 'per_game'>('totals');
    const [team, setTeam] = useState('');
    const [opponent, setOpponent] = useState('');
    const [open, setOpen] = useState<TableRow | null>(null);
    const closeCard = useCallback(() => setOpen(null), []);
    const [position, setPosition] = useState('');
    const [minGames, setMinGames] = useState<string>('1');
    const [q, setQ] = useState('');
    const [sort, setSort] = useState<string | undefined>(undefined);
    const [desc, setDesc] = useState(true);
    const [offset, setOffset] = useState(0);
    const [data, setData] = useState<TableResult | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    // 401/403 from the server: not an error, a surface this member does not have. The table
    // shows a blurred placeholder under the offer (ProLocked) instead of a red line.
    const [locked, setLocked] = useState<LockStatus | null>(null);

    useEffect(() => { setSeason(meta.seasons[0]?.season ?? 0); setKind(meta.kinds[0]?.key ?? ''); setTeam(''); setOpponent(''); setSort(undefined); setOffset(0); setData(null); setOpen(null); }, [sport, meta]);
    useEffect(() => { setOffset(0); }, [season, stype, kind, per, team, opponent, position, minGames, q, sort, desc]);

    useEffect(() => {
        if (!season || !kind) return;
        let alive = true;
        setBusy(true); setError(null);
        const t = window.setTimeout(() => {
            fetchTable({ sport, season, kind, per, team: team || undefined, opponent: opponent || undefined, position: position || undefined, min_games: Number(minGames) || 1, sort, desc, limit: PAGE, offset, q: q || undefined, stype })
                .then(r => { if (alive) { setData(r); setLocked(null); } })
                .catch((e: LabError) => {
                    if (!alive) return;
                    if (e.status === 401 || e.status === 403) { setLocked(e.status); setData(null); }
                    else setError(e.message);
                })
                .finally(() => { if (alive) setBusy(false); });
        }, 150);
        return () => { alive = false; window.clearTimeout(t); };
    }, [sport, season, stype, kind, per, team, opponent, position, minGames, q, sort, desc, offset]);

    const onSort = (key: string) => {
        if (data?.sort === key) setDesc(d => !d);
        else { setSort(key); setDesc(key !== 'name'); }
    };

    const teams = useMemo(() => meta.teams[String(season)] ?? [], [meta, season]);
    const kindInfo = meta.kinds.find(k => k.key === kind);
    const stypeLabel = seasonTypeOptions(sport).find(o => o.value === stype)?.label.toLowerCase();
    const oppAbbrev = teams.find(t => t.team_id === opponent)?.abbrev;

    // a team that is not in the new season's list (relocated, or the season has not started)
    // would otherwise stay selected but invisible
    useEffect(() => {
        if (team && !teams.some(t => t.team_id === team)) setTeam('');
        if (opponent && !teams.some(t => t.team_id === opponent)) setOpponent('');
    }, [teams, team, opponent]);

    return (
        <div className="lab-tool">
            <div className="lab-controls">
                <div className="lab-field">
                    <label>Season</label>
                    <select value={season} onChange={e => setSeason(Number(e.target.value))}>
                        {meta.seasons.map(se => <option key={se.season} value={se.season}>{se.label}</option>)}
                    </select>
                </div>
                <div className="lab-field">
                    <label>Games</label>
                    <select value={stype} onChange={e => setStype(e.target.value as SeasonType)}>
                        {seasonTypeOptions(sport).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                </div>
                {meta.kinds.length > 1 && (
                    <div className="lab-field">
                        <label>Table</label>
                        <select value={kind} onChange={e => { setKind(e.target.value); setSort(undefined); }}>
                            {meta.kinds.map(k => <option key={k.key} value={k.key}>{k.label}</option>)}
                        </select>
                    </div>
                )}
                <div className="lab-field lab-field-auto">
                    <label>Mode</label>
                    <div className="lab-toggle">
                        <button className={per === 'totals' ? 'on' : ''} onClick={() => setPer('totals')}>Totals</button>
                        <button className={per === 'per_game' ? 'on' : ''} onClick={() => setPer('per_game')}>Per game</button>
                    </div>
                </div>
                <div className="lab-field">
                    <label>Team</label>
                    <select value={team} onChange={e => setTeam(e.target.value)}>
                        <option value="">All teams</option>
                        {teams.map(t => <option key={t.team_id} value={t.team_id}>{t.abbrev} · {t.name}</option>)}
                    </select>
                </div>
                <div className="lab-field">
                    <label>Opponent</label>
                    <select value={opponent} onChange={e => setOpponent(e.target.value)}>
                        <option value="">All opponents</option>
                        {teams.filter(t => t.team_id !== team).map(t => <option key={t.team_id} value={t.team_id}>{t.abbrev} · {t.name}</option>)}
                    </select>
                </div>
                <div className="lab-field lab-field-narrow">
                    <label>Position</label>
                    <input value={position} onChange={e => setPosition(e.target.value)} placeholder="any" />
                </div>
                <div className="lab-field lab-field-narrow">
                    <label>Min games</label>
                    <input type="number" min={1} value={minGames} onChange={e => setMinGames(e.target.value)} />
                </div>
                <div className="lab-field">
                    <label>Name</label>
                    <input value={q} onChange={e => setQ(e.target.value)} placeholder="filter by name" />
                </div>
            </div>

            {error && <div className="lab-error">{error}</div>}
            {locked && (
                <ProLocked status={locked} title="The stats tables are for Lab Pro members"
                    blurb="Every player, every season with box scores, every column of the box table: NBA box, advanced, four-factors, scoring, misc and lineups; MLB batting and pitching with splits; NHL skaters and goalies; NFL. Totals or per game, filterable by team, opponent and position, sortable on any column, with a season-by-season card and game log for every player.">
                    <StatsPreview sport={sport} />
                </ProLocked>
            )}
            {data && (
                <>
                    <div className="lab-log-head">
                        <span className="lab-muted">{data.total} players · {data.label} {stypeLabel}{oppAbbrev ? ` vs ${oppAbbrev}` : ''} · {kindInfo?.label} · {per === 'totals' ? 'totals' : 'per game'}{busy ? ' · loading…' : ''}</span>
                        <span>
                            <button className="lab-link" disabled={offset === 0} onClick={() => setOffset(o => Math.max(0, o - PAGE))}>‹ prev</button>
                            <span className="lab-muted"> {offset + 1}–{Math.min(offset + PAGE, data.total)} </span>
                            <button className="lab-link" disabled={offset + PAGE >= data.total} onClick={() => setOffset(o => o + PAGE)}>next ›</button>
                        </span>
                    </div>
                    <div className="lab-table-wrap">
                        <table className="lab-table lab-stats">
                            <thead>
                                <tr>
                                    <th>#</th>
                                    <th className={`sortable ${data.sort === 'name' ? 'sorted' : ''}`} onClick={() => onSort('name')}>Player</th>
                                    <th>Team</th><th>Pos</th>
                                    {data.columns.map(c => (
                                        <th key={c.key} className={`num sortable ${data.sort === c.key ? 'sorted' : ''}`} onClick={() => onSort(c.key)} title={c.label}>
                                            {c.label}{data.sort === c.key ? (data.desc ? ' ▾' : ' ▴') : ''}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {data.rows.map((r, i) => (
                                    <tr key={r.player_id}>
                                        <td className="lab-muted">{offset + i + 1}</td>
                                        <td><button className="lab-player-link" onClick={() => setOpen(r)} title="Season-by-season stats and game log">{r.name ?? r.player_id}</button></td>
                                        <td>{r.team ?? ''}</td><td>{r.position ?? ''}</td>
                                        {data.columns.map(c => <td key={c.key} className={`num ${data.sort === c.key ? 'sorted' : ''}`}>{formatStat(r[c.key] as any, c)}</td>)}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <div className="lab-fine">Box scores from the warehouse; rates (FG%, AVG, ERA, SV%…) are computed from the summed columns, so they are the same in both modes. Click a column to sort, or a player for their seasons and game log.{oppAbbrev ? ` With an opponent chosen, every line is only the games against ${oppAbbrev}.` : ''}</div>
                </>
            )}
            {open && (
                <PlayerModal sport={sport} playerId={open.player_id} name={open.name ?? open.player_id}
                    kind={kind} season={season} stype={stype} onClose={closeCard} />
            )}
        </div>
    );
}
