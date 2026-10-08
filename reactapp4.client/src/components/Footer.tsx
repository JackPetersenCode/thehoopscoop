const Footer = () => {
    return (
        <div className='footer'>
            <div className='copyright'>
                <span style={{ fontSize: 'medium' }}>&copy;</span> {new Date().getFullYear()} The Sports Betting Lab
                {' · '}<a href="/lab" style={{ color: 'inherit' }}>The Lab</a>{' · '}<a href="/pro" style={{ color: 'inherit' }}>Lab Pro</a>
                {' · '}<a href="https://sportsbettinglab.bet" style={{ color: 'inherit' }}>free picks, graded</a>
            </div>
        </div>
    )
}

export default Footer;