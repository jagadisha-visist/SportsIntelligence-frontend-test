import { test, expect } from '@playwright/test';
import { installNetworkMocks } from './helpers/network';
import { mockLogin } from './helpers/auth';

// Logged-in membership page smoke

test.describe('Membership page', () => {
  test.beforeEach(async ({ page }) => {
    await mockLogin(page, { role: 'player' });
    await installNetworkMocks(page);
  });

  test('Shows current plan and opens Contact Sales dialog', async ({ page }) => {
    await page.goto('/#/game-posts/game-membership');

    await expect(page.getByRole('heading', { name: 'Your Current Plan : Free Trial' })).toBeVisible();

    // Click Contact Sales and see dialog
    await page.getByRole('button', { name: 'Contact Sales' }).click();
    await expect(page.getByRole('heading', { name: 'Contact Us' })).toBeVisible();
    await expect(page.getByText('sales@visist.ai')).toBeVisible();
  });
});
