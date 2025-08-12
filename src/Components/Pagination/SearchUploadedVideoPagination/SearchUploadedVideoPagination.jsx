import React, { useState, useEffect } from 'react';
import PageNumberButton from '../PageNumberButton/PageNumberButton';
import './SearchUploadedVideoPagination.scss';
import { VIDEO_SEARCH_PAGINATION_MAX_PAGES_DISPLAY } from "../../../constant"


const SearchUploadedVideoPagination = ({totalNumberofPages, skip, setSkip, onPageChange}) => {

    const [currentPagenumber , setCurrentPageNumber]= useState();
    const [startPageNo, setStartPageNo] = useState(0);
    let  extraPagesIndicator = ". . .";

    useEffect(()=> 
      {
          if(skip + 1 === totalNumberofPages)
          {
               setStartPageNo(totalNumberofPages >= VIDEO_SEARCH_PAGINATION_MAX_PAGES_DISPLAY ?  totalNumberofPages - VIDEO_SEARCH_PAGINATION_MAX_PAGES_DISPLAY : 0);
          }

          if(skip + 1 === 1)
          {
               setStartPageNo(0);
          }

      },[skip]);

    return(<div id = "searchUploadedVideoPagination" className="searchUploadedVideoPagination">
        <button id = "leftArrowButton" className ={skip > 0 ? 'arrowButton': 'arrowButtonDisabled'} onClick={() => {
         setSkip(prev => {
          const newSkip = (prev - 1 < 0 ? prev : prev - 1 );
          const newPage = newSkip + 1;
          setStartPageNo(prev => prev - 1 < 0 ? prev : (prev <= newSkip ? prev : prev -1  ));
          
          // Notify parent component about page change
          if (onPageChange) {
            onPageChange(newPage, newSkip);
          }
          
          // Store pagination state in localStorage
          try {
            const paginationState = {
              currentPage: newPage,
              skip: newSkip,
              timestamp: Date.now()
            };
            localStorage.setItem('paginationState', JSON.stringify(paginationState));
            console.log(`💾 Stored pagination state (left arrow):`, paginationState);
          } catch (error) {
            console.error(`❌ Error storing pagination state:`, error);
          }
          
          return newSkip;
        });
        }}>&#x276E;</button>
        


        {  (startPageNo + 1 > 1) && 
          <PageNumberButton key = {1} pageNumber = {1} skip={skip} setSkip={setSkip} onPageChange={onPageChange}/>
        }

        { (startPageNo + 1> 1) && 
          <p id = "extraPagesIndicator" className="extraPagesIndicator">{extraPagesIndicator}</p>
        }
       
        {
          Array.from( { length : totalNumberofPages < VIDEO_SEARCH_PAGINATION_MAX_PAGES_DISPLAY ? totalNumberofPages : VIDEO_SEARCH_PAGINATION_MAX_PAGES_DISPLAY}, (_, index) => 
            (       
            <PageNumberButton key = {startPageNo + index +1} pageNumber = {startPageNo +index + 1} skip={skip} setSkip={setSkip} onPageChange={onPageChange}/>
            )) 
        }


        { (startPageNo < totalNumberofPages - VIDEO_SEARCH_PAGINATION_MAX_PAGES_DISPLAY) && 
          <p id = "extraPagesIndicator" className="extraPagesIndicator">{extraPagesIndicator}</p>
        }

        { (startPageNo < totalNumberofPages - VIDEO_SEARCH_PAGINATION_MAX_PAGES_DISPLAY) && 
        <PageNumberButton key = {totalNumberofPages} pageNumber = {totalNumberofPages} skip={skip} setSkip={setSkip} onPageChange={onPageChange}/>
        }
        <button id = "rightArrowButton" className ={skip + 1 < totalNumberofPages ? 'arrowButton': 'arrowButtonDisabled'}  onClick={() => 
          {
            setSkip(prev =>
            {
            const nextSkip = skip + 1 >= totalNumberofPages ? skip : skip + 1 ;
            const nextPage = nextSkip + 1;
            console.log(nextSkip);
            setStartPageNo(prev => (prev <= nextSkip)  && (prev + VIDEO_SEARCH_PAGINATION_MAX_PAGES_DISPLAY) > nextSkip ? prev : prev +1 );

            // Notify parent component about page change
            if (onPageChange) {
              onPageChange(nextPage, nextSkip);
            }
            
            // Store pagination state in localStorage
            try {
              const paginationState = {
                currentPage: nextPage,
                skip: nextSkip,
                timestamp: Date.now()
              };
              localStorage.setItem('paginationState', JSON.stringify(paginationState));
              console.log(`💾 Stored pagination state (right arrow):`, paginationState);
            } catch (error) {
              console.error(`❌ Error storing pagination state:`, error);
            }

            return nextSkip;

          }) }
          }>&#x276F;</button>

        

</div>);



};

export default SearchUploadedVideoPagination;
