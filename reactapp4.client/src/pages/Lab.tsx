import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchMeta, fetchUsage, LabError, Meta, Sport, SPORTS, UsageInfo } from '../lab/api';
import PriceCheck from '../lab/PriceCheck';
import ProDesk from '../lab/ProDesk';
import PropTool from '../lab/PropTool';
import StatsTable from '../lab/StatsTable';
import useBrandTheme, { BRAND_LOGO } from '../lab/useBrandTheme';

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
    // refresh the allowance chip whenever the tool changes; each tool's own answers keep it
    // current between switches via free_left
    useEffect(() => { fetchUsage().then(setUsage).catch(() => setUsage(null)); }, [mode]);

    const sm = meta?.sports[sport];
    const left = usage?.metered && usage.left ? usage.left[mode === 'check' ? 'inquiry' : 'prop'] : null;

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
                        <span className={`lab-free-chip ${left === 0 ? 'none' : ''}`}>{left} free lookup{left === 1 ? '' : 's'} left · <Link to="/pro">Pro is unlimited</Link></span>
                    )}
                    <Link to="/NBA">classic NBA</Link> · <Link to="/MLB">classic MLB</Link> · <Link to="/pro">account</Link> · <a href="https://sportsbettinglab.bet">free picks</a>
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
