import { Link } from 'react-router-dom';

// The upsell, not an error: a free member who spent the day's allowance did nothing wrong.
// Shown by the prop tool and the price-check tools whenever the Lab API answers 429.
export function LimitNotice({ what }: { what: string }) {
    return (
        <div className="lab-limit">
            <h3>That&apos;s your 3 free {what} for today 🎉</h3>
            <p>
                Free members get 3 a day — and you clearly like the tool. <b>Lab Pro is unlimited</b>:
                every lookup, the full stats explorer, the scanner every cycle, and the bots in the Discord.
            </p>
            <p>
                <b>$4.99/month or $29/year</b> · founding rate <b>$2.99/month locked for life</b> (first 100).
            </p>
            <Link className="pro-button" to="/pro">Go unlimited with Lab Pro →</Link>
            <p className="lab-fine">Your free lookups reset at midnight ET. Repeating a lookup you already made today is always free.</p>
        </div>
    );
}

// The counter chip beside a tool: how much of the free allowance is left today.
export function FreeLeftChip({ left }: { left: number | null | undefined }) {
    if (left === null || left === undefined) return null;
    return <span className={`lab-free-chip ${left === 0 ? 'none' : ''}`}>{left} free lookup{left === 1 ? '' : 's'} left today · <Link to="/pro">Pro is unlimited</Link></span>;
}
