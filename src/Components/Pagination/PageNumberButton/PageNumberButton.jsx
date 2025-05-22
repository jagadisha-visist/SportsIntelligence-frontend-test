import React, { useState, useEffect } from 'react';
import './PageNumberButton.scss';

const PageNumberButton = ({pageNumber,skip,setSkip}) => {

    return(
        <button id = "pageNumberButton" 
                className ={` ${pageNumber === skip + 1 ? 'pageNumberButtonSelected' : 'pageNumberButton'} `} onClick={() => setSkip(pageNumber - 1)}>
            {pageNumber}
        </button>
        );



};

export default PageNumberButton;
