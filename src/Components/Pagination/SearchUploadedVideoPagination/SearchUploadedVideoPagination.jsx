import React, { useState, useEffect } from 'react';
import PageNumberButton from '../PageNumberButton/PageNumberButton';
import './SearchUploadedVideoPagination.scss';

const SearchUploadedVideoPagination = ({totalNumberofPages, setSkip}) => {


    const [currentPagenumber , setCurrentPageNumber]= useState();

    return(<div id = "searchUploadedVideoPagination" className="searchUploadedVideoPagination">


        <button id = "leftArrowButton" className ="arrowButton"  onClick={() => setSkip(prev => prev - 1)}>&#x276E;</button>
         
        { 
        Array.from( { length : totalNumberofPages}, (_, index) => 
           (       
           <PageNumberButton key = {index +1} pageNumber = {index + 1} setSkip={setSkip}/>
        
          )) 
        }
        
        <button id = "rightArrowButton" className ="arrowButton" onClick={() => setSkip(prev => prev + 1)}>&#x276F;</button>

        

</div>);



};

export default SearchUploadedVideoPagination;
