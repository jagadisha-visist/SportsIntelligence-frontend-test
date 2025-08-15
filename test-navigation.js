// Test script for video navigation system
// Run this in the browser console to test the navigation functionality

console.log("🧪 Starting Video Navigation Test...");

// Test 1: Check if debug functions are available
console.log("Test 1: Checking debug functions...");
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

if (typeof window.resetNavigation === 'function') {
    console.log("✅ resetNavigation function available");
} else {
    console.log("❌ resetNavigation function not found");
}

// Test 2: Check current navigation state
console.log("\nTest 2: Checking current navigation state...");
if (typeof window.debugNavigation === 'function') {
    window.debugNavigation();
}

// Test 3: Check video data
console.log("\nTest 3: Checking video data...");
if (typeof window.checkCurrentVideoData === 'function') {
    window.checkCurrentVideoData();
}

// Test 4: Test pagination
console.log("\nTest 4: Testing pagination...");
if (typeof window.testCreateFeedbackPagination === 'function') {
    window.testCreateFeedbackPagination();
}

// Test 5: Manual navigation test
console.log("\nTest 5: Manual navigation test...");
console.log("To test navigation manually:");
console.log("1. Use window.testNavigation('next') to go to next video");
console.log("2. Use window.testNavigation('previous') to go to previous video");
console.log("3. Use window.debugNavigation() to check state after each navigation");

// Test 6: Reset test
console.log("\nTest 6: Reset test...");
console.log("To reset navigation state:");
console.log("Use window.resetNavigation()");

console.log("\n🎯 Navigation Test Complete!");
console.log("Check the console output above for any issues.");
console.log("If all tests pass, the navigation system should be working correctly."); 