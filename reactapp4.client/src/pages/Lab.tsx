import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchMeta, LabError, Meta, Sport, SPORTS } from '../lab/api';
import PropTool from '../lab/PropTool';
import StatsTable from '../lab/StatsTable';

// The Lab: one page, four sports, every season, two tools. Replaces the sport-specific
// NBA and MLB pages as the front door; those stay reachable for anyone used to them.
export default function Lab() {
    const [meta, setMeta] = useState<Meta | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [sport, setSport] = useState<Sport>(() => (localStorage.getItem('lab_sport') as Sport) || 'nba');
    const [mode, setMode] = useState<'prop' | 'stats'>(() => (localStorage.getItem('lab_mode') as 'prop' | 'stats') || 'prop');

    useEffect(() => {
        fetchMeta().then(setMeta).catch((e: LabError) => setError(e.status === 401 ? 'Log in with Discord to use the Lab.' : e.status === 403 ? 'Lab Pro members only.' : e.status === 503 ? 'The Lab API is not switched on for this site yet.' : e.message));
    }, []);
    useEffect(() => { try { localStorage.setItem('lab_sport', sport); localStorage.setItem('lab_mode', mode); } catch { /* ignore */ } }, [sport, mode]);

    const sm = meta?.sports[sport];

    return (
        <div className="lab-page">
            <header className="lab-header">
                <div className="lab-brand">
                    <span className="lab-brand-name">THE SPORTS BETTING LAB</span>
                    <span className="lab-brand-sub">research desk · Lab Pro</span>
                </div>
                <nav className="lab-tabs">
                    {SPORTS.map(s => (
                        <button key={s} className={sport === s ? 'on' : ''} onClick={() => setSport(s)}>{s.toUpperCase()}</button>
                    ))}
                </nav>
                <nav className="lab-tabs lab-tabs-mode">
                    <button className={mode === 'prop' ? 'on' : ''} onClick={() => setMode('prop')}>Prop tool</button>
                    <button className={mode === 'stats' ? 'on' : ''} onClick={() => setMode('stats')}>Stats tables</button>
                </nav>
                <div className="lab-links">
                    <Link to="/NBA">classic NBA</Link> · <Link to="/MLB">classic MLB</Link> · <Link to="/pro">account</Link> · <a href="https://sportsbettinglab.bet">free picks</a>
                </div>
            </header>

            {error && <div className="lab-error lab-error-big">{error} {error.startsWith('Log in') && <Link to="/pro">Go to Lab Pro →</Link>}</div>}
            {!meta && !error && <div className="lab-empty">Loading the Lab…</div>}
            {sm && (mode === 'prop' ? <PropTool sport={sport} meta={sm} /> : <StatsTable sport={sport} meta={sm} />)}
            {sm && (
                <div className="lab-fine lab-coverage">
                    {sm.name}: {sm.seasons.length} seasons with box scores ({sm.seasons[sm.seasons.length - 1]?.label} to {sm.seasons[0]?.label}) · {sm.prop_stats.length} prop stats · {sm.kinds.map(k => k.label).join(', ')}
                </div>
            )}
        </div>
    );
}
