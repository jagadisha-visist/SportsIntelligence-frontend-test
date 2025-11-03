import React from 'react';
import '@testing-library/jest-dom';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import UpdateProfile from './UpdateProfile';
import userReducer from '../../../redux/reducers/userSlice';
import alertReducer from '../../../redux/reducers/alertSlice';
import { POST_LEADGEN_PROFILE } from '../../../config/endpoints';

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

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.location.hash = '#/update-profile?biginId=1104534000000435140';
    jest.spyOn(window, 'scrollTo').mockImplementation(() => {});

    global.fetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => leadResponse,
      })
      .mockResolvedValueOnce({
        ok: true,
        headers: {
          get: () => 'application/json',
        },
        json: async () => ({ code: 200 }),
      });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  it('prefills lead data and posts to signup endpoint without biginId', async () => {
    renderWithProviders();

    await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(1));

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

    fireEvent.click(saveButton);

    await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(2));

    const [, postCall] = global.fetch.mock.calls;
    expect(postCall[0]).toBe(POST_LEADGEN_PROFILE);

    const requestInit = postCall[1];
    expect(requestInit.method).toBe('POST');
    expect(requestInit.headers['Content-Type']).toBe('application/json');

    const payload = JSON.parse(requestInit.body);
    expect(payload).not.toHaveProperty('biginId');
    expect(payload).toMatchObject({
      role: 'player',
      email: 'gowranga@example.com',
      fullname: 'gowranga Ramana',
      phone: { cc: '+91', number: '9384748994' },
      preferredSport: 'badminton',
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
    });

    expect(payload.profileData).toBeDefined();
    expect(payload.profileData.gamingProfile).toMatchObject({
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
