import GameOptionDropDown from "./GameOptionDropDown"
import SportOptionDropDown from "./SportOptionDropDown"


interface HeaderProps {
    selectedSport: string;
    setSelectedSport: React.Dispatch<React.SetStateAction<string>>;
    gameOption: string;
    setGameOption: React.Dispatch<React.SetStateAction<string>>;
}

const Header: React.FC<HeaderProps> = ({ selectedSport, setSelectedSport, gameOption, setGameOption }) => {
    return (
            <div className='logo-flex'>
                <div className="classic-brand">
                    <a href="/lab" className="classic-brand-name">THE SPORTS BETTING LAB</a>
                    <span className="classic-brand-sub">classic {selectedSport} tools</span>
                </div>
                <div className="sport-game-flex">
                    <SportOptionDropDown selectedSport={selectedSport} setSelectedSport={setSelectedSport} />
                    <GameOptionDropDown gameOption={gameOption} setGameOption={setGameOption} isMLB={selectedSport === 'MLB' ? true : false} />
                </div>
            </div>
    )
}

export default Header;