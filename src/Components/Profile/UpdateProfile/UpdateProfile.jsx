import React, { useEffect, useMemo, useRef, useState } from 'react';
import './UpdateProfile.scss';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate, useLocation } from 'react-router-dom';
import { Box, CircularProgress } from '@mui/material';
import { DateTime } from 'luxon';
import {
  getUserProfile,
  getUserProfilePic,
  UpdateUserProfile,
} from '../../../redux/network/userApi';
import { setAlertMessage, setAlertType } from '../../../redux/reducers/alertSlice';
import { setIsLoginDialog } from '../../../redux/reducers/loginSlice';
import { GET_LEADGEN_PROFILE, POST_OTP_REGISTRATION, POST_REGISTER } from '../../../config/endpoints';

const emailRegex = /^[\w-]+(\.[\w-]+)*@([\w-]+\.)+[a-zA-Z]{2,7}$/;

const createOtpState = (overrides = {}) => ({ requesting: false, verifying: false, requested: false, verified: false, error: '', otp: '', registrationId: '', ...overrides });
const OTP_LENGTH = 4;

const buildFullName = (f, m, l) => {
  let s = '';
  if (f) s += f;
  if (m) s += (s ? ' ' : '') + m;
  if (l) s += (s ? ' ' : '') + l;
  return s;
};

const splitFullName = (full) => {
  const arr = (full || '').trim().split(/\s+/).filter(Boolean);
  let firstName = '', middleName = '', lastName = '';
  if (arr.length === 1) firstName = arr[0];
  else if (arr.length === 2) { firstName = arr[0]; lastName = arr[1]; }
  else if (arr.length === 3) { firstName = arr[0]; middleName = arr[1]; lastName = arr[2]; }
  else if (arr.length > 3) { firstName = arr[0]; middleName = arr[1]; lastName = arr.slice(2).join(' '); }
  return { firstName, middleName, lastName };
};

const validDOB = (dob) => {
  if (!/^\d{2}-\d{2}-\d{4}$/.test(dob || '')) return false;
  const dt = DateTime.fromFormat(dob, 'dd-MM-yyyy');
  if (!dt.isValid) return false;
  return dt <= DateTime.now().startOf('day');
};

const normalizeDob = (dob) => {
  if (!dob && dob !== 0) return '';
  if (typeof dob === 'number') {
    const dt = DateTime.fromMillis(dob);
    if (dt.isValid) return dt.toFormat('dd-MM-yyyy');
    return '';
  }
  const str = String(dob).trim();
  if (!str) return '';
  if (/^\d{2}-\d{2}-\d{4}$/.test(str)) return str;
  const iso = DateTime.fromISO(str);
  if (iso.isValid) return iso.toFormat('dd-MM-yyyy');
  const ymd = DateTime.fromFormat(str, 'yyyy-MM-dd');
  if (ymd.isValid) return ymd.toFormat('dd-MM-yyyy');
  return '';
};

const normalizeGender = (gender) => {
  if (!gender && gender !== 0) return '';
  const g = String(gender).trim().toLowerCase();
  if (!g) return '';
  if (g === 'male') return 'Male';
  if (g === 'female') return 'Female';
  if (g === 'other') return 'Other';
  return gender;
};

const toText = (val) => {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number') return String(val);
  return val;
};

const normalizeAreas = (areas) => {
  if (Array.isArray(areas)) return areas;
  if (typeof areas === 'string') return areas.split(',').map((s) => s.trim()).filter(Boolean);
  return [];
};

const toNumberIfNumeric = (val) => {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number') return val;
  const trimmed = String(val).trim();
  if (!trimmed) return '';
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : val;
};

const asString = (val) => {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'object') {
    if (typeof val.token === 'string') return val.token;
    if (typeof val.jwt === 'string') return val.jwt;
    if (typeof val.accessToken === 'string') return val.accessToken;
  }
  return '';
};

const deriveTokenFromLead = (lead) => {
  if (!lead) return '';
  const profile = lead.profile || {};
  const auth = lead.auth || {};
  const contact = lead.contact || {};
  const possibilities = [
    lead.token,
    lead.jwt,
    lead.jwtToken,
    lead.authToken,
    lead.sessionToken,
    lead.accessToken,
    auth.token,
    auth.jwt,
    auth.accessToken,
    profile.token,
    profile.jwt,
    profile.accessToken,
    contact.token,
    contact.jwt,
    lead?.token?.token,
    lead?.token?.jwt,
    lead?.token?.accessToken,
    auth?.token?.token,
    auth?.token?.jwt,
    auth?.token?.accessToken,
    profile?.token?.token,
    profile?.token?.jwt,
    profile?.token?.accessToken,
    contact?.token?.token,
    contact?.token?.jwt,
    contact?.token?.accessToken,
    lead?.authDetails?.token,
    lead?.authDetails?.jwt,
    lead?.authDetails?.accessToken,
    lead?.credentials?.token,
    lead?.credentials?.jwt,
    lead?.credentials?.accessToken,
  ].map(asString);
  return possibilities.find(Boolean) || '';
};

const deriveUserIdFromLead = (lead) => {
  if (!lead) return '';
  const profile = lead.profile || {};
  const identity = lead.identity || {};
  const contact = lead.contact || {};
  const possibilities = [
    lead.userId,
    lead._id,
    lead.id,
    profile.userId,
    profile._id,
    profile.id,
    identity.userId,
    identity._id,
    identity.id,
    contact.userId,
    contact.id,
    contact._id,
    lead?.token?.userId,
    profile?.token?.userId,
    identity?.token?.userId,
    contact?.token?.userId,
    lead?.credentials?.userId,
    profile?.credentials?.userId,
  ];
  return possibilities.find((val) => typeof val === 'string' && val) || '';
};

const extractLeadFromResponse = (payload) => {
  if (!payload) return null;
  if (payload.user) return payload.user;
  if (payload.data) {
    if (Array.isArray(payload.data)) return payload.data[0] || null;
    if (payload.data.user) return payload.data.user;
    if (payload.data.lead) return payload.data.lead;
    if (payload.data.profile) return payload.data.profile;
    if (payload.data.data) {
      const inner = payload.data.data;
      if (Array.isArray(inner)) return inner[0] || null;
      if (inner.user) return inner.user;
      if (inner.lead) return inner.lead;
      if (inner.profile) return inner.profile;
      return inner;
    }
    return payload.data;
  }
  if (Array.isArray(payload)) return payload[0] || null;
  return payload;
};


export default function UpdateProfile() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const [jwt, setJwt] = useState(() => {
    if (typeof window === 'undefined') return '';
    try { return localStorage.getItem('BQS_TOKEN') || ''; } catch { return ''; }
  });
  const [userId, setUserId] = useState(() => {
    if (typeof window === 'undefined') return '';
    try { return localStorage.getItem('BQS__ID') || ''; } catch { return ''; }
  });
  const [leadState, setLeadState] = useState({ loading: false, data: null, loaded: false });

  const biginId = useMemo(() => {
    try {
      const search = location?.search || '';
      const params = new URLSearchParams(search);
      return params.get('biginId') || '';
    } catch {
      return '';
    }
  }, [location?.search]);

  const autoAuthRef = useRef(false);
  const linkGuardRef = useRef(false);
  const resetAuthRef = useRef(false);
  const otpInputRefs = useRef([]);
  const [showDemo, setShowDemo] = useState(false);

  useEffect(() => {
    let allow = false;
    try { allow = sessionStorage.getItem('ALLOW_PROFILE_UPDATE') === '1'; } catch {}
    if (biginId || allow) {
      if (biginId) {
        try { sessionStorage.setItem('ALLOW_PROFILE_UPDATE', '1'); } catch {}
      }
      return;
    }
    try { sessionStorage.removeItem('ALLOW_PROFILE_UPDATE'); } catch {}
    if (linkGuardRef.current) return;
    linkGuardRef.current = true;
    dispatch(setAlertMessage('Please use the email link to access profile update.'));
    dispatch(setAlertType('error'));
    navigate('/');
  }, [biginId, dispatch, navigate]);

  useEffect(() => {
    if (!biginId || resetAuthRef.current) return;
    resetAuthRef.current = true;
    try {
      localStorage.removeItem('BQS_TOKEN');
      localStorage.removeItem('BQS__ID');
      localStorage.removeItem('PROFILE_COMPLETED');
      localStorage.removeItem('LOGIN_COUNT');
    } catch {}
    setJwt('');
    setUserId('');
  }, [biginId]);

  useEffect(() => { window.scrollTo(0, 0); }, []);

  useEffect(() => {
    if (!jwt) return;
    if (biginId) return;
    dispatch(getUserProfile(jwt));
    dispatch(getUserProfilePic(jwt));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jwt, biginId]);

  useEffect(() => {
    if (!biginId) {
      setLeadState((prev) => (prev.loading || prev.data ? { loading: false, data: null, loaded: false } : prev));
      return;
    }
    let ignore = false;
    setLeadState({ loading: true, data: null, loaded: false });
    fetch(`${GET_LEADGEN_PROFILE}?biginId=${encodeURIComponent(biginId)}`)
      .then((res) => {
        if (!res.ok) throw new Error('failed');
        return res.json();
      })
      .then((json) => {
        if (ignore) return;
        const extracted = extractLeadFromResponse(json);
        const nextData = extracted && typeof extracted === 'object' && !Array.isArray(extracted) && Object.keys(extracted).length === 0 ? null : extracted;
        setLeadState({ loading: false, data: nextData, loaded: true });
      })
      .catch(() => {
        if (ignore) return;
        setLeadState({ loading: false, data: null, loaded: true });
      });
    return () => { ignore = true; };
  }, [biginId]);

  useEffect(() => {
    if (!biginId || autoAuthRef.current) return;
    if (!leadState.loaded || leadState.loading) return;
    autoAuthRef.current = true;
    const lead = leadState.data;
    if (!lead) {
      dispatch(setAlertMessage('We could not retrieve your profile details from the link. Please fill in the required information.'));
      dispatch(setAlertType('warning'));
      return;
    }
    const nextToken = deriveTokenFromLead(lead);
    const nextUserId = deriveUserIdFromLead(lead);
    if (nextToken) {
      try { localStorage.setItem('BQS_TOKEN', nextToken); } catch {}
      try {
        if (nextUserId) localStorage.setItem('BQS__ID', nextUserId);
        localStorage.setItem('LOGIN_COUNT', '1');
        localStorage.setItem('PROFILE_COMPLETED', '0');
      } catch {}
      setJwt(nextToken);
    } else {
      try { localStorage.removeItem('BQS_TOKEN'); } catch {}
      try {
        if (nextUserId) localStorage.setItem('BQS__ID', nextUserId);
        localStorage.setItem('LOGIN_COUNT', '0');
        localStorage.setItem('PROFILE_COMPLETED', '0');
      } catch {}
      setJwt('');
    }
    if (nextUserId) setUserId(nextUserId);
  }, [biginId, leadState.loading, leadState.loaded, leadState.data, dispatch, navigate]);

  const profile = useSelector((s) => s.user.profile);
  const pic = useSelector((s) => s.user.profilePic);
  const profilePicUrl = pic?.profilePicUrl;
  const { isStarted, value } = profile || {};
  const { profileData, email } = value || {};
  const storedUser = useMemo(() => value?.user || value?.data?.user || {}, [value]);
  const storedPlayerProfile = useMemo(
    () => storedUser?.playerProfile || value?.playerProfile || value?.data?.playerProfile || {},
    [storedUser, value]
  );
  const phone = useMemo(
    () => value?.phone || storedUser?.phone || value?.data?.phone || value?.data?.user?.phone || {},
    [value, storedUser]
  );

  const roleLabel = useMemo(() => {
    const lead = leadState.data || {};
    const leadProfile = lead.profile || {};
    const leadRole = lead.role || leadProfile.role || lead.profileRole;
    const leadRoleName =
      typeof leadRole === 'string'
        ? leadRole
        : leadRole?.roleName || leadRole?.name ||
          (Array.isArray(leadRole) && leadRole.length ? leadRole[0]?.roleName || leadRole[0]?.name : '');

    const userRoleSource =
      value?.role ||
      profileData?.role ||
      value?.userRole ||
      value?.roles ||
      storedUser.role ||
      storedUser.userRole ||
      storedPlayerProfile.role;
    let name = '';
    if (typeof userRoleSource === 'string') name = userRoleSource;
    else if (userRoleSource && typeof userRoleSource === 'object') {
      if (userRoleSource.roleName) name = userRoleSource.roleName;
      else if (userRoleSource.name) name = userRoleSource.name;
    } else if (Array.isArray(userRoleSource) && userRoleSource.length) {
      name = userRoleSource[0]?.roleName || userRoleSource[0]?.name || '';
    }

    return name || leadRoleName || 'Player';
  }, [value, profileData, storedUser, storedPlayerProfile, leadState.data]);

  const roleType = useMemo(() => {
    const lower = (roleLabel || '').toLowerCase();
    if (lower.includes('coach')) return 'coach';
    if (lower.includes('organ')) return 'organization';
    return 'player';
  }, [roleLabel]);

  const isCoach = roleType === 'coach';
  const isOrganization = roleType === 'organization';
  const isPlayer = roleType === 'player';

  useEffect(() => {
    if (showDemo) {
      const sampleOtp = '1234'.slice(0, OTP_LENGTH);
      setOtpState(createOtpState({ requested: true, otp: sampleOtp }));
      setTouched((prev) => ({ ...prev, otp: true }));
    }
  }, [showDemo]);

  const enableDemo = () => {
    setShowDemo(true);
    setForm((prev) => ({
      ...prev,
      fullname: prev.fullname || 'Alex Johnson',
      dob: prev.dob || '12-08-2000',
      gender: prev.gender || 'Male',
      phoneDisplay: prev.phoneDisplay || '+91 9876543210',
      phoneCc: prev.phoneCc || '+91',
      phoneNumber: prev.phoneNumber || '9876543210',
      email: prev.email || 'alex.johnson@example.com',
      preferredSport: prev.preferredSport || 'Badminton',
      exp: prev.exp || 'Intermediate',
    }));
    setTouched((prev) => ({ ...prev, fullname: true, dob: true, gender: true }));
  };

  const initial = useMemo(() => {
    const lead = leadState.data || {};
    const leadProfile = lead.profile || {};
    const leadGaming = leadProfile.gamingProfile || lead.gamingProfile || {};
    const leadPlayerProfile = lead.playerProfile || {};
    const leadPlayerGaming = leadPlayerProfile.gamingProfile || {};
    const leadPlayerNameParts = splitFullName(leadPlayerProfile.fullName || '');
    const leadName = leadProfile.name || lead.name || {};
    const leadEmail = lead.email || leadProfile.email || leadProfile.organizationEmail || leadPlayerProfile.email || '';
    const leadPhone =
      lead.phone ||
      leadProfile.phone ||
      leadProfile.contactNumber ||
      lead.contactNumber ||
      leadProfile.mobile ||
      lead.mobile ||
      leadPlayerProfile.phone ||
      {};
    const leadOrgName =
      leadProfile.organizationName ||
      lead.organizationName ||
      leadProfile.companyName ||
      lead.companyName ||
      leadProfile.businessName ||
      lead.businessName ||
      leadPlayerProfile.organizationName ||
      '';
    const leadPreferredSport =
      leadProfile.preferredSport ||
      lead.preferredSport ||
      leadGaming.preferredSport ||
      leadProfile.primarySport ||
      lead.primarySport ||
      leadPlayerProfile.preferredSport ||
      '';
    const leadLocation = leadProfile.location || lead.location || leadProfile.city || lead.city || leadProfile.region || lead.region || leadProfile.state || lead.state || '';
    const leadContactName = leadProfile.contactName || lead.contactName || leadProfile.primaryContact || lead.primaryContact || leadProfile.contactPerson || lead.contactPerson || '';
    const leadWebsite = leadProfile.website || lead.website || leadProfile.webSite || lead.webSite || leadProfile.websiteUrl || lead.websiteUrl || '';
    const leadDob = leadProfile.dob || lead.dob || leadProfile.dateOfBirth || lead.dateOfBirth || leadPlayerProfile.dob || '';
    const leadHeight = leadProfile.height || lead.height || leadProfile.profileHeight || lead.profileHeight || leadPlayerProfile.height || '';
    const leadWeight = leadProfile.weight || lead.weight || leadProfile.profileWeight || lead.profileWeight || leadPlayerProfile.weight || '';
    const leadGender = leadProfile.gender || lead.gender || leadProfile.profileGender || lead.profileGender || leadPlayerProfile.gender || '';

    const apiProfile = profileData || {};
    const apiName = apiProfile.name || {};
    const apiGaming = apiProfile.gamingProfile || {};
    const apiEmailObj = email && typeof email === 'object' ? email : {};
    const apiEmailString = typeof email === 'string' ? email : '';
    const apiPhone = phone || {};
    const apiPlayer = storedPlayerProfile || {};
    const apiPlayerName = apiPlayer.name || {};
    const apiPlayerGaming = apiPlayer.gamingProfile || {};

    const nameFirst =
      apiName.firstName ||
      apiPlayerName.firstName ||
      storedUser.firstName ||
      leadName.firstName ||
      leadPlayerNameParts.firstName;
    const nameMiddle =
      apiName.middleName ||
      apiPlayerName.middleName ||
      storedUser.middleName ||
      leadName.middleName ||
      leadPlayerNameParts.middleName;
    const nameLast =
      apiName.lastName ||
      apiPlayerName.lastName ||
      storedUser.lastName ||
      leadName.lastName ||
      leadPlayerNameParts.lastName;

    const derivedFull = buildFullName(nameFirst, nameMiddle, nameLast);
    const fallbackFull =
      apiPlayer.fullName ||
      apiProfile.fullName ||
      storedUser.fullName ||
      leadPlayerProfile.fullName ||
      leadProfile.fullName ||
      lead.fullName ||
      '';

    const ccValue =
      apiPhone?.cc ||
      apiPhone?.countryCode ||
      leadPhone.cc ||
      leadPhone.countryCode ||
      '';
    const numberValue =
      apiPhone?.number ??
      apiPhone?.phoneNumber ??
      leadPhone.number ??
      leadPhone.phoneNumber ??
      '';
    const phoneCc = toText(ccValue).trim();
    const phoneNumber = toText(numberValue).trim();
    const phoneDisplay = phoneNumber ? `${phoneCc ? `${phoneCc} ` : ''}${phoneNumber}`.trim() : '';

    const preferredSport =
      leadPreferredSport ||
      apiProfile?.preferredSport ||
      apiGaming?.preferredSport ||
      apiProfile?.primarySport ||
      apiPlayer.preferredSport ||
      apiPlayerGaming?.preferredSport ||
      value?.preferredSport ||
      value?.profile?.preferredSport ||
      '';

    const expCandidates = [
      leadGaming.exp,
      leadGaming.experienceYears,
      leadPlayerGaming.exp,
      leadPlayerGaming.experienceYears,
      apiGaming?.exp,
      apiGaming?.experienceYears,
      apiProfile?.experienceYears,
      apiPlayer.experienceYears,
      apiPlayer.exp,
    ];
    let rawExp = '';
    for (const candidate of expCandidates) {
      if (candidate !== undefined && candidate !== null) {
        if (typeof candidate === 'string') {
          if (candidate.trim()) {
            rawExp = candidate;
            break;
          }
        } else {
          rawExp = candidate;
          break;
        }
      }
    }
    const expText = toText(rawExp);

    const resolvedAreas =
      leadGaming.areasOfImprovement ||
      leadPlayerGaming.areasOfImprovement ||
      apiGaming?.areasOfImprovement ||
      apiPlayer.areasOfImprovement ||
      apiPlayerGaming?.areasOfImprovement ||
      '';
    const finalAreasArray = normalizeAreas(resolvedAreas);

    const finalCoach =
      leadGaming.coachName ||
      leadPlayerGaming.coachName ||
      apiGaming?.coachName ||
      apiPlayer.coachName ||
      '';
    const finalAcademy =
      leadGaming.academyName ||
      leadPlayerGaming.academyName ||
      apiGaming?.academyName ||
      apiPlayer.academyName ||
      '';
    const finalGoal =
      leadGaming.goal ||
      leadPlayerGaming.goal ||
      apiGaming?.goal ||
      apiPlayer.goal ||
      '';
    const finalInjury =
      leadGaming.injurySummary ||
      leadPlayerGaming.injurySummary ||
      apiGaming?.injurySummary ||
      apiPlayer.injurySummary ||
      '';

    const dobCandidate =
      normalizeDob(leadDob) ||
      normalizeDob(apiProfile?.dob) ||
      normalizeDob(apiPlayer.dob) ||
      normalizeDob(storedUser.dob);
    const finalDob = dobCandidate || '';

    const genderCandidate =
      leadGender ||
      apiProfile?.gender ||
      apiPlayer.gender ||
      storedUser.gender ||
      '';
    const finalGender = normalizeGender(genderCandidate);

    const heightCandidate =
      leadHeight ||
      apiProfile?.height ||
      apiPlayer.height ||
      '';
    const finalHeight = toText(heightCandidate);

    const weightCandidate =
      leadWeight ||
      apiProfile?.weight ||
      apiPlayer.weight ||
      '';
    const finalWeight = toText(weightCandidate);

    const emailValue =
      leadEmail ||
      apiEmailObj.email ||
      apiEmailString ||
      apiProfile?.email ||
      apiPlayer.email ||
      leadPlayerProfile.email ||
      storedUser.email ||
      '';

    return {
      fullname: derivedFull || fallbackFull,
      dob: finalDob,
      gender: finalGender,
      height: finalHeight,
      weight: finalWeight,
      email: emailValue,
      phoneDisplay,
      phoneCc,
      phoneNumber,
      preferredSport,
      exp: expText,
      areasText: finalAreasArray.join(', '),
      coachName: finalCoach,
      academyName: finalAcademy,
      goal: finalGoal,
      injurySummary: finalInjury,
      organizationName:
        leadOrgName ||
        apiProfile?.organizationName ||
        value?.profile?.organizationName ||
        storedUser.organizationName ||
        '',
      contactName:
        leadContactName ||
        apiProfile?.contactName ||
        value?.profile?.contactName ||
        storedUser.contactName ||
        '',
      location:
        leadLocation ||
        apiProfile?.location ||
        value?.profile?.location ||
        storedUser.location ||
        '',
      experienceYears: expText,
      website:
        leadWebsite ||
        apiProfile?.website ||
        value?.profile?.website ||
        storedUser.website ||
        '',
    };
  }, [profileData, email, phone, value, leadState.data, storedPlayerProfile, storedUser]);

  const [form, setForm] = useState(initial);

  useEffect(() => {
    if (showDemo) {
      setForm((prev) => ({
        ...prev,
        fullname: prev.fullname || 'Alex Johnson',
        dob: prev.dob || '12-08-2000',
        gender: prev.gender || 'Male',
        phoneDisplay: prev.phoneDisplay || '+91 9876543210',
        phoneCc: prev.phoneCc || '+91',
        phoneNumber: prev.phoneNumber || '9876543210',
        email: prev.email || 'alex.johnson@example.com',
        preferredSport: prev.preferredSport || 'Badminton',
        exp: prev.exp || 'Intermediate',
      }));
    }
  }, [showDemo]);
  const [touched, setTouched] = useState({});
  const [saving, setSaving] = useState(false);
  const [otpState, setOtpState] = useState(() => createOtpState());
  const clickedRef = useRef(false);

  useEffect(() => {
    setForm(initial);
    setOtpState(createOtpState());
  }, [initial]);

  const reqErrors = useMemo(() => {
    const e = {};
    if (!form.email) e.email = 'Email is required';
    else if (!emailRegex.test(form.email)) e.email = 'Enter a valid email address';

    if (isPlayer) {
      const { firstName, lastName } = splitFullName(form.fullname);
      if (!form.fullname || !firstName || !lastName) e.fullname = 'Full name (first and last) is required';
      if (!form.dob) e.dob = 'Date of Birth is required';
      else if (!/^\d{2}-\d{2}-\d{4}$/.test(form.dob)) e.dob = 'Use DD-MM-YYYY format';
      else if (!validDOB(form.dob)) e.dob = 'Enter a valid past date';
      if (!form.gender) e.gender = 'Gender is required';
      if (!form.height) e.height = 'Height is required';
      if (!form.weight) e.weight = 'Weight is required';
    } else if (isCoach) {
      const { firstName, lastName } = splitFullName(form.fullname);
      if (!form.fullname || !firstName || !lastName) e.fullname = 'Full name (first and last) is required';
      if (!form.preferredSport) e.preferredSport = 'Preferred sport is required';
      if (!form.organizationName) e.organizationName = 'Organization name is required';
      if (!form.location) e.location = 'Location is required';
      if (!form.experienceYears) e.experienceYears = 'Experience is required';
    } else if (isOrganization) {
      if (!form.organizationName) e.organizationName = 'Organization name is required';
      if (!form.contactName) e.contactName = 'Contact name is required';
      if (!form.preferredSport) e.preferredSport = 'Preferred sport is required';
      if (!form.location) e.location = 'Location is required';
    }
    return e;
  }, [form, isCoach, isOrganization, isPlayer]);

  const requiredOK = Object.keys(reqErrors).length === 0;

  const locks = useMemo(() => {
    if (!leadState.data) return {};
    const lead = leadState.data || {};
    const leadProfile = lead.profile || {};
    const leadGaming = leadProfile.gamingProfile || lead.gamingProfile || {};
    const leadName = leadProfile.name || lead.name || {};
    const leadEmail = lead.email || leadProfile.email || leadProfile.organizationEmail;
    return {
      fullname: Boolean(leadProfile.fullName || lead.fullName || leadName.firstName || leadName.lastName),
      dob: Boolean(leadProfile.dob || lead.dob),
      gender: Boolean(leadProfile.gender || lead.gender),
      height: Boolean(leadProfile.height || lead.height),
      weight: Boolean(leadProfile.weight || lead.weight),
      email: Boolean(leadEmail),
      preferredSport: Boolean(leadProfile.preferredSport || lead.preferredSport || leadGaming.preferredSport),
      organizationName: Boolean(leadProfile.organizationName || lead.organizationName),
      contactName: Boolean(leadProfile.contactName || lead.contactName),
      location: Boolean(leadProfile.location || lead.location),
      experienceYears: Boolean(leadProfile.experienceYears || lead.experienceYears || leadGaming.exp || leadGaming.experienceYears),
      exp: Boolean(leadGaming.exp || leadGaming.experienceYears),
      academyName: Boolean(leadGaming.academyName),
      coachName: Boolean(leadGaming.coachName),
      areasText: Boolean((leadGaming.areasOfImprovement || []).length),
      goal: Boolean(leadGaming.goal),
      injurySummary: Boolean(leadGaming.injurySummary),
      website: Boolean(leadProfile.website || lead.website),
    };
  }, [leadState.data]);

  // Gating banner: show when first login or computed completeness is false
  const shouldGate = useMemo(() => {
    let loginCount = 0;
    let completedFlag = false;
    try {
      loginCount = parseInt(localStorage.getItem('LOGIN_COUNT') || '0', 10) || 0;
      completedFlag = localStorage.getItem('PROFILE_COMPLETED') === '1';
    } catch {}
    const nameObj = profileData?.name || {};
    const hasName = Boolean(nameObj?.firstName && nameObj?.lastName);
    let dobValid = false;
    if (profileData?.dob && /^\d{2}-\d{2}-\d{4}$/.test(profileData?.dob)) {
      const dt = DateTime.fromFormat(profileData?.dob, 'dd-MM-yyyy');
      if (dt.isValid && dt <= DateTime.now().startOf('day')) dobValid = true;
    }
    const isComplete = Boolean(email?.email && hasName && profileData?.gender && dobValid);
    return !completedFlag && (loginCount <= 1 || !isComplete);
  }, [profileData, email]);

  const handleOtpChange = (index, value) => {
    const cleaned = (value || '').replace(/\D/g, '');
    setOtpState((prev) => {
      const chars = prev.otp.split('').slice(0, OTP_LENGTH);
      while (chars.length < OTP_LENGTH) chars.push('');
      if (cleaned.length > 1) {
        cleaned
          .slice(0, OTP_LENGTH - index)
          .split('')
          .forEach((char, offset) => {
            const target = index + offset;
            if (target < OTP_LENGTH) chars[target] = char;
          });
      } else {
        chars[index] = cleaned || '';
      }
      return { ...prev, otp: chars.join(''), error: '' };
    });
    if (cleaned.length > 1) {
      const nextIndex = Math.min(index + cleaned.length - 1, OTP_LENGTH - 1);
      otpInputRefs.current[nextIndex]?.focus();
      return;
    }
    if (cleaned && index < OTP_LENGTH - 1) otpInputRefs.current[index + 1]?.focus();
    if (!cleaned && index > 0) otpInputRefs.current[index]?.value || otpInputRefs.current[index - 1]?.focus();
  };

  const handleOtpKeyDown = (e, index) => {
    if (e.key === 'Backspace' && !otpState.otp[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    }
    if (e.key === 'ArrowLeft' && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
      e.preventDefault();
    }
    if (e.key === 'ArrowRight' && index < OTP_LENGTH - 1) {
      otpInputRefs.current[index + 1]?.focus();
      e.preventDefault();
    }
  };

  const onChange = (e) => {
    const { name, value } = e.target;
    if (name === 'otp') {
      return;
    }
    if (locks[name]) return;
    setForm((p) => ({ ...p, [name]: value }));
  };
  const onBlur = (e) => { const { name } = e.target; if (name !== 'otp') setTouched((p) => ({ ...p, [name]: true })); };
  const showErr = (k) => Boolean((touched[k] || clickedRef.current) && reqErrors[k]);

  const requestOtp = async () => {
    const trimmedNumber = (form.phoneNumber || '').trim();
    if (!trimmedNumber) {
      setOtpState((prev) => ({ ...prev, error: 'Phone number not available. Please contact support.' }));
      return;
    }
    try {
      setOtpState(createOtpState({ requesting: true, registrationId: otpState.registrationId }));
      const res = await fetch(POST_OTP_REGISTRATION, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: {
            cc: (form.phoneCc || '+91').startsWith('+') ? form.phoneCc || '+91' : `+${form.phoneCc || '+91'}`,
            number: trimmedNumber,
          },
        }),
      });
      if (!res.ok) {
        throw new Error('Unable to send OTP. Please try again.');
      }
      const json = await res.json();
      if (!json || json.code !== 200) {
        throw new Error(json?.message || 'Unable to send OTP. Please try again.');
      }
      setOtpState(createOtpState({ requested: true, registrationId: json?.data?._id || json?.data?.registrationId || '' }));
      try { dispatch(setAlertMessage('OTP sent successfully. Please enter the code.')); dispatch(setAlertType('success')); } catch {}
    } catch (error) {
      setOtpState((prev) => ({ ...prev, requesting: false, requested: false, error: error?.message || 'Unable to send OTP. Please try again.', otp: '' }));
      dispatch(setAlertMessage(error?.message || 'Unable to send OTP. Please try again.'));
      dispatch(setAlertType('error'));
    }
  };

  const handleSave = async () => {
    clickedRef.current = true;
    if (!requiredOK) return;
    if (!jwt && !biginId) {
      dispatch(setAlertMessage('Session expired. Please login again.'));
      dispatch(setAlertType('error'));
      navigate('/');
      return;
    }

    const { firstName, middleName, lastName } = splitFullName(form.fullname || '');
    const areas = (form.areasText || '').split(',').map((s) => s.trim()).filter(Boolean);
    const heightValue = toNumberIfNumeric(form.height);
    const weightValue = toNumberIfNumeric(form.weight);
    const gamingProfilePayload = {
      exp: form.exp || '',
      goal: form.goal || '',
      injurySummary: form.injurySummary || '',
      areasOfImprovement: areas,
      areasOfImprovementOthers: '',
      preferredSport: form.preferredSport || '',
      acadyName: form.academyName || '',
      coach: form.coachName || '',
    };

    if (!biginId && leadState.data) {
      dispatch(setAlertMessage('Profile data already submitted. Please contact support for changes.'));
      dispatch(setAlertType('error'));
      return;
    }

    let body;

    if (isPlayer) {
      body = {
        email: form.email,
        profileData: {
          name: { firstName, middleName, lastName },
          dob: form.dob,
          gender: form.gender,
          weight: weightValue,
          height: heightValue,
          gamingProfile: gamingProfilePayload,
        },
      };
    } else if (isCoach) {
      body = {
        email: form.email,
        profileData: {
          name: { firstName, middleName, lastName },
          preferredSport: form.preferredSport,
          organizationName: form.organizationName,
          location: form.location,
          experienceYears: form.experienceYears,
        },
      };
    } else if (isOrganization) {
      body = {
        email: form.email,
        profileData: {
          organizationName: form.organizationName,
          contactName: form.contactName,
          preferredSport: form.preferredSport,
          location: form.location,
          website: form.website,
        },
      };
    } else {
      body = {
        email: form.email,
      };
    }

    setSaving(true);
    try {
      let otpPayload = (otpState.otp || '').trim();
      if (!otpState.verified) {
        if (!otpState.requested) {
          throw new Error('Please request an OTP before saving.');
        }
        const effectiveOtp = otpPayload || otpInputRefs.current.map((input) => (input?.value || '').trim()).join('');
        if (!effectiveOtp) {
          throw new Error('Please enter the OTP sent to your phone.');
        }
        otpPayload = effectiveOtp;
        if (effectiveOtp !== otpState.otp) {
          setOtpState((prev) => ({ ...prev, otp: effectiveOtp }));
        }
      }

      if (!otpState.verified) {
        const registrationId = otpState.registrationId || userId;
        if (!registrationId) {
          throw new Error('Registration session expired. Please request OTP again.');
        }
        setOtpState((prev) => ({ ...prev, verifying: true, error: '' }));
        const registerHeaders = { 'Content-Type': 'application/json' };
        if (jwt) registerHeaders.Authorization = `Bearer ${jwt}`;
        const res = await fetch(`${POST_REGISTER}/${registrationId}`, {
          method: 'POST',
          headers: registerHeaders,
          body: JSON.stringify({
            otpToken: {
              type: 'registration',
              otp: otpPayload.trim(),
            },
            email: form.email,
            role: roleType,
            profileData: body.profileData || {},
          }),
        });
        if (!res.ok) {
          throw new Error('Unable to verify OTP. Please try again.');
        }
        const json = await res.json();
        if (!json || json.code !== 200) {
          throw new Error(json?.message || 'Unable to verify OTP. Please try again.');
        }
        setOtpState((prev) => ({ ...prev, verifying: false, verified: true, error: '', registrationId: json?.data?._id || prev.registrationId }));
        const resolvedId = json?.data?.userId || json?.data?._id || '';
        if (resolvedId) {
          setUserId(resolvedId);
          try { localStorage.setItem('BQS__ID', resolvedId); } catch {}
        }
      }

      if (jwt) {
        const updated = await dispatch(UpdateUserProfile(jwt, body));
        if (!updated || !updated.success) {
          throw new Error(updated?.message || 'Unable to update profile.');
        }
      }

      try { localStorage.setItem('PROFILE_COMPLETED', '1'); } catch {}
      try { sessionStorage.removeItem('ALLOW_PROFILE_UPDATE'); } catch {}
      navigate('/');
      dispatch(setIsLoginDialog(true));
    } catch (error) {
      setOtpState((prev) => ({ ...prev, verifying: false }));
      dispatch(setAlertMessage(error?.message || 'Unable to save profile. Please try again.'));
      dispatch(setAlertType('error'));
    } finally {
      setSaving(false);
    }
  };

  const loading = isStarted && !value;

  return (
    <div className="updateProfile_con">
      {shouldGate && (
        <div className="updateProfile_banner" role="status" aria-live="polite">
          Please complete your profile to finish the Sign Up process.
        </div>
      )}
      <div className="updateProfile_header">
        <h1 className="heading" data-testid="update-profile-heading">Complete Your Profile</h1>
        {!showDemo ? (
          <button type="button" className="demo-btn" onClick={enableDemo}>Load Sample Data</button>
        ) : (
          <span className="demo-indicator">Sample preview</span>
        )}
      </div>

      {/* Privacy message moved next to Phone field */}

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', py: 6 }}>
          <CircularProgress />
        </Box>
      ) : (
        <div className="content_con">
          <div className="content_box">
            <div className="content_header"><h2>Personal Details</h2><span className="role_badge" aria-label="User role">{roleLabel}</span></div>

            <div className="personal-fields-container">
              {isPlayer && (
                <>
                  <div className="input-field-cont">
                    <label htmlFor="fullName">Full name {!form.fullname && <span className="required-pill">Required</span>}</label>
                    <input id="fullName" name="fullname" type="text" value={form.fullname} onChange={onChange} onBlur={onBlur} disabled={locks.fullname} data-testid="full-name" aria-invalid={showErr('fullname')} aria-describedby={showErr('fullname') ? 'err-fullname' : undefined} />
                    {showErr('fullname') && <div className="error-text" id="err-fullname" aria-live="polite">{reqErrors.fullname}</div>}
                  </div>

                  <div className="input-field-cont">
                    <label htmlFor="dob">Date of Birth {!form.dob && <span className="required-pill">Required</span>}</label>
                    <input id="dob" name="dob" type="text" placeholder="DD-MM-YYYY" value={form.dob} onChange={onChange} onBlur={onBlur} disabled={locks.dob} data-testid="dob" aria-invalid={showErr('dob')} aria-describedby={showErr('dob') ? 'err-dob' : undefined} />
                    {showErr('dob') && <div className="error-text" id="err-dob" aria-live="polite">{reqErrors.dob}</div>}
                  </div>

                  <div className="input-field-cont">
                    <label htmlFor="height">Height {(!form.height || showErr('height')) && <span className="required-pill">Required</span>}</label>
                    <input id="height" name="height" type="text" value={form.height} onChange={onChange} onBlur={onBlur} disabled={locks.height} data-testid="height" aria-invalid={showErr('height')} aria-describedby={showErr('height') ? 'err-height' : undefined} />
                    {showErr('height') && <div className="error-text" id="err-height" aria-live="polite">{reqErrors.height}</div>}
                  </div>

                  <div className="input-field-cont">
                    <label htmlFor="weight">Weight {(!form.weight || showErr('weight')) && <span className="required-pill">Required</span>}</label>
                    <input id="weight" name="weight" type="text" value={form.weight} onChange={onChange} onBlur={onBlur} disabled={locks.weight} data-testid="weight" aria-invalid={showErr('weight')} aria-describedby={showErr('weight') ? 'err-weight' : undefined} />
                    {showErr('weight') && <div className="error-text" id="err-weight" aria-live="polite">{reqErrors.weight}</div>}
                  </div>

                  <div className="input-field-cont">
                    <label htmlFor="gender">Gender {!form.gender && <span className="required-pill">Required</span>}</label>
                    <select id="gender" name="gender" value={form.gender} onChange={onChange} onBlur={onBlur} disabled={locks.gender} data-testid="gender" aria-invalid={showErr('gender')} aria-describedby={showErr('gender') ? 'err-gender' : undefined}>
                      <option value="">Select gender</option>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                    {showErr('gender') && <div className="error-text" id="err-gender" aria-live="polite">{reqErrors.gender}</div>}
                  </div>
                </>
              )}

              {isCoach && (
                <>
                  <div className="input-field-cont">
                    <label htmlFor="fullName">Full name {!form.fullname && <span className="required-pill">Required</span>}</label>
                    <input id="fullName" name="fullname" type="text" value={form.fullname} onChange={onChange} onBlur={onBlur} disabled={locks.fullname} data-testid="coach-full-name" aria-invalid={showErr('fullname')} aria-describedby={showErr('fullname') ? 'err-fullname' : undefined} />
                    {showErr('fullname') && <div className="error-text" id="err-fullname" aria-live="polite">{reqErrors.fullname}</div>}
                  </div>

                  <div className="input-field-cont">
                    <label htmlFor="organizationName">Organization Name {!form.organizationName && <span className="required-pill">Required</span>}</label>
                    <input id="organizationName" name="organizationName" type="text" value={form.organizationName} onChange={onChange} onBlur={onBlur} disabled={locks.organizationName} data-testid="coach-organization-name" aria-invalid={showErr('organizationName')} aria-describedby={showErr('organizationName') ? 'err-organization-name' : undefined} />
                    {showErr('organizationName') && <div className="error-text" id="err-organization-name" aria-live="polite">{reqErrors.organizationName}</div>}
                  </div>

                  <div className="input-field-cont">
                    <label htmlFor="preferredSport">Preferred Sport {!form.preferredSport && <span className="required-pill">Required</span>}</label>
                    <input id="preferredSport" name="preferredSport" type="text" value={form.preferredSport} readOnly data-testid="coach-preferred-sport" aria-invalid={showErr('preferredSport')} aria-describedby={showErr('preferredSport') ? 'err-preferred-sport' : undefined} />
                    {showErr('preferredSport') && <div className="error-text" id="err-preferred-sport" aria-live="polite">{reqErrors.preferredSport}</div>}
                  </div>

                  <div className="input-field-cont">
                    <label htmlFor="location">Location {!form.location && <span className="required-pill">Required</span>}</label>
                    <input id="location" name="location" type="text" value={form.location} onChange={onChange} onBlur={onBlur} disabled={locks.location} data-testid="coach-location" aria-invalid={showErr('location')} aria-describedby={showErr('location') ? 'err-location' : undefined} />
                    {showErr('location') && <div className="error-text" id="err-location" aria-live="polite">{reqErrors.location}</div>}
                  </div>

                  <div className="input-field-cont">
                    <label htmlFor="experienceYears">Years of Experience {!form.experienceYears && <span className="required-pill">Required</span>}</label>
                    <input id="experienceYears" name="experienceYears" type="text" value={form.experienceYears} onChange={onChange} onBlur={onBlur} disabled={locks.experienceYears} data-testid="coach-experience" aria-invalid={showErr('experienceYears')} aria-describedby={showErr('experienceYears') ? 'err-experience' : undefined} />
                    {showErr('experienceYears') && <div className="error-text" id="err-experience" aria-live="polite">{reqErrors.experienceYears}</div>}
                  </div>
                </>
              )}

              {isOrganization && (
                <>
                  <div className="input-field-cont">
                    <label htmlFor="organizationName">Organization Name {!form.organizationName && <span className="required-pill">Required</span>}</label>
                    <input id="organizationName" name="organizationName" type="text" value={form.organizationName} onChange={onChange} onBlur={onBlur} disabled={locks.organizationName} data-testid="org-name" aria-invalid={showErr('organizationName')} aria-describedby={showErr('organizationName') ? 'err-organization-name' : undefined} />
                    {showErr('organizationName') && <div className="error-text" id="err-organization-name" aria-live="polite">{reqErrors.organizationName}</div>}
                  </div>

                  <div className="input-field-cont">
                    <label htmlFor="contactName">Contact Name {!form.contactName && <span className="required-pill">Required</span>}</label>
                    <input id="contactName" name="contactName" type="text" value={form.contactName} onChange={onChange} onBlur={onBlur} disabled={locks.contactName} data-testid="org-contact-name" aria-invalid={showErr('contactName')} aria-describedby={showErr('contactName') ? 'err-contact-name' : undefined} />
                    {showErr('contactName') && <div className="error-text" id="err-contact-name" aria-live="polite">{reqErrors.contactName}</div>}
                  </div>

                  <div className="input-field-cont">
                    <label htmlFor="preferredSport">Preferred Sport {!form.preferredSport && <span className="required-pill">Required</span>}</label>
                    <input id="preferredSport" name="preferredSport" type="text" value={form.preferredSport} readOnly data-testid="org-preferred-sport" aria-invalid={showErr('preferredSport')} aria-describedby={showErr('preferredSport') ? 'err-preferred-sport' : undefined} />
                    {showErr('preferredSport') && <div className="error-text" id="err-preferred-sport" aria-live="polite">{reqErrors.preferredSport}</div>}
                  </div>

                  <div className="input-field-cont">
                    <label htmlFor="location">Location {!form.location && <span className="required-pill">Required</span>}</label>
                    <input id="location" name="location" type="text" value={form.location} onChange={onChange} onBlur={onBlur} data-testid="org-location" aria-invalid={showErr('location')} aria-describedby={showErr('location') ? 'err-location' : undefined} />
                    {showErr('location') && <div className="error-text" id="err-location" aria-live="polite">{reqErrors.location}</div>}
                  </div>

                  <div className="input-field-cont">
                    <label htmlFor="website">Website</label>
                    <input id="website" name="website" type="text" value={form.website} onChange={onChange} onBlur={onBlur} data-testid="org-website" />
                  </div>
                </>
              )}

              <div className="input-field-cont">
                <label htmlFor="phone">Phone Number {!form.phoneDisplay && <span className="required-pill">Required</span>}</label>
                <div className="otp-request-row" role="group" aria-label="Phone verification">
                  <input id="phone" name="phone" type="text" value={form.phoneDisplay || ''} readOnly data-testid="phone" aria-describedby={otpState.error ? 'otp-error' : undefined} />
                  {!otpState.verified && (
                    <button
                      type="button"
                      className="otp-request-btn"
                      onClick={requestOtp}
                      disabled={otpState.requesting}
                      data-testid="request-otp"
                    >
                      {otpState.requesting ? 'Sending…' : otpState.requested ? 'Resend OTP' : 'Request OTP'}
                    </button>
                  )}
                  {!otpState.verified && (
                    <div className="otp-inputs" role="group" aria-label="Enter OTP">
                      {Array.from({ length: OTP_LENGTH }).map((_, idx) => (
                        <input
                          key={idx}
                          ref={(el) => (otpInputRefs.current[idx] = el)}
                          className="otp-digit"
                          name="otp"
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          maxLength={idx === 0 ? OTP_LENGTH : 1}
                          data-testid={idx === 0 ? 'otp-input' : undefined}
                          value={(otpState.otp || '')[idx] || ''}
                          onChange={(e) => handleOtpChange(idx, e.target.value)}
                          onKeyDown={(e) => handleOtpKeyDown(e, idx)}
                          aria-invalid={Boolean(otpState.error)}
                          aria-describedby={otpState.error ? 'otp-error' : undefined}
                        />
                      ))}
                    </div>
                  )}
                </div>
                {!otpState.verified && otpState.error && (
                  <div className="error-text" id="otp-error" aria-live="polite">{otpState.error}</div>
                )}
                {otpState.verified && <div className="success-text" role="status">Phone verified</div>}
              </div>

              <div className="input-field-cont">
                <label htmlFor="email">Email {!form.email && <span className="required-pill">Required</span>}</label>
                <input id="email" name="email" type="text" value={form.email} onChange={onChange} onBlur={onBlur} disabled readOnly data-testid="email" aria-invalid={showErr('email')} aria-describedby={showErr('email') ? 'err-email' : undefined} />
                {showErr('email') && <div className="error-text" id="err-email" aria-live="polite">{reqErrors.email}</div>}
              </div>


              {isPlayer && (
                <div className="input-field-cont">
                  <label htmlFor="preferredSport">Preferred Sport</label>
                  <input id="preferredSport" name="preferredSport" type="text" value={form.preferredSport} readOnly data-testid="preferred-sport" />
                </div>
              )}

              <div className="privacy_inline_note" role="note" aria-live="polite">
                Your data privacy is important to us. We use your information only to customize our product for you  and never share it with third parties without your consent.
              </div>
            </div>
          </div>

          {isPlayer && (
            <div className="content_box">
              <div className="content_header"><h2>Badminton Profile</h2></div>
              <div className="additional-fields-container">
                <div className="sub-input-field-cont">
                  <div className="input-field-cont">
                    <label htmlFor="exp">Badminton Experience <span className="optional-pill">Optional</span></label>
                    <select id="exp" name="exp" value={form.exp} onChange={onChange} data-testid="exp">
                      <option value="">Select experience</option>
                      <option value="Beginner">Beginner</option>
                      <option value="Intermediate">Intermediate</option>
                      <option value="Experienced">Experienced</option>
                    </select>
                  </div>
                  <div className="input-field-cont">
                    <label htmlFor="academyName">Academy Name <span className="optional-pill">Optional</span></label>
                    <input id="academyName" name="academyName" type="text" value={form.academyName} onChange={onChange} data-testid="academy-name" />
                  </div>
                </div>

                {/* Head Coach - full width */}
                <div className="input-field-cont">
                  <label htmlFor="coachName">Head Coach of your Academy <span className="optional-pill">Optional</span></label>
                  <input id="coachName" name="coachName" type="text" value={form.coachName} onChange={onChange} data-testid="coach-name" />
                </div>

                <div className="input-field-cont">
                  <label htmlFor="areas">Areas of improvement <span className="optional-pill">Optional</span></label>
                  <input id="areas" name="areasText" type="text" placeholder="e.g. Footwork, Net play" value={form.areasText} onChange={onChange} data-testid="areas-of-improvement" />
                </div>

                <div className="input-field-cont">
                  <label htmlFor="goals">What are your goals with badminton? <span className="optional-pill">Optional</span></label>
                  <textarea id="goals" name="goal" maxLength={256} placeholder="What are your goals with badminton?..." value={form.goal} onChange={onChange} data-testid="goals" />
                </div>

                <div className="input-field-cont">
                  <label htmlFor="injury">Do you have any present or past injuries? If yes, please specify. <span className="optional-pill">Optional</span></label>
                  <textarea id="injury" name="injurySummary" placeholder="Do you have any present or past injuries? If yes, please specify..." value={form.injurySummary} onChange={onChange} data-testid="injury-summary" />
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="sticky_action_bar">
        <button className="primary" data-testid="save-continue" onClick={handleSave} disabled={!requiredOK || saving} aria-disabled={!requiredOK || saving}>
          {saving ? 'Saving…' : 'Save and Continue'}
        </button>
      </div>
    </div>
  );
}
