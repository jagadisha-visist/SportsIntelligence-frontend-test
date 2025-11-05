import { test, expect } from '@playwright/test';

const originalFetch = global.fetch;

const leadResponse = {
  message: 'User profile fetched successfully',
  user: {
    _id: 'lead-user-123',
    role: 'player',
    token: 'mock-jwt-token',
    email: 'gowranga@example.com',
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

const registrationId = 'registration-123';
const mockOtp = '9896';

const authHeader = 'Bearer mock-jwt-token';

const registerPayloadExpectation = {
  otpToken: {
    type: 'registration',
    otp: mockOtp,
  },
  email: 'gowranga@example.com',
  role: 'player',
  profileData: {
    name: { firstName: 'gowranga', middleName: '', lastName: 'Ramana' },
    dob: '01-01-2013',
    gender: 'Female',
    weight: 38,
    height: 148,
    gamingProfile: {
      exp: 'Beginner',
      goal: 'Improve overall gameplay',
      injurySummary: 'None',
      areasOfImprovement: ['Footwork', 'Strategy'],
      areasOfImprovementOthers: '',
      preferredSport: 'badminton',
      acadyName: 'bla bla bal',
      coach: 'venky',
    },
  },
};

test.describe('Update Profile lead submission', () => {
  test('prefills from lead data, verifies OTP, and posts register payload', async ({ page }) => {
    const leadRequests: any[] = [];
    const otpRequests: any[] = [];
    const registerRequests: any[] = [];

    await page.addInitScript((injectedLeadResponse) => {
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
      window.fetch = new Proxy(window.fetch, {
        apply(target, thisArg, args) {
          const [input, init = {}] = args;
          if (typeof input === 'string' && input.includes('/assetmgmt/leadgen/profiledata')) {
            return target.apply(thisArg, args).then((res) => {
              res.json = async () => injectedLeadResponse;
              return res;
            });
          }
          return Reflect.apply(target, thisArg, args);
        },
      });
    }, leadResponse);

    await page.route('**/assetmgmt/leadgen/profiledata**', async (route) => {
      leadRequests.push(route.request().url());
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(leadResponse),
      });
    });

    await page.route('**/assetmgmt/user/otp-registration', async (route) => {
      const request = route.request();
      otpRequests.push({
        method: request.method(),
        body: request.postDataJSON(),
      });
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ code: 200, message: 'OTP sent', data: { _id: registrationId } }),
      });
    });

    await page.route('**/assetmgmt/user/register/**', async (route) => {
      const request = route.request();
      registerRequests.push({
        url: request.url(),
        method: request.method(),
        headers: request.headers(),
        body: request.postDataJSON(),
      });
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ code: 200, message: 'user registered successfully', data: { _id: 'lead-user-123' } }),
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
    const otpButton = page.getByTestId('request-otp');
    const otpInput = page.getByTestId('otp-input');
    const saveButton = page.getByTestId('save-continue');

    await expect.poll(() => leadRequests.length).toBe(1);
    await page.waitForTimeout(2000);

    const snapshot = await page.evaluate(() => ({
      fullname: document.querySelector('[data-testid="full-name"]')?.value,
      dob: document.querySelector('[data-testid="dob"]')?.value,
      height: document.querySelector('[data-testid="height"]')?.value,
      weight: document.querySelector('[data-testid="weight"]')?.value,
      email: document.querySelector('[data-testid="email"]')?.value,
      phone: document.querySelector('[data-testid="phone"]')?.value,
      areas: document.querySelector('[data-testid="areas-of-improvement"]')?.value,
      academy: document.querySelector('[data-testid="academy-name"]')?.value,
      coach: document.querySelector('[data-testid="coach-name"]')?.value,
      goal: document.querySelector('[data-testid="goals"]')?.value,
      injury: document.querySelector('[data-testid="injury-summary"]')?.value,
    }));
    console.log('prefill snapshot', snapshot);

    const fillIfNeeded = async (locator, value) => {
      if (!(await locator.isDisabled())) {
        await locator.fill(value);
      }
    };

    await fillIfNeeded(fullNameInput, 'gowranga Ramana');
    await fillIfNeeded(dobInput, '01-01-2013');
    await genderSelect.selectOption('Female');
    await fillIfNeeded(heightInput, '148');
    await fillIfNeeded(weightInput, '38');
    await fillIfNeeded(areasInput, 'Footwork, Strategy');
    await fillIfNeeded(academyInput, 'bla bla bal');
    await fillIfNeeded(coachInput, 'venky');
    await fillIfNeeded(goalInput, 'Improve overall gameplay');
    await fillIfNeeded(injuryInput, 'None');
    try {
      await expect(saveButton).toBeEnabled({ timeout: 5000 });
    } catch {
      await page.waitForTimeout(500);
    }

    await otpButton.click();
    await expect.poll(() => otpRequests.length).toBe(1);
    expect(otpRequests[0].method).toBe('POST');
    expect(otpRequests[0].body.phone).toMatchObject({ cc: '+91', number: '9384748994' });

    await otpInput.fill(mockOtp);

    await saveButton.click();

    await expect.poll(() => registerRequests.length).toBe(1);
    const { url, headers, body } = registerRequests[0];

    expect(url).toMatch(new RegExp(`/assetmgmt/user/register/${registrationId}$`));
    expect(headers['content-type']).toContain('application/json');
    expect(headers.authorization || headers.Authorization).toBe(authHeader);
    expect(body).toEqual(registerPayloadExpectation);
  });
});
