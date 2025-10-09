import { Page } from '@playwright/test';

export type MockUser = {
  id?: string;
  role?: 'player' | 'coach' | 'admin' | string;
  token?: string;
};

// Set the same keys the app reads (`BQS_TOKEN`, `BQS_ROLE`, `BQS__ID`).
export async function mockLogin(page: Page, user: MockUser = {}) {
  const {
    id = 'user_123',
    role = 'player',
    token = 'test-token',
  } = user;

  await page.addInitScript(({ id, role, token }) => {
    try {
      localStorage.setItem('BQS__ID', id);
      localStorage.setItem('BQS_ROLE', role);
      localStorage.setItem('BQS_TOKEN', token);
    } catch {}
  }, { id, role, token });
}

export async function clearAuth(page: Page) {
  await page.addInitScript(() => {
    try {
      localStorage.removeItem('BQS__ID');
      localStorage.removeItem('BQS_ROLE');
      localStorage.removeItem('BQS_TOKEN');
    } catch {}
  });
}
