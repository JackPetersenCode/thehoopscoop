import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Column, Stats } from '../interfaces/StatsTable';
import MLBStatsTableHeaders from './MLBStatsTableHeaders';
import MLBStatsTableBody from './MLBStatsTableBody';
import { getSortedData, SortOrder } from '../helpers/MLBSortingFunction';


interface MLBStatsTableProps {
    inputText: string;
    statsData: Stats[];
    columns: Column[];
    isFetching: boolean; // 👈 receive this from parent
    originalData: Stats[];
}

const MLBStatsTable: React.FC<MLBStatsTableProps> = React.memo(({ inputText, statsData, columns, isFetching, originalData }) => {
    const [sortColumn, setSortColumn] = useState<string | null>(null);
    const [sortOrder, setSortOrder] = useState<SortOrder>('original');
    //const [originalData, setOriginalData] = useState<Stats[]>([]);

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
        if (element.fullName) {
            return element.fullName.toString().toLowerCase().includes(inputText.toLowerCase());
        }
        return false;
    }), [sortedData, inputText]);

    // --- Row virtualization: only render the rows currently in view. ---
    // Keeps the DOM small (a few dozen rows instead of hundreds), which
    // avoids locking up on browsers that scan the whole DOM (e.g. Edge).
    const ROW_H = 33;          // measured uniform row height (px)
    const CONTAINER_H = 600;   // .player-box-container max-height (37.5rem)
    const OVERSCAN = 10;       // extra rows above/below the viewport
    const scrollRef = useRef<HTMLDivElement>(null);
    const [scrollTop, setScrollTop] = useState(0);

    const total = filteredData.length;
    const startIndex = Math.max(0, Math.floor(scrollTop / ROW_H) - OVERSCAN);
    const endIndex = Math.min(total, Math.ceil((scrollTop + CONTAINER_H) / ROW_H) + OVERSCAN);
    const visibleRows = filteredData.slice(startIndex, endIndex);
    const topPad = startIndex * ROW_H;
    const bottomPad = Math.max(0, (total - endIndex) * ROW_H);

    // Reset scroll to the top whenever the underlying result set changes
    // (new search, sort, or freshly fetched data) so the window stays valid.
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
    					<MLBStatsTableHeaders columns={columns} onSort={handleSort} />
    					<MLBStatsTableBody columns={columns} tableData={visibleRows} filteredBoxScores={[]} topPad={topPad} bottomPad={bottomPad} startIndex={startIndex} />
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

export default MLBStatsTable;
