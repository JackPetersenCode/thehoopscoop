import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchMeta, fetchUsage, LabError, Meta, POOL_LABEL, Sport, SPORTS, USAGE_EVENT, UsageDetail, UsageInfo } from '../lab/api';
import PriceCheck from '../lab/PriceCheck';
import ProDesk from '../lab/ProDesk';
import PropTool from '../lab/PropTool';
import StatsTable from '../lab/StatsTable';
import useBrandTheme, { BRAND_LOGO } from '../lab/useBrandTheme';
import { DISCORD_INVITE, PICKS_SITE } from '../auth/ProAuth';

// The Lab: one page, four sports, every season, three tools. Replaces the sport-specific
// NBA and MLB pages as the front door; those stay reachable for anyone used to them.
// Free members (signed in with Discord) get the prop tool and price check, 3 lookups a
// day each, metered by the server; the stats tables, the Pro desk and unlimited use are
// Lab Pro. The Pro desk spans every sport, so the sport tabs step aside for it.
type Mode = 'prop' | 'check' | 'stats' | 'desk';
const MODES: Mode[] = ['prop', 'check', 'stats', 'desk'];

export default function Lab() {
    useBrandTheme();
    const [meta, setMeta] = useState<Meta | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [sport, setSport] = useState<Sport>(() => (localStorage.getItem('lab_sport') as Sport) || 'nba');
    const [mode, setMode] = useState<Mode>(() => {
        const m = localStorage.getItem('lab_mode') as Mode | null;
        return m && MODES.includes(m) ? m : 'prop';
    });
    const [usage, setUsage] = useState<UsageInfo | null>(null);

    useEffect(() => {
        fetchMeta().then(setMeta).catch((e: LabError) => setError(e.status === 401 ? 'Log in with Discord to use the Lab — free members get 3 lookups a day.' : e.status === 403 ? 'Lab Pro members only.' : e.status === 503 ? 'The Lab API is not switched on for this site yet.' : e.message));
    }, []);
    useEffect(() => { try { localStorage.setItem('lab_sport', sport); localStorage.setItem('lab_mode', mode); } catch { /* ignore */ } }, [sport, mode]);
    // refresh the allowance chip whenever the tool changes, and follow every metered answer
    // in between (api.ts announces each tool's free_left and every 429), so the chip can
    // never disagree with the notice the tool itself just showed
    useEffect(() => { fetchUsage().then(setUsage).catch(() => setUsage(null)); }, [mode]);
    useEffect(() => {
        const onUsage = (ev: Event) => {
            const { pool, left } = (ev as CustomEvent<UsageDetail>).detail;
            setUsage(u => u?.metered && u.left ? { ...u, left: { ...u.left, [pool]: left } } : u);
        };
        window.addEventListener(USAGE_EVENT, onUsage);
        return () => window.removeEventListener(USAGE_EVENT, onUsage);
    }, []);

    const sm = meta?.sports[sport];
    const pool = mode === 'check' ? 'inquiry' : 'prop';
    const left = usage?.metered && usage.left ? usage.left[pool] : null;

    return (
        <div className="lab-page">
            <header className="lab-header">
                <a className="sbl-brand" href="https://sportsbettinglab.bet">
                    <img src={BRAND_LOGO} alt="The Sports Betting Lab" />
                    <span className="sbl-brand-sub"><b>THE LAB</b>research desk</span>
                </a>
                {mode !== 'desk' && (
                    <nav className="lab-tabs">
                        {SPORTS.map(s => (
                            <button key={s} className={sport === s ? 'on' : ''} onClick={() => setSport(s)}>{s.toUpperCase()}</button>
                        ))}
                    </nav>
                )}
                <nav className="lab-tabs lab-tabs-mode">
                    <button className={mode === 'prop' ? 'on' : ''} onClick={() => setMode('prop')}>Prop tool</button>
                    <button className={mode === 'check' ? 'on' : ''} onClick={() => setMode('check')}>Price check</button>
                    <button className={mode === 'stats' ? 'on' : ''} onClick={() => setMode('stats')}>Stats tables</button>
                    <button className={mode === 'desk' ? 'on' : ''} onClick={() => setMode('desk')} title="Lab Pro: the scanner, the full lists, the board and the alert log">Pro desk</button>
                </nav>
                <div className="lab-links">
                    {usage?.metered && (mode === 'prop' || mode === 'check') && left != null && (
                        <span className={`lab-free-chip ${left === 0 ? 'none' : ''}`}>{left} free {POOL_LABEL[pool]}{left === 1 ? '' : 's'} left today · <Link to="/pro">Pro is unlimited</Link></span>
                    )}
                    <a href={PICKS_SITE}>free picks</a> · <Link to="/pro">Lab Pro</Link> · <a href={DISCORD_INVITE} target="_blank" rel="noopener">Discord</a> · <Link to="/pro">account</Link>
                </div>
            </header>

            {error && <div className="lab-error lab-error-big">{error} {error.startsWith('Log in') && <Link to="/pro">Log in with Discord →</Link>}</div>}
            {!meta && !error && <div className="lab-empty">Loading the Lab…</div>}
            {sm && meta && mode === 'prop' && <PropTool sport={sport} meta={sm} />}
            {sm && meta && mode === 'check' && <PriceCheck sport={sport} meta={meta} />}
            {sm && meta && mode === 'stats' && <StatsTable sport={sport} meta={sm} />}
            {meta && mode === 'desk' && <ProDesk />}
            {sm && mode !== 'desk' && (
                <div className="lab-fine lab-coverage">
                    {sm.name}: {sm.seasons.length} seasons with box scores ({sm.seasons[sm.seasons.length - 1]?.label} to {sm.seasons[0]?.label}) · {sm.prop_stats.length} prop stats · {sm.kinds.map(k => k.label).join(', ')}
                </div>
            )}
        </div>
    );
}
