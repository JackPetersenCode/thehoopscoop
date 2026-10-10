const Footer = () => {
    return (
        <div className='footer'>
            <div className='copyright'>
                <span style={{ fontSize: 'medium' }}>&copy;</span> {new Date().getFullYear()} The Sports Betting Lab
                {' · '}<a href="/lab" style={{ color: 'inherit' }}>The Lab</a>{' · '}<a href="/pro" style={{ color: 'inherit' }}>Lab Pro</a>
                {' · '}<a href="https://sportsbettinglab.bet" style={{ color: 'inherit' }}>free picks, graded</a>
            </div>
            {/* plain links, not router links: /terms and /privacy are the picks site's static pages */}
            <div className='footer-rg'>
                21+ · Not betting advice · Gambling problem? Call <a href="tel:18004262537">1-800-GAMBLER</a>
                {' · '}<a href="/terms">Terms</a>{' · '}<a href="/privacy">Privacy</a>
            </div>
        </div>
    )
}

export default Footer;
