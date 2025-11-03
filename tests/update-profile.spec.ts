import { test, expect } from '@playwright/test';

const originalFetch = global.fetch;

const leadResponse = {
  message: 'User profile fetched successfully',
  user: {
    _id: 'lead-user-123',
    role: 'player',
    token: 'mock-jwt-token',
    phone: {
      cc: '+91',
      number: '9384748994',
      verified: true,
    },
    playerProfile: {
      fullName: 'gowranga Ramana',
      dob: '2013-01-01T00:00:00.000Z',
      gender: 'Female',
      preferredSport: 'badminton',
      email: 'gowranga@example.com',
      height: 148,
      weight: 38,
      gamingProfile: {
        exp: 'Beginner',
        goal: 'Improve overall gameplay',
        injurySummary: 'None',
        areasOfImprovement: ['Footwork', 'Strategy'],
        academyName: 'bla bla bal',
        coachName: 'venky',
      },
    },
    biginId: '1104534000000435140',
  },
};

const leadPayloadExpectation = {
  role: 'player',
  email: 'gowranga@example.com',
  fullname: 'gowranga Ramana',
  phone: { cc: '+91', number: '9384748994' },
  preferredSport: 'badminton',
  organizationName: '',
  contactName: '',
  location: '',
  experienceYears: 'Beginner',
  dob: '01-01-2013',
  gender: 'Female',
  height: '148',
  weight: '38',
  areasOfImprovement: ['Footwork', 'Strategy'],
  academyName: 'bla bla bal',
  coachName: 'venky',
  goal: 'Improve overall gameplay',
  injurySummary: 'None',
  userId: 'lead-user-123',
};

test.describe('Update Profile lead submission', () => {
  test('prefills from lead data and posts to signup endpoint without biginId', async ({ page }) => {
    const postedPayloads: any[] = [];

    await page.addInitScript(() => {
      Object.defineProperty(Storage.prototype, 'getItem', {
        configurable: true,
        enumerable: false,
        writable: true,
        value(key: string) {
          return this[key] ?? null;
        },
      });
      Object.defineProperty(Storage.prototype, 'setItem', {
        configurable: true,
        enumerable: false,
        writable: true,
        value(key: string, value: string) {
          this[key] = value;
        },
      });
      Object.defineProperty(Storage.prototype, 'removeItem', {
        configurable: true,
        enumerable: false,
        writable: true,
        value(key: string) {
          delete this[key];
        },
      });
      Object.defineProperty(window, 'localStorage', {
        configurable: true,
        value: window.localStorage ?? new Proxy({}, {}),
      });
      Object.defineProperty(window, 'sessionStorage', {
        configurable: true,
        value: window.sessionStorage ?? new Proxy({}, {}),
      });
    });

    await page.route('**/assetmgmt/leadgen/pfofiledata**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(leadResponse),
      });
    });

    await page.route('**/assetmgmt/leadgen/signup', async (route) => {
      const request = route.request();
      postedPayloads.push({
        url: request.url(),
        method: request.method(),
        headers: request.headers(),
        body: request.postDataJSON(),
      });
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ code: 200, message: 'OK' }),
      });
    });

    await page.route('**/assetmgmt/user', async (route) => {
      if (route.request().method() === 'POST') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ code: 200, data: {} }),
        });
        return;
      }
      await route.continue();
    });

    await page.goto('/#/update-profile?biginId=1104534000000435140');

    const fullNameInput = page.getByTestId('full-name');
    const dobInput = page.getByTestId('dob');
    const heightInput = page.getByTestId('height');
    const weightInput = page.getByTestId('weight');
    const genderSelect = page.getByTestId('gender');
    const emailInput = page.getByTestId('email');
    const phoneInput = page.getByTestId('phone');
    const expSelect = page.getByTestId('exp');
    const academyInput = page.getByTestId('academy-name');
    const coachInput = page.getByTestId('coach-name');
    const areasInput = page.getByTestId('areas-of-improvement');
    const goalInput = page.getByTestId('goals');
    const injuryInput = page.getByTestId('injury-summary');
    const saveButton = page.getByTestId('save-continue');

    await expect(fullNameInput).toHaveValue('gowranga Ramana');
    await expect(dobInput).toHaveValue('01-01-2013');
    await expect(genderSelect).toHaveValue('Female');
    await expect(heightInput).toHaveValue('148');
    await expect(weightInput).toHaveValue('38');
    await expect(emailInput).toHaveValue('gowranga@example.com');
    await expect(emailInput).toBeDisabled();
    await expect(phoneInput).toHaveValue('+91 9384748994');
    await expect(expSelect).toHaveValue('Beginner');
    await expect(areasInput).toHaveValue('Footwork, Strategy');
    await expect(academyInput).toHaveValue('bla bla bal');
    await expect(coachInput).toHaveValue('venky');
    await expect(goalInput).toHaveValue('Improve overall gameplay');
    await expect(injuryInput).toHaveValue('None');
    await expect(saveButton).toBeEnabled();

    await saveButton.click();

    await expect.poll(() => postedPayloads.length).toBe(1);
    const { url, headers, body } = postedPayloads[0];

    expect(url).toMatch(/\/assetmgmt\/leadgen\/signup$/);
    expect(headers['content-type']).toContain('application/json');
    expect(headers.authorization).toBe('Bearer mock-jwt-token');
    expect(body).toMatchObject(leadPayloadExpectation);
    expect(body).not.toHaveProperty('biginId');
    expect(body.profileData).toBeDefined();
    expect(body.profileData.gamingProfile).toMatchObject({
      exp: 'Beginner',
      goal: 'Improve overall gameplay',
      injurySummary: 'None',
      areasOfImprovement: ['Footwork', 'Strategy'],
      academyName: 'bla bla bal',
      coachName: 'venky',
      _id: 'lead-user-123',
    });
  });
});
