import React, { useState, useEffect } from 'react';
import './PageNumberButton.scss'

const PageNumberButton = ({pageNumber,setSkip}) => {

    return(
        <button id = "pageNumberButton" className ="pageNumberButton" onClick={() => setSkip(pageNumber)}>
            {pageNumber}
        </button>
        );



};

export default PageNumberButton;
