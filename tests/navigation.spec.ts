import { test, expect } from '@playwright/test';
import { installNetworkMocks } from './helpers/network';
import { mockLogin } from './helpers/auth';

// High-level navigation across key routes

test.describe('Top-level navigation smoke', () => {
  test.beforeEach(async ({ page }) => {
    await installNetworkMocks(page);
  });

  test('Public: Home and Explore render', async ({ page }) => {
    await page.goto('/#/');
    await expect(page.getByRole('heading', { name: 'TRANSFORM Your Game' })).toBeVisible();

    await page.goto('/#/explore');
    await expect(page.getByRole('heading', { name: 'EXPLORE OUR PRODUCTS' })).toBeVisible();
  });

  test('Logged-in: Game Videos and Membership render', async ({ page }) => {
    await mockLogin(page, { role: 'player' });
    await page.goto('/#/game-posts/game-videos');
    await expect(page.getByRole('heading', { name: 'My Videos' })).toBeVisible();

    await page.goto('/#/game-posts/game-membership');
    await expect(page.getByRole('heading', { name: 'Your Current Plan : Free Trial' })).toBeVisible();
  });
});
