import React, { useState, useEffect } from 'react';
import './PageNumberButton.scss'

const PageNumberButton = ({pageNumber}) => {

    return(
        <button id = "pageNumberButton" className ="pageNumberButton">
            {pageNumber}
        </button>
        );



};

export default PageNumberButton;
