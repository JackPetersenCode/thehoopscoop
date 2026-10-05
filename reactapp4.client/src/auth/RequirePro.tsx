import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { fetchProStatus, ProStatus } from './ProAuth';

// Wraps the prop tools and the stats tables. While the gate is off on the server (no Discord
// secrets yet) everything renders as before; once it is on, a non-Pro visitor is sent to
// /pro, which explains the tier and carries the "Log in with Discord" button.
export default function RequirePro({ children }: { children: JSX.Element }) {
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
    // still enforces the gate on every data call.
    if (failed) return children;
    if (!status) return <div style={{ padding: '2rem', textAlign: 'center', color: '#888' }}>Checking your Lab Pro session…</div>;
    if (!status.enabled || status.pro) return children;
    return <Navigate to="/pro" replace />;
}
