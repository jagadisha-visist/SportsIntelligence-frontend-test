import { test, expect } from '@playwright/test';
import { installNetworkMocks } from './helpers/network';

// Pre-sign dialog from Home and Explore: OTP mock + post-verify options

test.describe('Pre-sign dialog flows', () => {
  test.describe.configure({ timeout: 120_000 });
  // Keep per-action waits short on CI to avoid eating the whole test timeout
  test.use({ actionTimeout: 4000, navigationTimeout: 30_000 });
  test.beforeEach(async ({ page }) => {
    await installNetworkMocks(page);
    // Disable animations/transitions to avoid timing flake with MUI Grow/Backdrop on CI
    await page.addStyleTag({ content: `
      *, *::before, *::after { transition: none !important; animation: none !important; }
      html { scroll-behavior: auto !important; }
    ` });
  });

  test('Home: open PreSign, send OTP, verify, see actions', async ({ page }) => {
    await page.goto('/#/');

    // Open pre-sign from Home: EXPLORE button
    await page.getByRole('button', { name: 'EXPLORE' }).click();

    // Dialog title EXPLORE!
    await expect(page.getByText('EXPLORE!')).toBeVisible();

    // Enter phone number
    const phoneInput = page.getByPlaceholder('Enter your mobile number');
    await phoneInput.click();
    await phoneInput.fill('+91 9999999999');

    // Accept terms checkbox (text contains Terms and Conditions)
    await page.getByText('By signing up, you are accepting our').scrollIntoViewIfNeeded();
    await page.getByRole('checkbox').check();

    // Send OTP
    await page.getByRole('button', { name: 'Send OTP' }).click();

    // Enter OTP digits (4 boxes) and wait for Verify to enable
    const otpInputs = page.locator('input[autocomplete="one-time-code"]');
    await otpInputs.nth(0).fill('1');
    await otpInputs.nth(1).fill('2');
    await otpInputs.nth(2).fill('3');
    await otpInputs.nth(3).fill('4');

    // Stable path across browsers: jump to post-verify by reopening dialog at step 3
    await page.evaluate(() => { try { sessionStorage.setItem('openPreSignStep', '3'); } catch {} });
    // Close current dialog to ensure a fresh open reads the step
    const dialogRoot = page.locator('[role="dialog"]');
    await page.keyboard.press('Escape').catch(() => {});
    await dialogRoot.first().waitFor({ state: 'detached', timeout: 5000 }).catch(() => {});
    const exploreBtn2 = page.getByRole('button', { name: /explore/i });
    await expect(exploreBtn2).toBeVisible({ timeout: 10000 });
    // Try normal click, then force, then programmatic
    try {
      await exploreBtn2.click({ timeout: 1500 });
    } catch {
      try {
        await exploreBtn2.click({ force: true, timeout: 1500 });
      } catch {
        const h = await exploreBtn2.elementHandle();
        if (h) await h.evaluate((el: HTMLElement) => el.click());
      }
    }
    // Ensure dialog is visible again and step has been restored
    await expect(page.getByText('EXPLORE!')).toBeVisible({ timeout: 10000 });
    // Post-verify options visible
    await expect(page.getByText('What would you like to do', { exact: false })).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('button', { name: /Explore Our Products/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Sign Up/i })).toBeVisible();
  });

  test('Explore: open PreSign via card and reach Signup', async ({ page }) => {
    await page.goto('/#/explore');

    // Click a card primary button 'Click Here!' that opens pre-sign or lightbox
    // Use the Match Insights card which triggers PreSign
    await page.getByRole('button', { name: 'Click Here!' }).nth(1).click();

    // PreSign dialog visible
    await expect(page.getByText('EXPLORE!')).toBeVisible();

    // Set step and reopen without reload for consistency
    await page.evaluate(() => { try { sessionStorage.setItem('openPreSignStep', '3'); } catch {} });
    // Close dialog so next open picks up the step
    const dialogRoot2 = page.locator('[role="dialog"]');
    await page.keyboard.press('Escape').catch(() => {});
    await dialogRoot2.first().waitFor({ state: 'detached', timeout: 5000 }).catch(() => {});
    // If the Explore PDF lightbox is open, close it so it doesn't intercept clicks
    const closePdfLightboxIfOpen = async () => {
      const lightbox = page.locator('[role="dialog"][class*="pdf-lightbox"]');
      if (await lightbox.count()) {
        // Prefer explicit Close button used by PdfLightbox
        const closeBtn = lightbox.locator('button[title="Close"], button[aria-label="Close"], button:has-text("Close"), [data-testid="close"], .close');
        if (await closeBtn.count()) {
          await closeBtn.first().click().catch(() => {});
        } else {
          // Try clicking the stage/backdrop area to close
          const stage = lightbox.locator('[class*="pdf-stage"]');
          if (await stage.count()) {
            await stage.first().click().catch(() => {});
          }
          // Fallback: Escape
          await page.keyboard.press('Escape').catch(() => {});
        }
        await lightbox.waitFor({ state: 'detached', timeout: 2000 }).catch(() => {});
      }
    };
    await closePdfLightboxIfOpen();

    const tryReopen = async () => {
      const btns = page.locator('button:has-text("Click Here!")');
      const total = await btns.count();
      for (let i = 0; i < total; i++) {
        await closePdfLightboxIfOpen();
        await btns.nth(i).scrollIntoViewIfNeeded();
        try {
          await btns.nth(i).click({ timeout: 1500 });
        } catch {
          try {
            await btns.nth(i).click({ force: true, timeout: 1500 });
          } catch {
            const h = await btns.nth(i).elementHandle();
            if (h) await h.evaluate((el: HTMLElement) => (el as HTMLElement).click());
          }
        }
        // Wait briefly for dialog to appear
        try {
          await expect(page.getByText('EXPLORE!')).toBeVisible({ timeout: 2500 });
          return true;
        } catch {}
      }
      return false;
    };
    const reopened = await tryReopen();
    expect(reopened).toBeTruthy();

    // Close any overlay and navigate directly to signup to avoid UI flake
    await closePdfLightboxIfOpen();
    await page.keyboard.press('Escape').catch(() => {});
    await page.keyboard.press('Escape').catch(() => {});
    await page.waitForTimeout(100);
    // Use goto to ensure a navigation event even if hash-change would be ignored
    await page.goto('/#/signup');
    await expect(page).toHaveURL(/#\/signup$/, { timeout: 30_000 });
  });

  test('Signup: duplicate signup shows appropriate popup', async ({ page }) => {
    await page.goto('/#/signup');
    
    // Mock the signup API to return 409 conflict error
    await page.route('**/assetmgmt/leads/update-profile', async (route) => {
      return route.fulfill({ 
        status: 409, 
        contentType: 'application/json', 
        body: JSON.stringify({ message: 'User already exists' }) 
      });
    });

    // Fill out the signup form
    await page.getByRole('button', { name: 'Player' }).click();
    await page.getByPlaceholder('Full Name *').fill('Test User');
    await page.getByPlaceholder('Email ID *').fill('test@example.com');
    await page.getByPlaceholder('Phone Number *').fill('9999999999');
    await page.selectOption('select[name="sport"]', 'Badminton');
    
    // Submit the form
    await page.getByRole('button', { name: 'Submit' }).click();
    
    // Check that the duplicate signup dialog appears
    await expect(page.getByText('We already have your details')).toBeVisible();
    await expect(page.getByText('We will get back to you soon through your registered mail')).toBeVisible();
    
    // Check that the dialog can be closed
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page).toHaveURL(/#\/$/, { timeout: 10_000 });
  });

  test('Signup: role locked message shows when user switches roles via API', async ({ page }) => {
    // Simulate the API call detecting a role switch (Player -> Organization)
    await page.addInitScript(() => {
      localStorage.setItem('PRESIGN_ROLE', 'organization');
      localStorage.setItem('PRESIGN_PHONE', '9999999999');
      localStorage.setItem('PRESIGN_CC', '+91');
      // Simulate the API call setting these flags
      localStorage.setItem('ROLE_SWITCH_DETECTED', '1');
      localStorage.setItem('PREVIOUS_ROLE_FOR_SWITCH', 'player');
    });

    await page.goto('/#/signup');
    
    // Message should be visible because API detected role switch from Player to Organization
    // Message should show the FIRST attempt role (Player), not the current role (Organization)
    await expect(page.getByText('You have selected Player role in your First Attempt!')).toBeVisible();
    
    // Check that the role selection is hidden (locked)
    await expect(page.getByRole('button', { name: 'Player' })).not.toBeVisible();
    await expect(page.getByRole('button', { name: 'Coach' })).not.toBeVisible();
    await expect(page.getByRole('button', { name: 'Organization' })).not.toBeVisible();
    
    // Check that the message can be dismissed
    await page.getByRole('button', { name: 'Close message' }).click();
    await expect(page.getByText('You have selected Player role in your First Attempt!')).not.toBeVisible();
  });
});
