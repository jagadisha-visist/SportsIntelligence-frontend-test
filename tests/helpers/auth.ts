import { Page } from '@playwright/test';

export type MockUser = {
  id?: string;
  role?: 'player' | 'coach' | 'admin' | string;
  token?: string;
  profileCompleted?: boolean;
};

// Set the same keys the app reads (`BQS_TOKEN`, `BQS_ROLE`, `BQS__ID`).
export async function mockLogin(page: Page, user: MockUser = {}) {
  const {
    id = 'user_123',
    role = 'player',
    token = 'test-token',
    profileCompleted = true,
  } = user;

  await page.addInitScript(({ id, role, token, profileCompleted }) => {
    try {
      localStorage.setItem('BQS__ID', id);
      localStorage.setItem('BQS_ROLE', role);
      localStorage.setItem('BQS_TOKEN', token);
      localStorage.setItem('PROFILE_COMPLETED', profileCompleted ? '1' : '0');
    } catch {}
  }, { id, role, token, profileCompleted });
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
