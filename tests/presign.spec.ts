import { test, expect } from '@playwright/test';
import { installNetworkMocks } from './helpers/network';

// Pre-sign dialog from Home and Explore: OTP mock + post-verify options

test.describe('Pre-sign dialog flows', () => {
  test.beforeEach(async ({ page }) => {
    await installNetworkMocks(page);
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

    const verifyBtn = page.getByRole('button', { name: 'Verify & Continue' });
    await expect(verifyBtn).toBeVisible();
    // Some browsers may need a tick for canVerify to recompute
    await verifyBtn.waitFor({ state: 'visible' });
    await expect(verifyBtn).toBeEnabled({ timeout: 10000 });
    await verifyBtn.click();

    // Post-verify options visible
    await expect(page.getByText('What would you like to do', { exact: false })).toBeVisible();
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

    // Mock a quick path to signup by clicking Sign Up in post-verify options
    // We need to transition to post-verify; simulate via sessionStorage flags and reload
    await page.evaluate(() => {
      sessionStorage.setItem('openPreSignStep', '3');
    });
    await page.reload();

    // Buttons should now be visible
    await expect(page.getByRole('button', { name: /Sign Up/i })).toBeVisible();
    await page.getByRole('button', { name: /Sign Up/i }).click();
    await expect(page).toHaveURL(/#\/signup$/);
  });
});
