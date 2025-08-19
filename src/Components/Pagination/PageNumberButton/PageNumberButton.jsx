import React from 'react';
import './PageNumberButton.scss';
const PageNumberButton = ({ pageNumber, isSelected, onClick }) => {
    const handleClick = () => {
        console.log(`📄 PageNumberButton clicked: ${pageNumber}`);
        onClick(pageNumber);
    };

    return (
        <button 
            id="pageNumberButton" 
            className={`${isSelected ? 'pageNumberButtonSelected' : 'pageNumberButton'}`} 
            onClick={handleClick}
            title={`Go to page ${pageNumber}`}
            disabled={isSelected}

        >
            {pageNumber}
        </button>
    );
};

export default PageNumberButton;
