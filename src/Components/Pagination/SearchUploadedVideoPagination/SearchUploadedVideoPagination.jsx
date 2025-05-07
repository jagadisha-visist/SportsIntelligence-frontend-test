import React, { useState, useEffect } from 'react';
import PageNumberButton from '../PageNumberButton/PageNumberButton';
import './SearchUploadedVideoPagination.scss';

const SearchUploadedVideoPagination = ({totalNumberofPages, skip ,setSkip}) => {


    const [currentPagenumber , setCurrentPageNumber]= useState();

    return(<div id = "searchUploadedVideoPagination" className="searchUploadedVideoPagination">


        <button id = "leftArrowButton" className ="arrowButton"  onClick={() => setSkip(prev => (skip - 1 < 0 ? 0 : prev - 1 ))}>&#x276E;</button>
         
        { 
        Array.from( { length : totalNumberofPages}, (_, index) => 
           (       
           <PageNumberButton key = {index +1} pageNumber = {index + 1} skip={skip} setSkip={setSkip}/>
        
          )) 
        }
        
        <button id = "rightArrowButton" className ="arrowButton" onClick={() => setSkip(prev =>(skip + 1 >= totalNumberofPages ? skip : prev + 1 ))}>&#x276F;</button>

        

</div>);



};

export default SearchUploadedVideoPagination;
