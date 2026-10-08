import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { fetchProStatus, ProStatus } from './ProAuth';

// Wraps the free-tier tools (the Lab's prop tool and price check). While the gate is off
// on the server everything renders as before; once it is on, any signed-in Discord member
// gets in — free members are metered by the server (3 lookups a day), Pro is unlimited —
// and a visitor who has not signed in is sent to /pro, which carries the login button and
// the offer. Contrast RequirePro, which keeps non-members out entirely (the stats tables).
export default function RequireLogin({ children }: { children: JSX.Element }) {
    const [status, setStatus] = useState<ProStatus | null>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let alive = true;
        fetchProStatus()
            .then(s => { if (alive) setStatus(s); })
            .catch(() => { if (alive) setFailed(true); });
        return () => { alive = false; };
    }, []);

    // The status call failing (API asleep, network) must not lock the tool: the API itself
    // still enforces login and the meter on every data call.
    if (failed) return children;
    if (!status) return <div style={{ padding: '2rem', textAlign: 'center', color: '#888' }}>Checking your session…</div>;
    if (!status.enabled || status.authenticated) return children;
    return <Navigate to="/pro" replace />;
}
