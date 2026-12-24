import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { captureTokenFromHash, currentClaims, DISCORD_INVITE, fetchProStatus, PICKS_SITE, ProStatus, setProToken, WHOP_URL } from '../auth/ProAuth';
import useBrandTheme, { BRAND_LOGO } from '../lab/useBrandTheme';

const ERRORS: Record<string, string> = {
    not_configured: 'Discord sign-in is not switched on for this site yet.',
    state: 'The sign-in link expired. Try again.',
    token_exchange: 'Discord did not accept the sign-in. Try again.',
    identify: 'Discord did not say who you are. Try again.',
    access_denied: 'You cancelled the Discord sign-in.',
};

const FEATURES = [
    ['Prop tool with the market\'s number', 'Hit rate for the season, the last 10 and the career, beside the fair probability from the sharp consensus and the best price across books.'],
    ['The full stats explorer', 'Every player, every season with box scores since 2016: NBA box scores, MLB batting and pitching, NHL skaters and goalies, NFL. Totals or per game, filterable by team, opponent and position, sortable on any column, with a season-by-season card and game log for every player.'],
    ['The scanner, every cycle', 'Every flagged +EV play at every book as it appears, with the fair probability, the play-to price and the category\'s own record. In #lab-pro and on the Pro desk here. The scanner, not picks.'],
    ['The full lists and the bots', 'Every best-price gap, every sharp move, the whole hit-rate sheet and the ranked board, on the Pro desk and in the Discord; unlimited /fair, /parlay and /log.'],
    ['Injury alerts', 'When an NBA rotation player is newly ruled out, #lab-pro gets one message: his teammates\' numbers this season in the games he played and the games he missed, beside where the pick\'em lines sit. The news with its context, not picks.'],
    ['Price alerts', 'Name a prop and the price you want with /alert in the Discord; the bot messages you once when a sportsbook reaches it. Prices are checked a few times a day, not live.'],
];

export default function Pro() {
    useBrandTheme();
    const [params] = useSearchParams();
    const [status, setStatus] = useState<ProStatus | null>(null);
    const [claims, setClaims] = useState(currentClaims());
    const error = params.get('error');

    useEffect(() => {
        captureTokenFromHash();
        setClaims(currentClaims());
        fetchProStatus().then(setStatus).catch(() => setStatus(null));
    }, []);

    const logout = () => { setProToken(null); setClaims(null); fetchProStatus().then(setStatus).catch(() => {}); };

    return (
        <div className="pro-page">
            <header className="pro-head">
                <a className="sbl-brand" href="https://sportsbettinglab.bet" style={{ marginRight: 0 }}>
                    <img src={BRAND_LOGO} alt="The Sports Betting Lab" />
                </a>
                <h1>Lab <span>Pro</span></h1>
                <nav className="pro-nav" aria-label="Site">
                    <a href={PICKS_SITE}>Picks</a> · <Link to="/lab">The Lab</Link> · <a href={DISCORD_INVITE} target="_blank" rel="noopener">Discord</a>
                </nav>
            </header>
            <p className="pro-lede">
                Picks stay free forever at <a href={PICKS_SITE}>sportsbettinglab.bet</a> and in the Discord.
                Lab Pro is the research desk behind them: <b>$4.99/month or $29/year</b>.
                Founding members: <b>$2.99/month locked for life</b>, first 100 only.
            </p>
            <p className="pro-lede">
                Not ready? <b>Log in with Discord for free</b> and try the Lab: 3 prop-tool lookups and
                3 price checks a day — the same tools, the same numbers. Pro removes the limit.
            </p>

            <div className="pro-status">
                {error && <p className="pro-error">{ERRORS[error] ?? `Sign-in failed (${error}).`}</p>}
                {status && !status.enabled && (
                    <p>The explorer is open to everyone until the Pro gate is switched on.</p>
                )}
                {claims ? (
                    <p>
                        Signed in as <b>{claims.name ?? 'Discord user'}</b>
                        {claims.pro ? ' · Lab Pro member ✅' : claims.member ? ' · in the Discord, not yet a Pro member' : ' · not in the Discord yet'}
                        {' '}<button className="pro-link-button" onClick={logout}>log out</button>
                    </p>
                ) : (
                    <>
                        <a className="pro-button" href="/api/DiscordAuth/login">Log in with Discord</a>
                        <p className="pro-consent">
                            By logging in you confirm you are 21+ and agree to the <a href="/terms">Terms</a> and
                            {' '}<a href="/privacy">Privacy Policy</a>. We receive your Discord ID, name and server roles — never your email or card.
                            {' '}Once you are in, <Link to="/lab">open the Lab</Link> for your free lookups.
                        </p>
                    </>
                )}
                {claims && !claims.pro && (
                    <p>
                        <Link className="lab-cta" to="/lab">Try the Lab free →</Link>
                        <span className="pro-consent" style={{ display: 'block' }}>
                            3 prop-tool lookups and 3 price checks today, the same tools and numbers as Pro. The stats tables and the Pro desk are Lab Pro.
                        </span>
                    </p>
                )}
                {claims && !claims.pro && (
                    WHOP_URL ? (
                        <p>
                            <a className="lab-cta" href={WHOP_URL} target="_blank" rel="noopener">Subscribe to Lab Pro →</a>
                            <span className="pro-consent" style={{ display: 'block' }}>
                                Billed through Whop; it gives your Discord account the Lab Pro role within a minute. Then log in again here.
                                {!claims.member && <> You need to be in the Discord first: <a href={DISCORD_INVITE}>join</a>.</>}
                            </span>
                        </p>
                    ) : (
                        <p>
                            Lab Pro subscriptions open soon (billed through Whop). Members hear first in the Discord.
                            {' '}<a href={DISCORD_INVITE}>Join the Discord</a>
                        </p>
                    )
                )}
                {claims?.pro && (
                    <p>
                        <Link className="lab-cta" to="/lab">Open the Lab →</Link>
                        <span className="pro-consent" style={{ display: 'block' }}>
                            Prop tool, price check, stats tables and the Pro desk. NBA · MLB · NFL · NHL, every season, unlimited.
                        </span>
                    </p>
                )}
            </div>

            <div className="pro-features">
                {FEATURES.map(([title, body]) => (
                    <div className="pro-feature" key={title}>
                        <h3>{title}</h3>
                        <p>{body}</p>
                    </div>
                ))}
            </div>

            <p className="pro-fine">
                Tools and data, not advice. Cancel any time; a month you did not use is refunded on request.
                21+. Gambling problem? Call <a href="tel:18004262537">1-800-GAMBLER</a>.
                {' '}<a href="/terms">Terms</a> · <a href="/privacy">Privacy</a>.
            </p>
        </div>
    );
}
