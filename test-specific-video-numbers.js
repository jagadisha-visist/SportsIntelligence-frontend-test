// Test script for specific video number API calls
// Run this in the browser console to test the new logic

console.log("🧪 Testing Specific Video Number API Calls...");

// Test 1: Check if functions are available
console.log("Test 1: Checking functions...");
if (typeof window.debugNavigation === 'function') {
    console.log("✅ debugNavigation function available");
} else {
    console.log("❌ debugNavigation function not found");
}

if (typeof window.testNavigation === 'function') {
    console.log("✅ testNavigation function available");
} else {
    console.log("❌ testNavigation function not found");
}

// Test 2: Check current position
console.log("\nTest 2: Checking current position...");
if (typeof window.debugNavigation === 'function') {
    window.debugNavigation();
}

// Test 3: Test API call triggers
console.log("\nTest 3: API Call Triggers...");
console.log("API calls should happen at these specific video numbers:");
console.log("- Next navigation: videos 9, 18, 27, 36, 45, 54, 63, 72, 81, 90, etc.");
console.log("- Previous navigation: videos 1, 10, 19, 28, 37, 46, 55, 64, 73, 82, 91, etc.");
console.log("- No API calls: videos 2-8, 11-17, 20-26, 29-35, 38-44, etc.");

// Test 4: Manual testing instructions
console.log("\nTest 4: Manual Testing Instructions...");
console.log("To test the new logic:");
console.log("1. Navigate to video 9 and click 'Next' - should call API");
console.log("2. Navigate to video 18 and click 'Next' - should call API");
console.log("3. Navigate to video 27 and click 'Next' - should call API");
console.log("4. Navigate to video 1 and click 'Previous' - should call API");
console.log("5. Navigate to video 10 and click 'Previous' - should call API");
console.log("6. Navigate to video 19 and click 'Previous' - should call API");
console.log("7. Navigate to videos 2-8 and click 'Next' - should NOT call API");
console.log("8. Navigate to videos 11-17 and click 'Next' - should NOT call API");

// Test 5: Check current position and predict API calls
console.log("\nTest 5: Current Position Analysis...");
if (typeof window.debugNavigation === 'function') {
    // Get current position from the debug function
    const currentPosition = window.calculateGlobalPosition ? window.calculateGlobalPosition().currentPosition : null;
    
    if (currentPosition) {
        console.log(`Current position: ${currentPosition}`);
        
        // Check if next navigation would trigger API call
        const isNextApiTrigger = currentPosition % 9 === 0;
        console.log(`Next navigation would trigger API: ${isNextApiTrigger ? 'YES' : 'NO'}`);
        
        // Check if previous navigation would trigger API call
        const isPreviousApiTrigger = (currentPosition - 1) % 9 === 0;
        console.log(`Previous navigation would trigger API: ${isPreviousApiTrigger ? 'YES' : 'NO'}`);
        
        // Show next API trigger positions
        const nextApiPositions = [];
        for (let i = 1; i <= 5; i++) {
            nextApiPositions.push(currentPosition + (9 - (currentPosition % 9)) + (i - 1) * 9);
        }
        console.log(`Next API trigger positions: ${nextApiPositions.join(', ')}`);
        
        // Show previous API trigger positions
        const prevApiPositions = [];
        for (let i = 1; i <= 5; i++) {
            const prevPos = currentPosition - (currentPosition % 9) - (i - 1) * 9;
            if (prevPos > 0) {
                prevApiPositions.unshift(prevPos);
            }
        }
        console.log(`Previous API trigger positions: ${prevApiPositions.join(', ')}`);
    }
}

// Test 6: Network monitoring
console.log("\nTest 6: Network Monitoring...");
console.log("To monitor API calls:");
console.log("1. Open browser DevTools (F12)");
console.log("2. Go to Network tab");
console.log("3. Navigate between videos");
console.log("4. Look for API calls to POST_LIST_POST endpoint");
console.log("5. API calls should only happen at specific video numbers");

// Test 7: Function testing
console.log("\nTest 7: Function Testing...");
console.log("Use these functions to test:");
console.log("- window.testNavigation('next') - test next navigation");
console.log("- window.testNavigation('previous') - test previous navigation");
console.log("- window.debugNavigation() - check current state");

console.log("\n🎯 Specific Video Number Test Complete!");
console.log("The system should now call API only at specific video numbers:");
console.log("✅ Next API calls: videos 9, 18, 27, 36, 45, 54, 63, 72, 81, 90, etc.");
console.log("✅ Previous API calls: videos 1, 10, 19, 28, 37, 46, 55, 64, 73, 82, 91, etc.");
console.log("✅ No API calls: all other video numbers"); 