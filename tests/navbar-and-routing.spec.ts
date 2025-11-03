import { test, expect } from '@playwright/test';
import { installNetworkMocks } from './helpers/network';

// Navbar links and hash routing redirects

test.describe('Navbar and hash routing', () => {
  test.beforeEach(async ({ page }) => {
    await installNetworkMocks(page);
  });

  test('Trailing slash redirect works', async ({ page }) => {
    await page.goto('/#/explore/');
    await expect(page).toHaveURL(/#\/explore$/);
    await expect(page.getByRole('heading', { name: 'EXPLORE OUR PRODUCTS' })).toBeVisible();
  });

  test('Navbar: player sees My Journal and navigates', async ({ page }) => {
    // Simulate logged-in player for menu rendering
    await page.addInitScript(() => {
      localStorage.setItem('BQS_TOKEN', 'tok');
      localStorage.setItem('BQS__ID', 'u1');
      localStorage.setItem('BQS_ROLE', 'player');
      localStorage.setItem('PROFILE_COMPLETED', '1');
    });
    await page.goto('/#/');

    // Click My Journal nav link
    await page.getByRole('link', { name: 'My Journal' }).click();

    // Route groups default to game-videos via index redirect
    await expect(page).toHaveURL(/#\/game-posts(\/game-videos)?/);
    await expect(page.getByRole('heading', { name: 'My Videos' })).toBeVisible();
  });
});
