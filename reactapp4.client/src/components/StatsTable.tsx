import React, { useEffect, useMemo, useState, useRef } from "react";
//import TableBody from "./TableBody";
//import TableHead from "./TableHead";
//import tableData1 from "../data.json";
import '../App.css';
import axios from 'axios';
import StatsTableHeaders from "./StatsTableHeaders";
import StatsTableBody from "./StatsTableBody";
import { Column, Stats } from "../interfaces/StatsTable";
import { advancedLineupColumns, advancedPlayerColumns, basePlayerColumns, fourFactorsPlayerColumns, miscPlayerColumns,scoringPlayerColumns, baseLineupColumns, fourFactorsLineupColumns, miscLineupColumns, scoringLineupColumns, opponentLineupColumns } from "../interfaces/Columns";
import { NBATeam } from "../interfaces/Teams";
import { getSortedData, SortOrder } from "../helpers/MLBSortingFunction";

interface StatsTableProps {
    inputText: string;
    statsData: Stats[];
    columns: Column[];
    isFetching: boolean; // 👈 receive this from parent
    originalData: Stats[];
}



const StatsTable: React.FC<StatsTableProps> = React.memo(({ inputText, statsData, columns, isFetching, originalData }) => {
    const [sortColumn, setSortColumn] = useState<string | null>(null);
    const [sortOrder, setSortOrder] = useState<SortOrder>('original');

    const sortedData = useMemo(() => {
      if (!sortColumn || sortOrder === 'original') return [...originalData];
      return getSortedData(statsData, sortColumn, sortOrder, originalData);
    }, [statsData, sortColumn, sortOrder, originalData]);

    const handleSort = (column: string) => {
      if (column !== sortColumn) {
        setSortColumn(column);
        setSortOrder('desc');
      } else {
        setSortOrder(prev =>
          prev === 'desc' ? 'asc' : prev === 'asc' ? 'original' : 'desc'
        );
      }
    };

    const filteredData = useMemo(() => sortedData.filter((element) => {
        //if no input the return the original
        //return the item which contains the user input
        if (element.player_name) {
            return element.player_name.toString().toLowerCase().includes(inputText.toLowerCase());
        }
        return false;
    }), [sortedData, inputText]);

    // --- Row virtualization: only render rows in view (see MLBStatsTable). ---
    // Keeps the DOM small so browsers that scan the whole DOM (Edge) don't lock up.
    const ROW_H = 33;          // measured uniform row height (px)
    const CONTAINER_H = 600;   // .player-box-container max-height
    const OVERSCAN = 10;
    const scrollRef = useRef<HTMLDivElement>(null);
    const [scrollTop, setScrollTop] = useState(0);

    const total = filteredData.length;
    const startIndex = Math.max(0, Math.floor(scrollTop / ROW_H) - OVERSCAN);
    const endIndex = Math.min(total, Math.ceil((scrollTop + CONTAINER_H) / ROW_H) + OVERSCAN);
    const visibleRows = filteredData.slice(startIndex, endIndex);
    const topPad = startIndex * ROW_H;
    const bottomPad = Math.max(0, (total - endIndex) * ROW_H);

    useEffect(() => {
        if (scrollRef.current) scrollRef.current.scrollTop = 0;
        setScrollTop(0);
    }, [inputText, statsData, sortColumn, sortOrder]);

    const isInitialLoad = isFetching && statsData.length === 0;
    const showNoStats = !isFetching && statsData.length > 0 && filteredData.length === 0;
    const noStatsData = !isFetching && statsData.length === 0 && !isInitialLoad;    

    return (
    	<div
    		className="player-box-container"
    		style={{ position: 'relative' }}
    		ref={scrollRef}
    		onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
    	>
    		{isInitialLoad && (
    			<div className="initial-load">
    				<div className="spinner">Loading...</div>
    			</div>
    		)}

		    {showNoStats ? (
		    	<div className="no-stats-available">NO STATS EXIST</div>
		    ) : noStatsData ? (
		    	<div className="no-stats-available">NO STATS EXIST</div>
		    ) : (
    			<>
    				<table
    					className="w-100"
    					style={{
    						opacity: isFetching ? 0.5 : 1,
    						transition: 'opacity 0.3s ease',
    					}}
    				>
    					<StatsTableHeaders columns={columns} onSort={handleSort} />
    					<StatsTableBody columns={columns} tableData={visibleRows} filteredBoxScores={[]} topPad={topPad} bottomPad={bottomPad} startIndex={startIndex} />
    				</table>
            
    				{isFetching && statsData.length > 0 && (
    					<div className="table-loading-overlay">
    						<div className="spinner">Loading...</div>
    					</div>
    				)}
    			</>
    		)}
    	</div>
    );

});

export default StatsTable;