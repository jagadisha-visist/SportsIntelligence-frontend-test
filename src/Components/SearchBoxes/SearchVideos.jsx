import { useState, useEffect, useRef } from "react";
import './SearchVideos.scss';

const SearchVideos = ({ setSearchText, existingSearchText, placeholderText }) => {
  const [searchTerm, setSearchTerm] = useState(existingSearchText || "");
  const prevExistingSearchText = useRef(existingSearchText);

  // Update local state when prop changes
  useEffect(() => {
    if (prevExistingSearchText.current !== existingSearchText) {
      setSearchTerm(existingSearchText || "");
      prevExistingSearchText.current = existingSearchText;
    }
  }, [existingSearchText]);

  const handleInputChange = (e) => {
    const value = e.target.value;
    setSearchTerm(value);
    if (value.trim() === "") {
      setSearchText("");
    }
  };

  const handleSearch = () => {
    setSearchText(searchTerm.trim());
  };

  return (
    <div className="search-container">
      <input
        type="text"
        placeholder={placeholderText || "Search videos..."}
        value={searchTerm}
        onChange={handleInputChange}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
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
