import React, { useState, useEffect } from 'react';
import PageNumberButton from '../PageNumberButton/PageNumberButton';
import './SearchUploadedVideoPagination.scss';
import { VIDEO_SEARCH_PAGINATION_MAX_PAGES_DISPLAY, VIDEO_SEARCH_API_LIMIT } from "../../../constant"


const SearchUploadedVideoPagination = ({ totalNumberofPages, currentPage, onPageChange }) => {
    const [startPageNo, setStartPageNo] = useState(0);


    // Calculate skip value for internal use
    const skip = (currentPage - 1) * VIDEO_SEARCH_API_LIMIT;

    // Update start page number based on current page
    useEffect(() => {
        if (currentPage === totalNumberofPages) {
            setStartPageNo(
                totalNumberofPages >= VIDEO_SEARCH_PAGINATION_MAX_PAGES_DISPLAY 
                    ? totalNumberofPages - VIDEO_SEARCH_PAGINATION_MAX_PAGES_DISPLAY 
                    : 0
            );
        } else if (currentPage === 1) {
            setStartPageNo(0);
        }
    }, [currentPage, totalNumberofPages]);

    // Handle previous page
    const handlePreviousPage = () => {
        if (currentPage > 1) {
            const newPage = currentPage - 1;
            const newSkip = (newPage - 1) * VIDEO_SEARCH_API_LIMIT;
            
            console.log(`⬅️ Previous page: ${currentPage} → ${newPage}`);
            onPageChange(newPage);

        }
    };

    // Handle next page
    const handleNextPage = () => {
        if (currentPage < totalNumberofPages) {
            const newPage = currentPage + 1;
            const newSkip = (newPage - 1) * VIDEO_SEARCH_API_LIMIT;
            
            console.log(`➡️ Next page: ${currentPage} → ${newPage}`);
            onPageChange(newPage);
        }
    };

    // Handle specific page click
    const handlePageClick = (pageNumber) => {
        if (pageNumber !== currentPage) {
            console.log(`📄 Page clicked: ${currentPage} → ${pageNumber}`);
            onPageChange(pageNumber);
        }
    };

    return (
        <div id="searchUploadedVideoPagination" className="searchUploadedVideoPagination">
            {/* Previous Button */}
            <button 
                id="leftArrowButton" 
                className={currentPage > 1 ? 'arrowButton' : 'arrowButtonDisabled'} 
                onClick={handlePreviousPage}
                disabled={currentPage <= 1}
                title="Previous page"
            >
                &#x276E;
            </button>

            {/* First Page */}
            {startPageNo + 1 > 1 && (
                <PageNumberButton 
                    key={1} 
                    pageNumber={1} 
                    isSelected={currentPage === 1}
                    onClick={() => handlePageClick(1)}
                />
            )}

            {/* Ellipsis before */}
            {startPageNo + 1 > 1 && (
                <p id="extraPagesIndicator" className="extraPagesIndicator">. . .</p>
            )}

            {/* Page Numbers */}
            {Array.from(
                { 
                    length: totalNumberofPages < VIDEO_SEARCH_PAGINATION_MAX_PAGES_DISPLAY 
                        ? totalNumberofPages 
                        : VIDEO_SEARCH_PAGINATION_MAX_PAGES_DISPLAY 
                }, 
                (_, index) => {
                    const pageNumber = startPageNo + index + 1;
                    return (
                        <PageNumberButton 
                            key={pageNumber} 
                            pageNumber={pageNumber} 
                            isSelected={currentPage === pageNumber}
                            onClick={() => handlePageClick(pageNumber)}
                        />
                    );
                }
            )}

            {/* Ellipsis after */}
            {startPageNo < totalNumberofPages - VIDEO_SEARCH_PAGINATION_MAX_PAGES_DISPLAY && (
                <p id="extraPagesIndicator" className="extraPagesIndicator">. . .</p>
            )}

            {/* Last Page */}
            {startPageNo < totalNumberofPages - VIDEO_SEARCH_PAGINATION_MAX_PAGES_DISPLAY && (
                <PageNumberButton 
                    key={totalNumberofPages} 
                    pageNumber={totalNumberofPages} 
                    isSelected={currentPage === totalNumberofPages}
                    onClick={() => handlePageClick(totalNumberofPages)}
                />
            )}

            {/* Next Button */}
            <button 
                id="rightArrowButton" 
                className={currentPage < totalNumberofPages ? 'arrowButton' : 'arrowButtonDisabled'} 
                onClick={handleNextPage}
                disabled={currentPage >= totalNumberofPages}
                title="Next page"
            >
                &#x276F;
            </button>
        </div>
    );

};

export default SearchUploadedVideoPagination;
