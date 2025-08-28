// Test script to verify position calculation logic
const VIDEO_SEARCH_API_LIMIT = 9;

function testPositionCalculation() {
  console.log("🧪 Testing Position Calculation Logic");
  console.log(`📄 Videos per page: ${VIDEO_SEARCH_API_LIMIT}`);
  console.log("");
  
  // Test cases for different pages and indices
  const testCases = [
    { page: 1, index: 0, expectedPosition: 1, description: "Page 1, first video" },
    { page: 1, index: 4, expectedPosition: 5, description: "Page 1, 5th video" },
    { page: 1, index: 8, expectedPosition: 9, description: "Page 1, last video" },
    { page: 2, index: 0, expectedPosition: 10, description: "Page 2, first video" },
    { page: 2, index: 4, expectedPosition: 14, description: "Page 2, 5th video" },
    { page: 2, index: 8, expectedPosition: 18, description: "Page 2, last video" },
    { page: 3, index: 0, expectedPosition: 19, description: "Page 3, first video" },
    { page: 3, index: 4, expectedPosition: 23, description: "Page 3, 5th video" },
    { page: 3, index: 8, expectedPosition: 27, description: "Page 3, last video" }
  ];
  
  let allPassed = true;
  
  testCases.forEach(({ page, index, expectedPosition, description }) => {
    // Calculate position using the formula: (page - 1) * VIDEO_SEARCH_API_LIMIT + index + 1
    const calculatedPosition = (page - 1) * VIDEO_SEARCH_API_LIMIT + index + 1;
    const passed = calculatedPosition === expectedPosition;
    
    console.log(`${passed ? '✅' : '❌'} ${description}:`);
    console.log(`   Page ${page}, Index ${index} → Expected: ${expectedPosition}, Calculated: ${calculatedPosition}`);
    console.log(`   Formula: (${page} - 1) * ${VIDEO_SEARCH_API_LIMIT} + ${index} + 1 = ${calculatedPosition}`);
    console.log("");
    
    if (!passed) {
      allPassed = false;
    }
  });
  
  // Test reverse calculation (from position to page and index)
  console.log("🔄 Testing Reverse Calculation (Position → Page & Index):");
  const reverseTestCases = [
    { position: 1, expectedPage: 1, expectedIndex: 0 },
    { position: 9, expectedPage: 1, expectedIndex: 8 },
    { position: 10, expectedPage: 2, expectedIndex: 0 },
    { position: 18, expectedPage: 2, expectedIndex: 8 },
    { position: 19, expectedPage: 3, expectedIndex: 0 },
    { position: 27, expectedPage: 3, expectedIndex: 8 }
  ];
  
  reverseTestCases.forEach(({ position, expectedPage, expectedIndex }) => {
    const calculatedPage = Math.ceil(position / VIDEO_SEARCH_API_LIMIT);
    const calculatedIndex = (position - 1) % VIDEO_SEARCH_API_LIMIT;
    const passed = calculatedPage === expectedPage && calculatedIndex === expectedIndex;
    
    console.log(`${passed ? '✅' : '❌'} Position ${position}:`);
    console.log(`   Expected: Page ${expectedPage}, Index ${expectedIndex}`);
    console.log(`   Calculated: Page ${calculatedPage}, Index ${calculatedIndex}`);
    console.log("");
    
    if (!passed) {
      allPassed = false;
    }
  });
  
  console.log(`🎯 Overall Result: ${allPassed ? '✅ ALL TESTS PASSED' : '❌ SOME TESTS FAILED'}`);
  
  return allPassed;
}

// Run the test
testPositionCalculation(); 