// The Lab API through the explorer's own server (/api/lab/* -> the pipeline host).
// The bearer header is installed globally (auth/ProAuth.ts), so these are plain GETs.
import axios from 'axios';

export type Sport = 'nba' | 'mlb' | 'nfl' | 'nhl';
export const SPORTS: Sport[] = ['nba', 'mlb', 'nfl', 'nhl'];

export interface SeasonInfo { season: number; label: string; games: number }
export interface PropStat { key: string; label: string; kind: string }
export interface ColumnInfo { key: string; label: string; pct?: boolean }
export interface KindInfo { key: string; label: string; columns: ColumnInfo[] }
export interface TeamInfo { team_id: string; abbrev: string; name: string }
export interface SportMeta {
    name: string;
    seasons: SeasonInfo[];
    prop_stats: PropStat[];
    kinds: KindInfo[];
    teams: Record<string, TeamInfo[]>;
}
export interface Meta { sports: Record<Sport, SportMeta>; generated: string }

export interface PlayerHit { player_id: string; name: string; position: string | null; team: string | null; last_game: string | null; games: number }

export interface Rate { games: number; hits: number; rate: number | null; avg: number | null }
export interface SeasonRate extends Rate { season: number; label: string }
export interface GameRow { date: string; season: number; home: boolean; opp: string | null; value: number | null; hit: 'hit' | 'miss' | 'push' | null; score: string | null }
export interface MarketLine { line: number; fair_over: number; fair_under: number; source: string; best_over: [number, string] | null; best_under: [number, string] | null; n_books: number }
export interface PropResult {
    sport: Sport;
    player: { player_id: string; name: string; position: string | null };
    stat: { key: string; label: string; kind: string };
    line: number;
    side: 'over' | 'under';
    rows: GameRow[];
    summary: { all: Rate; last5: Rate; last10: Rate; last20: Rate; home: Rate; away: Rate; by_season: SeasonRate[] };
    market: { lines: MarketLine[]; nearest: MarketLine | null };
}

export interface TableRow { player_id: string; name: string; position: string | null; team: string | null; games: number; [k: string]: number | string | null }
export interface TableResult {
    sport: Sport; season: number; label: string; kind: string; per: 'totals' | 'per_game';
    columns: ColumnInfo[]; sort: string; desc: boolean; limit: number; offset: number; total: number; rows: TableRow[];
}

export class LabError extends Error {
    status: number;
    constructor(status: number, message: string) { super(message); this.status = status; }
}

async function get<T>(path: string, params: Record<string, unknown>): Promise<T> {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') clean[k] = v;
    try {
        const r = await axios.get(`/api/lab/${path}`, { params: clean });
        return r.data as T;
    } catch (e: any) {
        const status = e?.response?.status ?? 0;
        const detail = e?.response?.data?.detail ?? e?.response?.data?.message ?? e?.message ?? 'request failed';
        throw new LabError(status, typeof detail === 'string' ? detail : JSON.stringify(detail));
    }
}

let metaCache: Promise<Meta> | null = null;
export function fetchMeta(): Promise<Meta> {
    if (!metaCache) metaCache = get<Meta>('meta', {}).catch(e => { metaCache = null; throw e; });
    return metaCache;
}

export function searchPlayers(sport: Sport, q: string): Promise<PlayerHit[]> {
    return get<{ players: PlayerHit[] }>('players', { sport, q }).then(r => r.players);
}

export function fetchProp(p: { sport: Sport; player_id: string; stat: string; line: number; side: 'over' | 'under'; season?: number | null; home?: boolean | null; opponent?: string | null; last?: number | null }): Promise<PropResult> {
    return get<PropResult>('prop', p);
}

export function fetchTable(p: { sport: Sport; season: number; kind?: string; per: 'totals' | 'per_game'; team?: string; position?: string; min_games?: number; sort?: string; desc?: boolean; limit?: number; offset?: number; q?: string }): Promise<TableResult> {
    return get<TableResult>('table', p);
}

export function american(dec: number): string {
    return dec >= 2 ? `+${Math.round((dec - 1) * 100)}` : `-${Math.round(100 / (dec - 1))}`;
}

export const BOOK: Record<string, string> = { draftkings: 'DraftKings', fanduel: 'FanDuel', betmgm: 'BetMGM', caesars: 'Caesars', espnbet: 'theScore Bet', bovada: 'Bovada' };

export function pct(x: number | null | undefined, dp = 0): string {
    return x == null ? '—' : `${(x * 100).toFixed(dp)}%`;
}
