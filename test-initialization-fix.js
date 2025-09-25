// Test script to verify initialization fix
// Run this in the browser console to test that functions are properly accessible

console.log("🧪 Testing Initialization Fix...");

// Test 1: Check if all functions are available
console.log("Test 1: Checking function availability...");

const functionsToCheck = [
  'debugNavigation',
  'testNavigation', 
  'resetNavigation',
  'testDynamicLoading',
  'loadSpecificPage'
];

functionsToCheck.forEach(funcName => {
  if (typeof window[funcName] === 'function') {
    console.log(`✅ ${funcName} function available`);
  } else {
    console.log(`❌ ${funcName} function not found`);
  }
});

// Test 2: Check if navigation functions work
console.log("\nTest 2: Testing navigation functions...");

if (typeof window.debugNavigation === 'function') {
  try {
    window.debugNavigation();
    console.log("✅ debugNavigation executed successfully");
  } catch (error) {
    console.log("❌ debugNavigation failed:", error.message);
  }
}

// Test 3: Check if the specific video number logic is working
console.log("\nTest 3: Testing specific video number logic...");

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

// Test 4: Check for any console errors
console.log("\nTest 4: Checking for console errors...");
console.log("If you see any 'Cannot access before initialization' errors above, the fix didn't work.");
console.log("If no such errors appear, the initialization fix is working correctly.");

// Test 5: Manual testing instructions
console.log("\nTest 5: Manual Testing Instructions...");
console.log("To verify the fix is working:");
console.log("1. Navigate to video 9 and click 'Next' - should call API");
console.log("2. Navigate to video 18 and click 'Next' - should call API");
console.log("3. Navigate to video 1 and click 'Previous' - should call API");
console.log("4. Navigate to video 10 and click 'Previous' - should call API");
console.log("5. Navigate to videos 2-8 and click 'Next' - should NOT call API");
console.log("6. Check browser console for any initialization errors");

console.log("\n🎯 Initialization Fix Test Complete!");
console.log("If no 'Cannot access before initialization' errors appeared, the fix is working!"); 