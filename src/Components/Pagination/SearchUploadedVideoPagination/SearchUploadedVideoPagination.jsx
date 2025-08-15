import React, { useState, useEffect } from 'react';
import PageNumberButton from '../PageNumberButton/PageNumberButton';
import './SearchUploadedVideoPagination.scss';
import { VIDEO_SEARCH_PAGINATION_MAX_PAGES_DISPLAY, VIDEO_SEARCH_API_LIMIT } from "../../../constant"


const SearchUploadedVideoPagination = ({totalNumberofPages, skip, setSkip, onPageChange}) => {

    const [currentPagenumber , setCurrentPageNumber]= useState();
    const [startPageNo, setStartPageNo] = useState(0);
    let  extraPagesIndicator = ". . .";

    // Calculate current page from skip
    const currentPage = Math.floor(skip / VIDEO_SEARCH_API_LIMIT) + 1;

    useEffect(()=> 
      {
          if(currentPage === totalNumberofPages)
          {
               setStartPageNo(totalNumberofPages >= VIDEO_SEARCH_PAGINATION_MAX_PAGES_DISPLAY ?  totalNumberofPages - VIDEO_SEARCH_PAGINATION_MAX_PAGES_DISPLAY : 0);
          }

          if(currentPage === 1)
          {
               setStartPageNo(0);
          }

      },[currentPage, totalNumberofPages]);

    return(<div id = "searchUploadedVideoPagination" className="searchUploadedVideoPagination">
        <button id = "leftArrowButton" className ={skip > 0 ? 'arrowButton': 'arrowButtonDisabled'} onClick={() => {
         setSkip(prev => {
          const newSkip = Math.max(0, prev - VIDEO_SEARCH_API_LIMIT);
          const newPage = Math.floor(newSkip / VIDEO_SEARCH_API_LIMIT) + 1;
          setStartPageNo(prevStart => {
            const newStart = Math.max(0, prevStart - 1);
            return newStart <= newPage ? newStart : prevStart;
          });
          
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
        <button id = "rightArrowButton" className ={currentPage < totalNumberofPages ? 'arrowButton': 'arrowButtonDisabled'}  onClick={() => 
          {
            setSkip(prev =>
            {
            const nextSkip = Math.min(prev + VIDEO_SEARCH_API_LIMIT, (totalNumberofPages - 1) * VIDEO_SEARCH_API_LIMIT);
            const nextPage = Math.floor(nextSkip / VIDEO_SEARCH_API_LIMIT) + 1;
            console.log(`Next skip: ${nextSkip}, Next page: ${nextPage}`);
            setStartPageNo(prevStart => {
              const newStart = prevStart + 1;
              return (newStart <= nextPage) && (newStart + VIDEO_SEARCH_PAGINATION_MAX_PAGES_DISPLAY) > nextPage ? prevStart : newStart;
            });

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
