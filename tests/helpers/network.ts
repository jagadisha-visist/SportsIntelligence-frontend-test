import { Page, Route } from '@playwright/test';

export async function installNetworkMocks(page: Page) {
  // Mock BORQS / assetmgmt APIs (testimonials, posts, etc.)
  await page.route('**/assetmgmt/**', async (route: Route) => {
    const url = route.request().url();
    // Auth/lead OTP endpoints used by PreSignDialog
    if (url.includes('/assetmgmt/leads/request-otp')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true }) });
    }
    if (url.includes('/assetmgmt/leads/verify-otp')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, loginCount: 1, role: 'player', number: '9999999999' }) });
    }
    if (url.includes('/assetmgmt/testimonial')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ code: 200, data: [] }),
      });
    }
    if (/\/assetmgmt\/user\b/.test(url)) {
      // Return very light-weight user payload when asked
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ code: 200, data: { profileData: { name: 'Test User' } } }),
      });
    }
    // Generic list/search endpoints for videos/reports pagination
    if (url.includes('/assetmgmt/post/search') || url.includes('/assetmgmt/post/searchCount')) {
      const isCount = url.includes('searchCount');
      if (isCount) {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: { count: 25 } }) });
      }
      // Default: provide multiple items and total for pagination
      const items = Array.from({ length: 12 }).map((_, i) => ({
        _id: `post${i + 1}`,
        state: i % 2 === 0 ? 'reviewed' : 'review_requested',
        fav: false,
        updatedAt: new Date().toISOString(),
        game: [{ path: `/assets/sample-${i + 1}.mp4`, tnPath: `/assets/sample-${i + 1}.jpg` }],
        poster: { profileData: { name: { firstName: 'John', lastName: String(i + 1) } } },
        tags: []
      }));
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          code: 200,
          data: {
            searchResults: items,
            totalNumberOfRecords: 25
          }
        })
      });
    }
    // Generic minimal OK for other assetmgmt endpoints
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200 }) });
  });

  // Mock LLM Gateway
  await page.route('**/posts/combined-report**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) })
  );

  // Mock BFF analyze
  await page.route('**/smartjournal/analyze**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) })
  );

  // GA endpoints (ignore)
  await page.route('**/g/**', (route) => route.fulfill({ status: 204, body: '' }));
}
