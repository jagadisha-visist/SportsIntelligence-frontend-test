import { test, expect } from '@playwright/test';
import { installNetworkMocks } from './helpers/network';
import { mockLogin } from './helpers/auth';

// Coach flow: pending and reviewed pages render with search/sort/pagination interactions

test.describe('Coach Flow: pending/reviewed search, sort, pagination', () => {
  test.beforeEach(async ({ page }) => {
    // Log in as coach
    await mockLogin(page, { role: 'coach' });
    await installNetworkMocks(page);

    // Pagination counts
    await page.route('**/assetmgmt/post/searchCount', (route) => {
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: { count: 30 } }) });
    });

    // For pending route: review_requested items
    await page.route('**/assetmgmt/post/search', (route) => {
      const url = route.request().url();
      // Provide 12 items of the requested state for each page
      const makeItems = (state: 'review_requested' | 'reviewed') => Array.from({ length: 12 }).map((_, i) => ({
        _id: `${state}-${i+1}`,
        state,
        fav: false,
        updatedAt: new Date().toISOString(),
        game: [{ path: `/assets/${state}-${i+1}.mp4`, tnPath: `/assets/${state}-${i+1}.jpg` }],
        poster: { profileData: { name: { firstName: 'P', lastName: String(i+1) } } },
        tags: []
      }));
      const items = url.includes('review_requested') ? makeItems('review_requested') : makeItems('reviewed');
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: items, totalNumberOfRecords: 30 }) });
    });
  });

  test('Pending: search and pagination keep route stable', async ({ page }) => {
    await page.goto('/#/coach_flow/pending-video');
    await expect(page.getByRole('heading', { name: 'Video Queue' })).toBeVisible();

    // Search
    const search = page.getByPlaceholder(/search/i);
    await search.fill('clear');

    // Go to page 2 via pagination
    await page.getByRole('button', { name: '2' }).click();
    await expect(page).toHaveURL(/#\/coach_flow\/pending-video/);
  });

  test('Reviewed: search and pagination keep route stable', async ({ page }) => {
    await page.goto('/#/coach_flow/reviewd-video');
    await expect(page.getByRole('heading', { name: 'My Reviews' })).toBeVisible();

    const search = page.getByPlaceholder(/search/i);
    await search.fill('analysis');

    await page.getByRole('button', { name: '3' }).click();
    await expect(page).toHaveURL(/#\/coach_flow\/reviewd-video/);
  });
});
