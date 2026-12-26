// The Lab API through the explorer's own server (/api/lab/* -> the pipeline host).
// The bearer header is installed globally (auth/ProAuth.ts), so these are plain GETs.
import axios from 'axios';

export type Sport = 'nba' | 'mlb' | 'nfl' | 'nhl';
export const SPORTS: Sport[] = ['nba', 'mlb', 'nfl', 'nhl'];

export interface SeasonInfo { season: number; label: string; games: number }
export interface PropStat { key: string; label: string; kind: string }
// scaled: this value is already per game; total: a season total the page may divide by GP
export interface ColumnInfo { key: string; label: string; pct?: boolean; dp?: number | null; scaled?: boolean; total?: boolean }

// Which games a line or a hit rate counts (game_types.STYPES on the server). 'regular' is the
// season line league sites show; 'postseason' is the playoffs plus the NBA play-in.
export type SeasonType = 'regular' | 'postseason' | 'all';
export function seasonTypeOptions(sport: Sport): { value: SeasonType; label: string }[] {
    return [
        { value: 'regular', label: 'Regular season' },
        { value: 'postseason', label: sport === 'nba' ? 'Playoffs + play-in' : 'Playoffs' },
        { value: 'all', label: 'All games' },
    ];
}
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
export interface MarketLine { line: number; fair_over: number; fair_under: number; source: string; best_over: [number, string] | null; best_under: [number, string] | null; n_books: number; label?: RungLabel }
export interface PropResult {
    sport: Sport;
    player: { player_id: string; name: string; position: string | null };
    stat: { key: string; label: string; kind: string };
    line: number;
    side: 'over' | 'under';
    rows: GameRow[];
    summary: { all: Rate; last5: Rate; last10: Rate; last20: Rate; home: Rate; away: Rate; by_season: SeasonRate[] };
    market: { lines: MarketLine[]; nearest: MarketLine | null };
    free_left?: number | null;
}

// --- the price-check tools (the Discord bots behind a UI) and the free-tier meter ------
// Server answers carry free_left: lookups left today for a metered free member, null for
// Pro or when nothing is gated. 429 from any tool means the day's allowance is spent.
export interface FairResult {
    sport: Sport; player: string; stat: string; line: number;
    p_over: number; p_under: number; fair_dec_over: number; fair_dec_under: number;
    best_over: [number, string] | null; best_under: [number, string] | null;
    source: string; free_left: number | null;
    label?: RungLabel; main_line?: number | null;
}
// The alternate-line ladder (lab/ladder.py): every line the books quote for a prop, each
// with a fair P(over) anchored to the sharp price at the main line and a label saying how
// much to trust it: 'sharp' (the main line, the feed's own price), 'anchored' (a rung the
// calibration has not condemned, from 2+ books), 'estimate' (a deep tail or thin rung).
export type RungLabel = 'sharp' | 'anchored' | 'estimate';
export interface PickemQuote { book: string; line: number; over_mult: number | null; under_mult: number | null }
export interface Rung {
    line: number; p_over: number; p_cons: number | null; n_books: number; label: RungLabel; band: string;
    fair_over: number; fair_under: number; main: boolean;
    best_over: [number, string] | null; best_under: [number, string] | null;
    pickem?: PickemQuote[];
}
export interface Ladder {
    sport: Sport; player: string; stat: string; main_line: number | null; sharp_main: number | null;
    game: { event_ref: string; home: string | null; away: string | null; commence_ts: string | null } | null;
    rungs: Rung[]; n_books: number; note?: string | null; free_left: number | null;
    pickem?: PickemQuote[]; pickem_unpriced?: PickemQuote[];
}
export const LABEL_TEXT: Record<RungLabel, string> = { sharp: 'sharp', anchored: 'sharp-anchored', estimate: 'estimate' };
export const LABEL_HELP: Record<RungLabel, string> = {
    sharp: 'The main line: the sharp consensus price itself, vig removed.',
    anchored: 'An alternate line the books put at 25–75%, priced from their ladder and anchored to the sharp price at the main line. Checked against results.',
    estimate: 'A longshot or heavy-favorite line (outside 25–75%), or one between quoted lines. Out here a point of probability is several points of EV, so no edge is shown until results prove the pricing.',
};

export function fetchLadder(p: { sport: Sport; player: string; stat: string; line?: number | null }): Promise<Ladder & { typed?: FairResult | null }> {
    return get<Ladder & { typed?: FairResult | null }>('ladder', p);
}
export interface ParlayLegIn { sport: Sport; player: string; stat: string; line: number; side: 'over' | 'under' }
export interface ParlayLegOut extends ParlayLegIn { p: number; best: [number, string] | null; source: string }
export interface ParlayResult {
    ok: boolean;
    legs?: ParlayLegOut[]; joint?: number; fair_payout?: number; best_product?: number | null;
    payout?: number | null; ev?: number | null;
    missing?: ParlayLegIn[]; priced?: ParlayLegOut[];
    free_left?: number | null;
}
export interface LogResult {
    sport: Sport; player: string; stat: string; line: number;
    values: (number | null)[]; hit_over: number | null; fair_over: number | null;
    best_over: [number, string] | null; best_under: [number, string] | null;
    rungs?: { line: number; fair_over: number; label: RungLabel }[];
    free_left: number | null;
}
export interface UsageInfo { metered: boolean; limit: number; left: { inquiry: number; prop: number } | null }

export function fetchFair(p: { sport: Sport; player: string; stat: string; line: number }): Promise<FairResult> {
    return get<FairResult>('fair', p);
}

export function parlayLegText(l: ParlayLegIn): string {
    return `${l.sport} ${l.player} ${l.stat} ${l.line} ${l.side}`;
}

export function fetchParlay(legs: ParlayLegIn[], payout?: number | null): Promise<ParlayResult> {
    return get<ParlayResult>('parlay', { legs: legs.map(parlayLegText).join('; '), payout: payout ?? undefined });
}

export function fetchLog(p: { sport: Sport; player: string; stat: string; line: number }): Promise<LogResult> {
    return get<LogResult>('log', p);
}

export function fetchUsage(): Promise<UsageInfo> {
    return get<UsageInfo>('usage', {});
}

export function isLimit(e: unknown): boolean {
    return e instanceof LabError && e.status === 429;
}

export interface TableRow { player_id: string; name: string; position: string | null; team: string | null; games: number; [k: string]: number | string | null }
export interface TableResult {
    sport: Sport; season: number; label: string; kind: string; per: 'totals' | 'per_game'; stype?: SeasonType; opponent?: string | null;
    columns: ColumnInfo[]; sort: string; desc: boolean; limit: number; offset: number; total: number; rows: TableRow[];
}

// The stats table's player pop-up (queries.player_card): a line per season and career for
// every table the player appears in (totals), and one season's box scores.
export interface SeasonLine { season: number; label: string; games: number; team: string | null; [k: string]: number | string | null }
export interface CardKind { key: string; label: string; columns: ColumnInfo[]; seasons: SeasonLine[]; career: { games: number; team: string | null; [k: string]: number | string | null } }
export interface BoxRow { date: string; type: string; home: boolean; opp: string | null; result: 'W' | 'L' | 'T' | null; score: string | null; [k: string]: number | string | boolean | null }
export interface PlayerCard {
    sport: Sport; stype: SeasonType;
    player: { player_id: string; name: string; position: string | null; bats: string | null; throws: string | null; team: string | null; team_name: string | null };
    kinds: CardKind[]; kind: string | null; season: number | null; label: string | null; log: BoxRow[];
}

export function fetchPlayer(p: { sport: Sport; player_id: string; kind?: string; season?: number; stype: SeasonType }): Promise<PlayerCard> {
    return get<PlayerCard>('player', p);
}

export class LabError extends Error {
    status: number;
    constructor(status: number, message: string) { super(message); this.status = status; }
}

// A bare 502/503/504 or a dropped connection is the hosting layer, not the Lab: Fly's proxy
// answers that way for a request that lands while a machine is suspending or cold-starting.
// Every Lab call is an idempotent GET, so one retry after a short pause covers it.
const TRANSIENT = new Set([502, 503, 504]);
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

// --- the free allowance, kept current across the page -------------------------------------
// The server meters two pools (3 distinct lookups a day each): 'prop' for the prop tool and
// 'inquiry' for the price-check family. Every metered answer carries `free_left`, and a 429
// names its pool. Both are announced here, from the one place every Lab call passes through,
// so the header chip follows the tools instead of the number it fetched when the tab opened --
// on 2026-10-15 it still read "3 free lookups left" beside a tool that had just said 0.
export type Pool = 'inquiry' | 'prop';
export const POOL_OF: Record<string, Pool> = { prop: 'prop', fair: 'inquiry', ladder: 'inquiry', parlay: 'inquiry', log: 'inquiry' };
export const POOL_LABEL: Record<Pool, string> = { prop: 'prop lookup', inquiry: 'price check' };
export const USAGE_EVENT = 'lab-usage';
export interface UsageDetail { pool: Pool; left: number }
export function announceUsage(pool: Pool, left: number): void {
    window.dispatchEvent(new CustomEvent<UsageDetail>(USAGE_EVENT, { detail: { pool, left } }));
}

async function get<T>(path: string, params: Record<string, unknown>, attempt = 0): Promise<T> {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') clean[k] = v;
    const pool = POOL_OF[path.split('/')[0]];
    try {
        const r = await axios.get(`/api/lab/${path}`, { params: clean });
        const left = (r.data as { free_left?: unknown })?.free_left;
        if (pool && typeof left === 'number') announceUsage(pool, left);
        return r.data as T;
    } catch (e: unknown) {
        const res = axios.isAxiosError(e) ? e.response : undefined;
        const status = res?.status ?? 0;
        const body = (res?.data ?? {}) as { detail?: unknown; message?: unknown };
        const detail = body.detail ?? body.message;
        if (status === 429 && pool) announceUsage(pool, 0);
        if (attempt === 0 && (status === 0 || (TRANSIENT.has(status) && detail === undefined))) {
            await sleep(1200);
            return get<T>(path, params, 1);
        }
        const msg = detail ?? (status ? `The Lab did not answer (HTTP ${status}). Try again in a moment.` : 'No connection. Try again in a moment.');
        throw new LabError(status, typeof msg === 'string' ? msg : JSON.stringify(msg));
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

export function fetchProp(p: { sport: Sport; player_id: string; stat: string; line: number; side: 'over' | 'under'; season?: number | null; home?: boolean | null; opponent?: string | null; last?: number | null; stype?: SeasonType }): Promise<PropResult> {
    return get<PropResult>('prop', p);
}

export function fetchTable(p: { sport: Sport; season: number; kind?: string; per: 'totals' | 'per_game'; team?: string; position?: string; min_games?: number; sort?: string; desc?: boolean; limit?: number; offset?: number; q?: string; stype?: SeasonType; opponent?: string }): Promise<TableResult> {
    return get<TableResult>('table', p);
}

// --- the Pro desk: what the Pro Discord channel gets, on the website (2026-10-12) ---------
// Built on the server by the same functions as the Discord posts (lab/prodesk.py), so the
// page and the channel always show the same numbers. Lab Pro only.
export type Tier = 'proven' | 'edge' | 'price' | 'model' | 'unproven' | 'efficient';
export interface Signal {
    sport: Sport; book: string; player: string; stat: string; line: number; side: 'OVER' | 'UNDER';
    price: number; fair: number | null; ev: number; tier: Tier; matchup: string | null;
    cat_n: number; cat_clv: number | null; cat_roi: number | null;
}
export interface PriceGap { sport: Sport; player: string; stat: string; line: number; side: string; book: string; best: number; worst: number; edge: number; n_books: number }
export interface SharpMove { sport: Sport; book: string; player: string; stat: string; line: number; side: string; open: number; now: number; move: number; toward_us: boolean; price: number; recommended: boolean }
export interface SheetRow {
    sport: Sport; player: string; stat: string; line: number; side: string; hits: number; games: number; hit_rate: number;
    fair: number; best: [number, string]; ev: number; mispriced: boolean; matchup: string; last: (number | null)[];
}
export interface BoardRow {
    rank: number; kind: 'entry' | 'single'; sport: string; book: string; label: string; payout: number; p: number; stake: number;
    tier: Tier; starts_at: string | null; conviction: boolean; conviction_stake: number | null; started: boolean;
}
export interface AlertRow { at: string; sport: string; market: string; player: string; stat: string; side: string; line: number | null; book: string; best: number; worst: number; edge: number; n_books: number; game_date: string }
export interface ProDesk {
    date: string; generated: string;
    signals: Signal[]; prices: PriceGap[]; moves: SharpMove[]; sheet: SheetRow[];
    board: { rows: BoardRow[]; record: { n: number; wins: number; losses: number; roi: number | null; clv_pos: number | null } };
    alerts: AlertRow[];
    posted: Record<'signals' | 'prices' | 'moves' | 'sheet', string | null>;
    limits: Record<'signals' | 'prices' | 'moves' | 'sheet', number>;
    note: string;
}
export function fetchProDesk(fresh = false): Promise<ProDesk> {
    return get<ProDesk>('pro/desk', fresh ? { fresh: true } : {});
}

export function american(dec: number): string {
    return dec >= 2 ? `+${Math.round((dec - 1) * 100)}` : `-${Math.round(100 / (dec - 1))}`;
}

// The price a fair probability is worth, in American odds: 58% is -138, 41% is +144.
// A probability at or beyond 0 or 1 has no price.
export function fairOdds(p: number | null | undefined): string {
    return p == null || !(p > 0 && p < 1) ? '—' : american(1 / p);
}

export const BOOK: Record<string, string> = { draftkings: 'DraftKings', fanduel: 'FanDuel', betmgm: 'BetMGM', caesars: 'Caesars', espnbet: 'theScore Bet', bovada: 'Bovada' };

export function pct(x: number | null | undefined, dp = 0): string {
    return x == null ? '—' : `${(x * 100).toFixed(dp)}%`;
}
