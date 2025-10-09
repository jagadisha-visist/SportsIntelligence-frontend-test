import { test, expect } from '@playwright/test';
import { installNetworkMocks } from './helpers/network';

// All routes use HashRouter; use /#/...

test.describe('Smoke: Public routes render', () => {
  test.beforeEach(async ({ page }) => {
    await installNetworkMocks(page);
  });

  test('Home renders and shows hero content', async ({ page }) => {
    await page.goto('/#/');
    await expect(page.getByRole('heading', { name: 'TRANSFORM Your Game' })).toBeVisible();

    // EXPLORE button exists for guests
    const exploreBtn = page.getByRole('button', { name: 'EXPLORE' });
    await expect(exploreBtn).toBeVisible();
  });

  test('Explore page renders', async ({ page }) => {
    await page.goto('/#/explore');
    await expect(page.getByRole('heading', { name: 'EXPLORE OUR PRODUCTS' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign Up' })).toBeVisible();
  });
});
