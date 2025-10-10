import { test, expect } from '@playwright/test';
import { installNetworkMocks } from './helpers/network';
import { mockLogin } from './helpers/auth';

// Logged-in smoke: navigate to Game Videos and assert key UI
// Uses HashRouter: /#/game-posts/game-videos

test.describe('Logged-in navigation', () => {
  test.beforeEach(async ({ page }) => {
    await mockLogin(page, { role: 'player' });
    await installNetworkMocks(page);
  });

  test('Player sees My Videos page', async ({ page }) => {
    await page.goto('/#/game-posts/game-videos');

    // Heading from GameVideos.jsx
    await expect(page.getByRole('heading', { name: 'My Videos' })).toBeVisible();

    // Sort dropdown label text appears nearby; loose assertion on visible text to avoid CSS/module selectors
    await expect(page.getByText('Total Videos', { exact: false })).toBeVisible();
  });
});
