import { useState, useEffect } from "react";
import './SearchVideos.scss';

const SearchVideos = ({ setSearchText, existingSearchText, placeholderText }) => {
  const [searchTerm, setSearchTerm] = useState(existingSearchText || "");

  // Log props and state for debugging
  useEffect(() => {
    console.log("SearchVideos: existingSearchText =", existingSearchText);
    console.log("SearchVideos: searchTerm =", searchTerm);
    setSearchTerm(existingSearchText || "");
  }, [existingSearchText]);

  const handleInputChange = (e) => {
    const value = e.target.value;
    console.log("SearchVideos: Input changed, value =", value);
    setSearchTerm(value);
    if (value.trim() === "") {
      console.log("SearchVideos: Clearing search text");
      setSearchText("");
    }
  };

  const handleSearch = () => {
    console.log("SearchVideos: Search triggered, searchTerm =", searchTerm);
    setSearchText(searchTerm.trim());
  };

  console.log("SearchVideos: Rendering, searchTerm =", searchTerm);

  return (
    <div className="search-container">
      <input
        type="text"
        placeholder={placeholderText || "Search videos..."}
        value={searchTerm}
        onChange={handleInputChange}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            console.log("SearchVideos: Enter pressed, searchTerm =", searchTerm);
            handleSearch();
          }
        }}
        className="searchBox"
      />
      <button onClick={handleSearch} className="searchButton">
        Search
        {/* 🔍 */}
      </button>
    </div>
  );
};

export default SearchVideos;
