import { test, expect } from '@playwright/test';
import { installNetworkMocks } from './helpers/network';
import { mockLogin } from './helpers/auth';

// Game Videos: search, sort (basic), pagination

test.describe('Game Videos: search/sort/pagination', () => {
  test.beforeEach(async ({ page }) => {
    await mockLogin(page, { role: 'player' });
    await installNetworkMocks(page);

    // Override counts to enable pagination
    await page.route('**/assetmgmt/post/searchCount', (route) => {
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: { count: 25 } }) });
    });
    // Return some items for search pages
    await page.route('**/assetmgmt/post/search', (route) => {
      const items = Array.from({ length: 12 }).map((_, i) => ({
        _id: `post${i + 1}`,
        state: 'created',
        fav: false,
        updatedAt: new Date().toISOString(),
        game: [{ path: `/assets/sample-${i + 1}.mp4`, tnPath: `/assets/sample-${i + 1}.jpg` }],
        poster: { profileData: { name: { firstName: 'John', lastName: String(i + 1) } } },
        tags: []
      }));
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: items, totalNumberOfRecords: 25 }) });
    });
  });

  test('search, paginate, and keep page stable', async ({ page }) => {
    await page.goto('/#/game-posts/game-videos');

    // Verify main heading exists
    await expect(page.getByRole('heading', { name: 'My Videos' })).toBeVisible();

    // Type in search box (placeholder likely contains 'Search')
    const search = page.getByPlaceholder(/search/i);
    await search.click();
    await search.fill('smash');

    // Optionally go to page 2 if pagination is rendered
    const page2 = page.locator('#pageNumberButton', { hasText: '2' });
    if (await page2.count() > 0) {
      await page2.first().click();
    }

    // Ensure we are still on Game Videos page
    await expect(page).toHaveURL(/#\/game-posts\/game-videos/);

    // Ensure Total Videos text still visible
    await expect(page.getByText('Total Videos')).toBeVisible();
  });
});
