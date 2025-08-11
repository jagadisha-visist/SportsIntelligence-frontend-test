import React, { useState, useEffect } from 'react';
import './PageNumberButton.scss';

const PageNumberButton = ({pageNumber, skip, setSkip, onPageChange}) => {

    const handlePageClick = () => {
        const newSkip = pageNumber - 1;
        console.log(`🔄 PageNumberButton: Page ${pageNumber} clicked, Skip: ${skip} → ${newSkip}`);
        
        // Update skip value
        setSkip(newSkip);
        
        // Notify parent component about page change
        if (onPageChange) {
            onPageChange(pageNumber, newSkip);
        }
        
        // Store pagination state in localStorage
        try {
            const paginationState = {
                currentPage: pageNumber,
                skip: newSkip,
                timestamp: Date.now()
            };
            localStorage.setItem('paginationState', JSON.stringify(paginationState));
            console.log(`💾 Stored pagination state:`, paginationState);
        } catch (error) {
            console.error(`❌ Error storing pagination state:`, error);
        }
    };

    const isSelected = pageNumber === skip + 1;

    return(
        <button 
            id="pageNumberButton" 
            className={`${isSelected ? 'pageNumberButtonSelected' : 'pageNumberButton'}`} 
            onClick={handlePageClick}
            title={`Go to page ${pageNumber}`}
        >
            {pageNumber}
        </button>
    );
};

export default PageNumberButton;
