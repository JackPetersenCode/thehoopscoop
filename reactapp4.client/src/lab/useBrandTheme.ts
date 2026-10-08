import { useEffect } from 'react';

// The Lab and the Pro page wear The Sports Betting Lab's dark brand over the whole page;
// the classic pages keep their own look. The class comes off on unmount, so navigating
// back to a classic page restores it.
export default function useBrandTheme() {
    useEffect(() => {
        document.body.classList.add('brand-dark');
        return () => { document.body.classList.remove('brand-dark'); };
    }, []);
}

export const BRAND_LOGO = 'https://sportsbettinglab.bet/sbl_logo.png';
