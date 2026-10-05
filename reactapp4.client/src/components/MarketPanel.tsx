import { useEffect, useMemo, useState } from 'react';
import { PropBetStats } from '../interfaces/PropBetStats';

// Lab Pro: the market's number beside the hit rate. The picks site publishes
// props_fair.json every odds cycle (fair over/under from the sharp consensus, best price per
// side across the sportsbooks we log) for every prop quoted today. This panel joins it to
// whatever the prop tool has selected: the player(s), the stat(s) and the line. Data, not a
// pick; the point is that a hit rate without a price is half a number.

const FEED_URL = 'https://sportsbettinglab.bet/props_fair.json';

interface MarketRow {
    sport: string;
    player: string;
    stat: string;
    line: number;
    fair_over: number;
    fair_under: number;
    source: string;
    n_books: number;
    best_over: [number, string] | null;
    best_under: [number, string] | null;
    commence: string | null;
}

interface Feed { generated: string; note: string; props: MarketRow[] }

// explorer stat accessor -> the warehouse's stat_type (the books' wording)
const STAT_MAP: Record<string, Record<string, string>> = {
    nba: { pts: 'points', reb: 'rebounds', ast: 'assists', stl: 'steals', blk: 'blocked shots', tov: 'turnovers', fg3m: '3-pt made' },
    mlb_hitting: {
        hits: 'hits', totalBases: 'total bases', singles: 'singles', doubles: 'doubles', triples: 'triples', homeRuns: 'home runs',
        strikeOuts: 'batter strikeouts', baseOnBalls: 'batter walks', rbi: 'rbis', runs: 'runs', stolenBases: 'stolen bases',
    },
    mlb_pitching: { strikeOuts: 'pitcher strikeouts', outs: 'pitching outs', hits: 'hits allowed', earnedRuns: 'earned runs allowed', walks: 'walks allowed' },
};

const BOOK: Record<string, string> = { draftkings: 'DraftKings', fanduel: 'FanDuel', betmgm: 'BetMGM', caesars: 'Caesars', espnbet: 'theScore Bet', bovada: 'Bovada' };

let feedCache: Promise<Feed> | null = null;
function loadFeed(): Promise<Feed> {
    if (!feedCache) {
        feedCache = fetch(FEED_URL, { cache: 'no-store' }).then(r => {
            if (!r.ok) throw new Error(`feed ${r.status}`);
            return r.json() as Promise<Feed>;
        }).catch(e => { feedCache = null; throw e; });
    }
    return feedCache;
}

export function american(dec: number): string {
    return dec >= 2 ? `+${Math.round((dec - 1) * 100)}` : `-${Math.round(100 / (dec - 1))}`;
}

function norm(s: string): string {
    return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[.'’]/g, '').replace(/\s+/g, ' ').trim();
}

interface Props {
    sport: 'nba' | 'mlb';
    mode?: 'hitting' | 'pitching';
    playerNames: string[];
    stats: PropBetStats[];
    line: number | string | null;
}

export default function MarketPanel({ sport, mode, playerNames, stats, line }: Props) {
    const [feed, setFeed] = useState<Feed | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let alive = true;
        loadFeed().then(f => { if (alive) setFeed(f); }).catch(e => { if (alive) setError(String(e)); });
        return () => { alive = false; };
    }, []);

    const chosen = typeof line === 'number' ? line : parseFloat(String(line ?? ''));
    const map = STAT_MAP[sport === 'mlb' ? `mlb_${mode ?? 'hitting'}` : 'nba'];

    const rows = useMemo(() => {
        if (!feed) return [];
        const out: { player: string; statLabel: string; market: MarketRow | null; exact: boolean; wanted: string }[] = [];
        for (const name of playerNames) {
            for (const st of stats) {
                const wanted = map[st.accessor];
                if (!wanted) { out.push({ player: name, statLabel: st.label, market: null, exact: false, wanted: '' }); continue; }
                const quotes = feed.props.filter(p => p.sport === sport && p.stat === wanted && norm(p.player) === norm(name));
                if (!quotes.length) { out.push({ player: name, statLabel: st.label, market: null, exact: false, wanted }); continue; }
                let best = quotes[0];
                if (!isNaN(chosen)) {
                    best = quotes.reduce((a, b) => Math.abs(b.line - chosen) < Math.abs(a.line - chosen) ? b : a, quotes[0]);
                }
                out.push({ player: name, statLabel: st.label, market: best, exact: !isNaN(chosen) && best.line === chosen, wanted });
            }
        }
        return out;
    }, [feed, playerNames, stats, chosen, sport, map]);

    if (!playerNames.length || !stats.length) return null;

    return (
        <div className="market-panel">
            <div className="market-title">Market today <span className="market-sub">fair = sharp consensus, vig removed · best price across books · not a pick</span></div>
            {error && <div className="market-note">Market feed unavailable right now ({error}).</div>}
            {!feed && !error && <div className="market-note">Loading the market…</div>}
            {feed && (
                <table className="market-table">
                    <thead>
                        <tr><th>Player</th><th>Prop</th><th>Line</th><th>Fair over</th><th>Fair under</th><th>Best over</th><th>Best under</th><th>Books</th></tr>
                    </thead>
                    <tbody>
                        {rows.map((r, i) => r.market ? (
                            <tr key={i} className={r.exact ? '' : 'market-nearest'}>
                                <td>{r.player}</td>
                                <td>{r.statLabel}</td>
                                <td>{r.market.line}{!r.exact && !isNaN(chosen) ? <span className="market-sub"> (nearest to {chosen})</span> : ''}</td>
                                <td>{(r.market.fair_over * 100).toFixed(0)}%</td>
                                <td>{(r.market.fair_under * 100).toFixed(0)}%</td>
                                <td>{r.market.best_over ? `${american(r.market.best_over[0])} ${BOOK[r.market.best_over[1]] ?? r.market.best_over[1]}` : '—'}</td>
                                <td>{r.market.best_under ? `${american(r.market.best_under[0])} ${BOOK[r.market.best_under[1]] ?? r.market.best_under[1]}` : '—'}</td>
                                <td>{r.market.n_books}</td>
                            </tr>
                        ) : (
                            <tr key={i} className="market-nearest">
                                <td>{r.player}</td><td>{r.statLabel}</td>
                                <td colSpan={6} className="market-sub">{r.wanted ? 'not quoted today' : 'no market for this stat'}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
            {feed && <div className="market-note">Feed generated {new Date(feed.generated).toLocaleString()} · 21+</div>}
        </div>
    );
}
