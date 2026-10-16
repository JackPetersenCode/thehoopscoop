// Lab Pro session on the client: the JWT our API issued after "Log in with Discord".
// Stored in localStorage under its own key (the admin login keeps 'token'), sent as a
// bearer header on every API call, and read locally only for display -- the API is the
// judge of what the token unlocks.
import axios from 'axios';

export const PRO_TOKEN_KEY = 'kh_pro_token';
export const DISCORD_INVITE = 'https://discord.gg/TbjXkBZWXW';
export const PICKS_SITE = 'https://sportsbettinglab.bet';
// Lab Pro is billed through Whop (decision of 2026-10-12; Discord Server Subscriptions bars
// paid gambling advice). The checkout link goes here once the Whop product exists; until
// then the page says subscriptions open soon rather than linking nowhere.
export const WHOP_URL: string | null = 'https://whop.com/sportsbettinglab-bet/lab-pro-d6';   // the Lab Pro product on Whop (2026-10-16)

export interface ProClaims {
    name?: string;
    pro: boolean;
    member: boolean;
    exp?: number;
}

export function getProToken(): string | null {
    try { return localStorage.getItem(PRO_TOKEN_KEY); } catch { return null; }
}

export function setProToken(token: string | null) {
    try {
        if (token) localStorage.setItem(PRO_TOKEN_KEY, token);
        else localStorage.removeItem(PRO_TOKEN_KEY);
    } catch { /* private mode: the session simply does not persist */ }
    installAxiosAuth();
}

export function decodeClaims(token: string | null): ProClaims | null {
    if (!token) return null;
    try {
        const payload = token.split('.')[1];
        const json = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
        const exp = typeof json.exp === 'number' ? json.exp : undefined;
        if (exp && exp * 1000 < Date.now()) return null;
        return {
            name: json['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name'] ?? json.name ?? json.unique_name,
            pro: json.pro === 'true' || json.pro === true,
            member: json.member === 'true' || json.member === true,
            exp,
        };
    } catch {
        return null;
    }
}

export function currentClaims(): ProClaims | null {
    return decodeClaims(getProToken());
}

// The API is reached through the same origin (nginx proxies /api/), so one default header
// covers every call the explorer makes. The admin token, when present, takes precedence
// so the admin page keeps working.
export function installAxiosAuth() {
    const admin = (() => { try { return localStorage.getItem('token'); } catch { return null; } })();
    const pro = getProToken();
    const token = admin || pro;
    if (token) axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
    else delete axios.defaults.headers.common['Authorization'];
}

// The callback redirects to /pro#token=...: a fragment never reaches a server log.
export function captureTokenFromHash(): boolean {
    const m = /[#&]token=([^&]+)/.exec(window.location.hash || '');
    if (!m) return false;
    setProToken(decodeURIComponent(m[1]));
    history.replaceState(null, '', window.location.pathname + window.location.search);
    return true;
}

export interface ProStatus {
    enabled: boolean;
    authenticated: boolean;
    pro: boolean;
    user: string | null;
    proRolesConfigured: boolean;
}

export async function fetchProStatus(): Promise<ProStatus> {
    const r = await axios.get('/api/DiscordAuth/status');
    return r.data as ProStatus;
}
