import React from 'react';
import '@testing-library/jest-dom';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import UpdateProfile from './UpdateProfile';
import userReducer from '../../../redux/reducers/userSlice';
import alertReducer from '../../../redux/reducers/alertSlice';
import { POST_OTP_REGISTRATION, POST_REGISTER } from '../../../config/endpoints';

const renderWithProviders = () => {
  const store = configureStore({
    reducer: {
      user: userReducer,
      alert: alertReducer,
    },
  });

  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/?biginId=1104534000000435140']}>
        <Routes>
          <Route path="/" element={<UpdateProfile />} />
        </Routes>
      </MemoryRouter>
    </Provider>
  );
};

describe('UpdateProfile integration', () => {
  const leadResponse = {
    message: 'User profile fetched successfully',
    user: {
      _id: 'lead-user-123',
      role: 'player',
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

  let otpCalls = [];
  let registerCalls = [];

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.location.hash = '#/update-profile?biginId=1104534000000435140';
    jest.spyOn(window, 'scrollTo').mockImplementation(() => {});

    otpCalls = [];
    registerCalls = [];

    global.fetch = jest
      .fn()
      .mockImplementation((url, options = {}) => {
        if (String(url).includes('/assetmgmt/leadgen/profiledata')) {
          return Promise.resolve({
            ok: true,
            json: async () => leadResponse,
          });
        }
        if (String(url).includes(POST_OTP_REGISTRATION)) {
          otpCalls.push({ method: options.method, body: JSON.parse(options.body) });
          return Promise.resolve({
            ok: true,
            json: async () => ({ code: 200, message: 'OTP sent successfully', data: { _id: registrationId } }),
          });
        }
        if (String(url).includes(POST_REGISTER)) {
          registerCalls.push({
            url,
            method: options.method,
            headers: options.headers,
            body: JSON.parse(options.body),
          });
          return Promise.resolve({
            ok: true,
            json: async () => ({ code: 200, message: 'user registered successfully', data: { _id: 'lead-user-123' } }),
          });
        }
        return Promise.resolve({
          ok: true,
          headers: {
            get: () => 'application/json',
          },
          json: async () => ({ code: 200, data: {} }),
        });
      });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  it('prefills lead data, requests OTP, and posts register payload', async () => {
    renderWithProviders();

    await waitFor(() => expect(global.fetch).toHaveBeenCalled());

    const fullNameInput = await screen.findByTestId('full-name');
    const dobInput = screen.getByTestId('dob');
    const heightInput = screen.getByTestId('height');
    const weightInput = screen.getByTestId('weight');
    const genderSelect = screen.getByTestId('gender');
    const emailInput = screen.getByTestId('email');
    const phoneInput = screen.getByTestId('phone');
    const areasInput = screen.getByTestId('areas-of-improvement');
    const expSelect = screen.getByTestId('exp');
    const academyInput = screen.getByTestId('academy-name');
    const coachInput = screen.getByTestId('coach-name');
    const goalInput = screen.getByTestId('goals');
    const injuryInput = screen.getByTestId('injury-summary');
    const otpButton = screen.getByTestId('request-otp');
    const otpInput = screen.getByTestId('otp-input');
    const saveButton = screen.getByTestId('save-continue');

    expect(fullNameInput).toHaveValue('gowranga Ramana');
    expect(dobInput).toHaveValue('01-01-2013');
    expect(genderSelect).toHaveValue('Female');
    expect(heightInput).toHaveValue('148');
    expect(weightInput).toHaveValue('38');
    expect(emailInput).toHaveValue('gowranga@example.com');
    expect(emailInput).toBeDisabled();
    expect(emailInput).toHaveAttribute('readonly');
    expect(phoneInput).toHaveValue('+91 9384748994');
    expect(expSelect).toHaveValue('Beginner');
    expect(areasInput).toHaveValue('Footwork, Strategy');
    expect(academyInput).toHaveValue('bla bla bal');
    expect(coachInput).toHaveValue('venky');
    expect(goalInput).toHaveValue('Improve overall gameplay');
    expect(injuryInput).toHaveValue('None');
    expect(saveButton).not.toBeDisabled();

    fireEvent.click(otpButton);

    await waitFor(() => expect(otpCalls).toHaveLength(1));
    expect(otpCalls[0]).toMatchObject({
      method: 'POST',
      body: {
        phone: {
          cc: '+91',
          number: '9384748994',
        },
      },
    });

    fireEvent.change(otpInput, { target: { value: mockOtp } });

    fireEvent.click(saveButton);

    await waitFor(() => expect(registerCalls).toHaveLength(1));

    const registerCall = registerCalls[0];
    expect(registerCall.method).toBe('POST');
    expect(registerCall.url).toContain(`${POST_REGISTER}/${registrationId}`);
    expect(registerCall.body).toEqual(registerPayloadExpectation);
  });
});
