import { useState } from "react";
import './SearchVideoWithTagName.scss'

const SearchVideoWithTagName = ({ setSearchText }) => {
    const [searchTerm, setSearchTerm] = useState("");
    const searchBoxPlaceholder = "Search with tag name...";

    const handleSearch = () => {
 
        setSearchText(searchTerm.trim());
    };

    return (
        <div className='search-container'>
            <input
                type="text"
                placeholder={searchBoxPlaceholder}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      handleSearch();
                    }
                  }}
                className= 'searchBox'
                
            />
            <button onClick={handleSearch} className="searchButton">
                Search
            </button>
        </div>
    );
};

export default SearchVideoWithTagName;
