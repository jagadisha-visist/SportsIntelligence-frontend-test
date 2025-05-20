import React, { useState, useEffect } from 'react';
import PageNumberButton from '../PageNumberButton/PageNumberButton';
import './SearchUploadedVideoPagination.scss';
import { VIDEO_SEARCH_PAGINATION_MAX_PAGES_DISPLAY } from "../../../constant"


const SearchUploadedVideoPagination = ({totalNumberofPages, skip ,setSkip}) => {


    const [currentPagenumber , setCurrentPageNumber]= useState();
    const [startPageNo, setStartPageNo] = useState(0);

    return(<div id = "searchUploadedVideoPagination" className="searchUploadedVideoPagination">
        <button id = "leftArrowButton" className ={skip > 1 ? 'arrowButton': 'arrowButtonDisabled'} onClick={() => {
         setSkip(prev => {
          const newSkip = (prev - 1 < 0 ? prev : prev - 1 );
          setStartPageNo(prev => prev - 1 < 0 ? prev : (prev <= newSkip ? prev : prev -1  ));
          return newSkip;
        });
        }}>&#x276E;</button>

       
        {
          Array.from( { length : totalNumberofPages < VIDEO_SEARCH_PAGINATION_MAX_PAGES_DISPLAY ? totalNumberofPages : VIDEO_SEARCH_PAGINATION_MAX_PAGES_DISPLAY}, (_, index) => 
            (       
            <PageNumberButton key = {startPageNo + index +1} pageNumber = {startPageNo +index + 1} skip={skip} setSkip={setSkip}/>
            )) 
        }
        
        <button id = "rightArrowButton" className ={skip + 1 < totalNumberofPages ? 'arrowButton': 'arrowButtonDisabled'}  onClick={() => 
          {
            setSkip(prev =>
            {
            const nextSkip = skip + 1 >= totalNumberofPages ? skip : skip + 1 ;
            console.log(nextSkip);
            setStartPageNo(prev => (prev <= nextSkip)  && (prev + VIDEO_SEARCH_PAGINATION_MAX_PAGES_DISPLAY) > nextSkip ? prev : prev +1 );

            return nextSkip;

          }) }
          }>&#x276F;</button>

        

</div>);



};

export default SearchUploadedVideoPagination;
