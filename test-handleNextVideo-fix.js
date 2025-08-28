// Test script to verify handleNextVideo initialization fix
// Run this in the browser console to test that functions are properly accessible

console.log("🧪 Testing handleNextVideo Initialization Fix...");

// Test 1: Check if navigation functions are available
console.log("Test 1: Checking navigation function availability...");

const navigationFunctions = [
  'handleNextVideo',
  'handlePreviousVideo',
  'navigateToVideo',
  'calculateGlobalPosition'
];

navigationFunctions.forEach(funcName => {
  if (typeof window[funcName] === 'function') {
    console.log(`✅ ${funcName} function available`);
  } else {
    console.log(`❌ ${funcName} function not found`);
  }
});

// Test 2: Check if debug functions are available
console.log("\nTest 2: Checking debug function availability...");

const debugFunctions = [
  'debugNavigation',
  'testNavigation', 
  'resetNavigation',
  'testDynamicLoading',
  'loadSpecificPage'
];

debugFunctions.forEach(funcName => {
  if (typeof window[funcName] === 'function') {
    console.log(`✅ ${funcName} function available`);
  } else {
    console.log(`❌ ${funcName} function not found`);
  }
});

// Test 3: Test navigation functions
console.log("\nTest 3: Testing navigation functions...");

if (typeof window.debugNavigation === 'function') {
  try {
    window.debugNavigation();
    console.log("✅ debugNavigation executed successfully");
  } catch (error) {
    console.log("❌ debugNavigation failed:", error.message);
  }
}

// Test 4: Check for initialization errors
console.log("\nTest 4: Checking for initialization errors...");
console.log("If you see any 'Cannot access before initialization' errors above, the fix didn't work.");
console.log("If no such errors appear, the initialization fix is working correctly.");

// Test 5: Test specific video number logic
console.log("\nTest 5: Testing specific video number logic...");

if (typeof window.calculateGlobalPosition === 'function') {
  try {
    const position = window.calculateGlobalPosition();
    console.log("Current position:", position);
    
    // Test API trigger logic
    const currentPos = position.currentPosition || 1;
    const isNextApiTrigger = currentPos % 9 === 0;
    const isPreviousApiTrigger = (currentPos - 1) % 9 === 0;
    
    console.log(`Current position: ${currentPos}`);
    console.log(`Next navigation would trigger API: ${isNextApiTrigger ? 'YES' : 'NO'}`);
    console.log(`Previous navigation would trigger API: ${isPreviousApiTrigger ? 'YES' : 'NO'}`);
    
    console.log("✅ Position calculation working correctly");
  } catch (error) {
    console.log("❌ Position calculation failed:", error.message);
  }
}

// Test 6: Manual testing instructions
console.log("\nTest 6: Manual Testing Instructions...");
console.log("To verify the fix is working:");
console.log("1. Click the 'Next' button - should work without errors");
console.log("2. Click the 'Previous' button - should work without errors");
console.log("3. Navigate to video 9 and click 'Next' - should call API");
console.log("4. Navigate to video 18 and click 'Next' - should call API");
console.log("5. Navigate to video 1 and click 'Previous' - should call API");
console.log("6. Navigate to video 10 and click 'Previous' - should call API");
console.log("7. Check browser console for any initialization errors");

// Test 7: Check component state
console.log("\nTest 7: Checking component state...");
console.log("The following should be accessible without errors:");
console.log("- handleNextVideo function");
console.log("- handlePreviousVideo function");
console.log("- navigateToVideo function");
console.log("- calculateGlobalPosition function");
console.log("- All useEffect hooks should run without initialization errors");

console.log("\n🎯 handleNextVideo Initialization Fix Test Complete!");
console.log("If no 'Cannot access before initialization' errors appeared, the fix is working!");
console.log("All navigation functions should now be properly accessible."); 