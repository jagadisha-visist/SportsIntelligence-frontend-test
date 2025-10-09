import { test, expect } from '@playwright/test';
import { installNetworkMocks } from './helpers/network';
import { mockLogin } from './helpers/auth';

// Reports: favorite toggle and open report

test.describe('Reports: favorite and open report', () => {
  test.beforeEach(async ({ page }) => {
    await mockLogin(page, { role: 'player' });
    await installNetworkMocks(page);

    // Ensure at least one reviewed item is returned by search
    await page.route('**/assetmgmt/post/searchCount', (route) => {
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: { count: 1 } }) });
    });
    await page.route('**/assetmgmt/post/search', (route) => {
      const items = [{
        _id: 'post-reviewed-1',
        state: 'reviewed',
        fav: false,
        updatedAt: new Date().toISOString(),
        game: [{ path: `/assets/reviewed-1.mp4`, tnPath: `/assets/reviewed-1.jpg` }],
        poster: { profileData: { name: { firstName: 'Jane', lastName: 'Doe' } } },
        tags: []
      }];
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: { searchResults: items, totalNumberOfRecords: 1 } }) });
    });

    // Toggle favorite endpoint
    await page.route('**/assetmgmt/post/fav/**', (route) => {
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200 }) });
    });
  });

  test('Toggle favorite and open report', async ({ page }) => {
    await page.goto('/#/game-posts/game-reports');

    await expect(page.getByRole('heading', { name: 'My Reports' })).toBeVisible();

    // Toggle favourite using font-awesome bookmark icon (global class)
    const favIcon = page.locator('i.fa-bookmark').first();
    await expect(favIcon).toBeVisible();
    await favIcon.click();

    // Click "View report" button to navigate to report details page
    await page.getByRole('button', { name: /view report/i }).click();
    await expect(page).toHaveURL(/#\/game-posts\/game-reports\/feedback\//);
  });
});
