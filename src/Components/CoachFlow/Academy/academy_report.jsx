import { useEffect, useState, useRef } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import {GET_ALL_PLAYERS,GET_ALL_POSTS,LLM_GATEWAY_SUMMARY_REPORT_API} from "../../../config/endpoints"
import ReactGA from 'react-ga4';
const PlayerSelector = ({
  allPlayers,
  handlePlayerSelect,
  selectedPlayer,
  error,
  loading,
}) => {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const dropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
    };

    if (dropdownOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [dropdownOpen]);

  // Filter players based on search term
  const filteredPlayers = allPlayers.filter(player =>
    player.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="text-center">
      <h1 className="text-xl font-semibold text-lime-600 mb-4">
        Select a Player
      </h1>
      <div className="flex justify-center items-center flex-wrap mb-3 relative">
        <div className="relative w-56" ref={dropdownRef}>
          <button
            onClick={() => setDropdownOpen(!dropdownOpen)}
            className="w-full px-3 py-2 bg-white text-black border border-black cursor-pointer text-left"
          >
            {selectedPlayer ? selectedPlayer.name : "Select Player"}
          </button>

          {dropdownOpen && (
            <div className="absolute top-full left-0 w-full bg-white border border-black z-10 max-h-80 overflow-y-auto">
              <div className="p-2 border-b border-gray-200 sticky top-0 bg-white z-10">
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search players..."
                  className="w-full px-2 py-1 border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {loading ? (
                <div className="py-4 px-3 text-center text-blue-500">Loading players...</div>
              ) : filteredPlayers.length > 0 ? (
                filteredPlayers.map((player) => (
                  <div
                    key={player._id}
                    onClick={() => {
                      handlePlayerSelect(player);
                      setDropdownOpen(false);
                      setSearchTerm('');
                    }}
                    className={`py-2 px-3 cursor-pointer border border-gray-200 text-black ${
                      selectedPlayer?._id === player._id
                        ? "bg-gray-300"
                        : "bg-white"
                    }`}
                  >
                    {player.name}
                  </div>
                ))
              ) : (
                <div className="py-2 px-3 text-gray-500">No matching players</div>
              )}
            </div>
          )}
        </div>
      </div>
      {error && <p className="text-red-600">{error}</p>}
    </div>
  );
};

export default function UsersPostsTable() {
  const navigate = useNavigate();
  const jwtToken = localStorage.getItem("BQS_TOKEN");

  const [allPlayers, setAllPlayers] = useState([]);
  const [totalPlayers, setTotalPlayers] = useState(0);
  const [selectedPlayer, setSelectedPlayer] = useState(null);
  const [playerPosts, setPlayerPosts] = useState([]);
  const [postPage, setPostPage] = useState(1);
  const [totalPosts, setTotalPosts] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedPosts, setSelectedPosts] = useState(new Set());
  const [isDownloading, setIsDownloading] = useState(false);
  const limit = 10;

  // Pageview
  useEffect(() => {
    try {
      ReactGA.send({ hitType: 'pageview', page: '/coach_flow/academy-reports', title: 'Coach Flow - Academy Reports' });
    } catch {}
  }, []);

  // Load all players when component mounts
  useEffect(() => {
    if (jwtToken && jwtToken.length >= 8) {
      loadAllPlayers();
    }
  }, [jwtToken]);

  const loadAllPlayers = async () => {
    try {
      setError(null);
      setLoading(true);
      
      // First get total count to calculate pages
      const initialResponse = await axios.get(
        `${GET_ALL_PLAYERS}?page=1&limit=${limit}`,
        {
          headers: { Authorization: `Bearer ${jwtToken}` },
        }
      );
      
      if (initialResponse.status === 200) {
        const total = initialResponse.data.totalPlayers;
        setTotalPlayers(total);
        
        // Add first page of players
        let allPlayersArray = [...initialResponse.data.players];
        
        // Calculate how many additional pages we need to fetch
        const totalPages = Math.ceil(total / limit);
        
        // Fetch all remaining pages in parallel
        if (totalPages > 1) {
          const pagePromises = [];
          
          for (let page = 2; page <= totalPages; page++) {
            pagePromises.push(
              axios.get(
                `${GET_ALL_PLAYERS}?page=${page}&limit=${limit}`,
                {
                  headers: { Authorization: `Bearer ${jwtToken}` },
                }
              )
            );
          }
          
          const pageResponses = await Promise.all(pagePromises);
          
          // Add all players from additional pages
          pageResponses.forEach(response => {
            if (response.status === 200 && response.data.players) {
              allPlayersArray = [...allPlayersArray, ...response.data.players];
            }
          });
        }
        
        // Sort players by name
        allPlayersArray.sort((a, b) => a.name.localeCompare(b.name));
        
        // Update state with all players
        setAllPlayers(allPlayersArray);
      }
    } catch (error) {
      console.error("Error fetching all players:", error);
      setError("Failed to fetch players. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const fetchPlayerPosts = async (playerId, postPage) => {
    if (!playerId) return;
    try {
      setError(null);
      setLoading(true);
      const response = await axios.get(
        `${GET_ALL_POSTS}?page=${postPage}&limit=5&playerId=${playerId}`,
        {
          headers: { Authorization: `Bearer ${jwtToken}` },
        }
      );
      if (response.status === 200) {
        setPlayerPosts((prevPosts) => [...prevPosts, ...response.data.posts]);
        setTotalPosts(response.data.totalPosts);
      }
    } catch (error) {
      console.error("Error fetching posts:", error);
      setError("Failed to fetch posts. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handlePlayerSelect = (player) => {
    setSelectedPlayer(player);
    setPlayerPosts([]);
    setPostPage(1);
    setSelectedPosts(new Set());
    fetchPlayerPosts(player._id, 1);
    try { ReactGA.event({ category: 'CoachFlow', action: 'academy_player_select', label: player?.name || '' }); } catch {}
  };

  const togglePostSelection = (postId) => {
    setSelectedPosts((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(postId)) {
        newSet.delete(postId);
      } else {
        newSet.add(postId);
      }
      return newSet;
    });
    try { ReactGA.event({ category: 'CoachFlow', action: 'academy_toggle_post', label: String(postId) }); } catch {}
  };

  const handleDownloadSummary = async () => {
    if (!selectedPlayer || selectedPosts.size === 0) {
      setError("Please select at least one video");
      return;
    }

   /* if (selectedPosts.size < 5) {
      setError("Please select at least 5 videos for generating the report");
      return;
    }*/

    const postIds = Array.from(selectedPosts);
      setIsDownloading(true); // Start downloading state

    try {
      const response = await axios.post(
        `${LLM_GATEWAY_SUMMARY_REPORT_API}`,
        { postIds },
        {
          headers: {
            Authorization: `Bearer ${jwtToken}`,
            "Content-Type": "application/json",
          },
          responseType: "blob", // Important for handling PDF response
        }
      );
      
      // Create a filename based on selected player name
      const playerName = selectedPlayer.name.replace(/\s+/g, '_').toLowerCase();
      const filename = `${playerName}_VISIST_Report.pdf`;
      
      // Create blob with the response data
      const blob = new Blob([response.data], { type: "application/pdf" });
      const url = window.URL.createObjectURL(blob);
      
      // Create a temporary link element to download the file
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      
      // Clean up by removing the link and revoking the object URL
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      try { ReactGA.event({ category: 'CoachFlow', action: 'academy_download_summary_success', label: String(postIds.length) }); } catch {}
      
    } catch (err) {
      console.error("Download failed", err);
      setError("Failed to generate summary report. Please try again.");
      try { ReactGA.event({ category: 'CoachFlow', action: 'academy_download_summary_error' }); } catch {}
    } finally {
      setIsDownloading(false); // End downloading state
    }
  };

  return (
    <div className="container mx-auto text-center p-6 text-black">
      <PlayerSelector
        allPlayers={allPlayers}
        handlePlayerSelect={handlePlayerSelect}
        selectedPlayer={selectedPlayer}
        error={error}
        loading={loading}
      />

      {selectedPlayer && (
        <div className="mt-6 max-w-4xl mx-auto">
          <h3 className="text-lg font-medium mb-2">
            Coach: {selectedPlayer.coaches.join(", ") || "No Coach Assigned"}
          </h3>
          <h2 className="text-xl font-bold mb-4">Posts</h2>

          {playerPosts.length === 0 && !loading && <p>No posts available</p>}

          <div className="overflow-x-auto max-h-[400px] overflow-y-auto border rounded-md">
            <table className="min-w-full text-left text-black border border-gray-300">
              <thead className="bg-gray-200">
                <tr>
                  <th className="py-2 px-4 border">Select</th>
                  <th className="py-2 px-4 border">#</th>
                  <th className="py-2 px-4 border">Video Title</th>
                  <th className="py-2 px-4 border">Created At</th>
                  <th className="py-2 px-4 border">State</th>
                </tr>
              </thead>
              <tbody>
                {playerPosts.map((post, index) => (
                  <tr key={index} className="hover:bg-gray-100">
                    <td className="py-2 px-4 border">
                      <input
                        type="checkbox"
                        checked={selectedPosts.has(post.postId)}
                        onChange={() => togglePostSelection(post.postId)}
                        className="w-4 h-4"
                      />
                    </td>
                    <td className="py-2 px-4 border">{index + 1}</td>
                    <td className="py-2 px-4 border break-words">
                      {post.videoTitle}
                    </td>
                    <td className="py-2 px-4 border whitespace-nowrap">
                      {post.createdAt}
                    </td>
                    <td className="py-2 px-4 border">{post.state}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {loading ? (
            <p className="mt-4 text-blue-500">Loading...</p>
          ) : (
            playerPosts.length < totalPosts && (
              <button
                onClick={() => {
                  const nextPage = postPage + 1;
                  setPostPage(nextPage);
                  fetchPlayerPosts(selectedPlayer._id, nextPage);
                }}
                className="mt-4 px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600"
              >
                Load More
              </button>
            )
          )}
        </div>
      )}

      <button
        onClick={handleDownloadSummary}
        disabled={isDownloading}
        className={`mt-4 px-4 py-2 rounded text-white transition-colors duration-200 ${
          isDownloading
            ? "bg-gray-400 cursor-not-allowed"
            : "bg-green-600 hover:bg-green-700"
        }`}
      >
        {isDownloading ? "Downloading..." : "Download Summary"}
      </button>
    </div>
  );
}
