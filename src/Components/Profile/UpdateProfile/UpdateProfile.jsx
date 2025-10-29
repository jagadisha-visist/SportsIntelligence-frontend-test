import React, { useEffect, useMemo, useRef, useState } from 'react';
import './UpdateProfile.scss';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { Box, CircularProgress } from '@mui/material';
import { DateTime } from 'luxon';
import {
  getUserProfile,
  getUserProfilePic,
  UpdateUserProfile,
  UpdateUserProfilePic,
  userLogout,
} from '../../../redux/network/userApi';
import { setAlertMessage, setAlertType } from '../../../redux/reducers/alertSlice';

const emailRegex = /^[\w-]+(\.[\w-]+)*@([\w-]+\.)+[a-zA-Z]{2,7}$/;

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

export default function UpdateProfile() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const jwt = typeof window !== 'undefined' ? localStorage.getItem('BQS_TOKEN') : '';
  const userId = typeof window !== 'undefined' ? localStorage.getItem('BQS__ID') : '';

  useEffect(() => { window.scrollTo(0, 0); }, []);

  useEffect(() => {
    if (!jwt) { navigate('/'); return; }
    dispatch(getUserProfile(jwt));
    dispatch(getUserProfilePic(jwt));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jwt]);

  const profile = useSelector((s) => s.user.profile);
  const pic = useSelector((s) => s.user.profilePic);
  const [previewUrl, setPreviewUrl] = useState('');
  const { isStarted, value } = profile || {};
  const { profileData, email, phone } = value || {};

  // Derive role label from API response (robust against different shapes)
  const roleLabel = useMemo(() => {
    const r = value?.role || profileData?.role || value?.userRole || value?.roles;
    let name = '';
    if (typeof r === 'string') name = r;
    else if (r && typeof r === 'object') {
      if (r.roleName) name = r.roleName;
      else if (r.name) name = r.name;
    } else if (Array.isArray(r) && r.length) {
      name = r[0]?.roleName || r[0]?.name || '';
    }
    return name || 'Player';
  }, [value, profileData]);

  const roleType = useMemo(() => {
    const lower = (roleLabel || '').toLowerCase();
    if (lower.includes('coach')) return 'coach';
    if (lower.includes('organ')) return 'organization';
    return 'player';
  }, [roleLabel]);

  const isCoach = roleType === 'coach';
  const isOrganization = roleType === 'organization';
  const isPlayer = roleType === 'player';

  const initial = useMemo(() => {
    const full = buildFullName(
      profileData?.name?.firstName,
      profileData?.name?.middleName,
      profileData?.name?.lastName
    );
    const cc = phone?.cc ? `${phone.cc} ` : '';
    const phoneDisplay = phone?.number ? `${cc}${phone.number}` : '';
    const preferredSport =
      profileData?.preferredSport ||
      profileData?.gamingProfile?.preferredSport ||
      value?.preferredSport ||
      value?.profile?.preferredSport ||
      '';
    return {
      fullname: full || '',
      dob: profileData?.dob || '',
      gender: profileData?.gender || '',
      height: profileData?.height || '',
      weight: profileData?.weight || '',
      email: email?.email || '',
      phoneDisplay,
      preferredSport,
      exp: profileData?.gamingProfile?.exp || '',
      areasText: (profileData?.gamingProfile?.areasOfImprovement || []).join(', '),
      coachName: profileData?.gamingProfile?.coachName || '',
      academyName: profileData?.gamingProfile?.academyName || '',
      goal: profileData?.gamingProfile?.goal || '',
      injurySummary: profileData?.gamingProfile?.injurySummary || '',
      organizationName: profileData?.organizationName || value?.profile?.organizationName || '',
      contactName: profileData?.contactName || value?.profile?.contactName || '',
      location: profileData?.location || value?.profile?.location || '',
      experienceYears:
        profileData?.experienceYears ||
        profileData?.gamingProfile?.experienceYears ||
        profileData?.gamingProfile?.exp ||
        '',
      website: profileData?.website || value?.profile?.website || '',
    };
  }, [profileData, email, phone, value]);

  const [form, setForm] = useState(initial);
  const [touched, setTouched] = useState({});
  const [saving, setSaving] = useState(false);
  const clickedRef = useRef(false);

  const hasProfileImage = useMemo(
    () => Boolean(previewUrl || (pic && !pic?.isProfilePicError && pic?.profilePicUrl)),
    [previewUrl, pic]
  );

  useEffect(() => { setForm(initial); }, [initial]);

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
    if ((isCoach || isOrganization) && !hasProfileImage) e.profileImage = 'Profile image is required';
    return e;
  }, [form, isCoach, isOrganization, isPlayer, hasProfileImage]);

  const requiredOK = Object.keys(reqErrors).length === 0;

  const locks = useMemo(() => ({
    fullname: false,
    dob: false,
    gender: false,
    height: false,
    weight: false,
    email: false,
    preferredSport: true,
  }), []);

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

  const onChange = (e) => {
    const { name, value } = e.target;
    setForm((p) => ({ ...p, [name]: value }));
  };
  const onBlur = (e) => { const { name } = e.target; setTouched((p) => ({ ...p, [name]: true })); };
  const showErr = (k) => Boolean((touched[k] || clickedRef.current) && reqErrors[k]);

  const onPickAvatar = (e) => {
    const f = e?.target?.files?.[0];
    if (!f || !jwt) return;
    try { setPreviewUrl(URL.createObjectURL(f)); } catch {}
    dispatch(UpdateUserProfilePic(jwt, f));
  };

  // Clear preview when Redux pic updates successfully
  useEffect(() => {
    if (pic && pic.profilePicUrl) {
      setPreviewUrl('');
    }
  }, [pic?.profilePicUrl]);

  const handleLogout = () => {
    if (!jwt) { try { localStorage.clear(); } catch {} navigate('/'); return; }
    userLogout(jwt).finally(() => { try { localStorage.clear(); } catch {} navigate('/'); });
  };

  const handleSave = () => {
    clickedRef.current = true;
    if (!requiredOK) return;
    if (!jwt) {
      dispatch(setAlertMessage('Session expired. Please login again.'));
      dispatch(setAlertType('error'));
      navigate('/');
      return;
    }

    const { firstName, middleName, lastName } = splitFullName(form.fullname || '');
    const areas = (form.areasText || '').split(',').map((s) => s.trim()).filter(Boolean);

    let body;

    if (isPlayer) {
      body = {
        email: { email: form.email },
        profileData: {
          dob: form.dob,
          gender: form.gender,
          height: form.height,
          preferredSport: form.preferredSport,
          name: { firstName, middleName, lastName },
          weight: form.weight,
          gamingProfile: {
            areasOfImprovement: areas,
            exp: form.exp,
            academyName: form.academyName,
            goal: form.goal,
            injurySummary: form.injurySummary,
            coachName: form.coachName,
            _id: userId,
          },
        },
      };
    } else if (isCoach) {
      body = {
        email: { email: form.email },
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
        email: { email: form.email },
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
        email: { email: form.email },
      };
    }

    setSaving(true);
    dispatch(UpdateUserProfile(jwt, body));
    try { localStorage.setItem('PROFILE_COMPLETED', '1'); } catch {}
    setSaving(false);
    navigate('/profile/personal_details');
  };

  const loading = isStarted && !value;

  return (
    <div className="updateProfile_con">
      {shouldGate && (
        <div className="updateProfile_banner" role="status" aria-live="polite">
          Please complete your profile to continue
        </div>
      )}
      <div className="updateProfile_header">
        <h1 className="heading" data-testid="update-profile-heading">Complete Your Profile</h1>
        <button className='logout_button' onClick={handleLogout}>
          <i className="fa-solid fa-arrow-right-from-bracket" aria-hidden></i>
          <span>Log Out</span>
        </button>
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
            <div className="photo_container">
              <div className="img_cont">
                {pic?.isProfileStarted ? (
                  <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                    <CircularProgress size={28} />
                    <p style={{ marginTop: 8 }}>Loading Img…</p>
                  </Box>
                ) : (
                  <div className="image-box" style={{ backgroundImage: `url(${previewUrl || (pic?.isProfilePicError ? '' : pic?.profilePicUrl)})`, backgroundSize: 'cover', backgroundPosition: 'center' }} />
                )}
              </div>
              <label htmlFor="avatar">Change</label>
              <input id="avatar" type="file" accept="image/*" onChange={onPickAvatar} data-testid="avatar-input" aria-describedby={showErr('profileImage') ? 'err-profile-image' : undefined} />
              {showErr('profileImage') && <div className="error-text" id="err-profile-image" aria-live="polite">{reqErrors.profileImage}</div>}
            </div>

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
                    <input id="organizationName" name="organizationName" type="text" value={form.organizationName} onChange={onChange} onBlur={onBlur} data-testid="coach-organization-name" aria-invalid={showErr('organizationName')} aria-describedby={showErr('organizationName') ? 'err-organization-name' : undefined} />
                    {showErr('organizationName') && <div className="error-text" id="err-organization-name" aria-live="polite">{reqErrors.organizationName}</div>}
                  </div>

                  <div className="input-field-cont">
                    <label htmlFor="preferredSport">Preferred Sport {!form.preferredSport && <span className="required-pill">Required</span>}</label>
                    <input id="preferredSport" name="preferredSport" type="text" value={form.preferredSport} readOnly data-testid="coach-preferred-sport" aria-invalid={showErr('preferredSport')} aria-describedby={showErr('preferredSport') ? 'err-preferred-sport' : undefined} />
                    {showErr('preferredSport') && <div className="error-text" id="err-preferred-sport" aria-live="polite">{reqErrors.preferredSport}</div>}
                  </div>

                  <div className="input-field-cont">
                    <label htmlFor="location">Location {!form.location && <span className="required-pill">Required</span>}</label>
                    <input id="location" name="location" type="text" value={form.location} onChange={onChange} onBlur={onBlur} data-testid="coach-location" aria-invalid={showErr('location')} aria-describedby={showErr('location') ? 'err-location' : undefined} />
                    {showErr('location') && <div className="error-text" id="err-location" aria-live="polite">{reqErrors.location}</div>}
                  </div>

                  <div className="input-field-cont">
                    <label htmlFor="experienceYears">Years of Experience {!form.experienceYears && <span className="required-pill">Required</span>}</label>
                    <input id="experienceYears" name="experienceYears" type="text" value={form.experienceYears} onChange={onChange} onBlur={onBlur} data-testid="coach-experience" aria-invalid={showErr('experienceYears')} aria-describedby={showErr('experienceYears') ? 'err-experience' : undefined} />
                    {showErr('experienceYears') && <div className="error-text" id="err-experience" aria-live="polite">{reqErrors.experienceYears}</div>}
                  </div>
                </>
              )}

              {isOrganization && (
                <>
                  <div className="input-field-cont">
                    <label htmlFor="organizationName">Organization Name {!form.organizationName && <span className="required-pill">Required</span>}</label>
                    <input id="organizationName" name="organizationName" type="text" value={form.organizationName} onChange={onChange} onBlur={onBlur} data-testid="org-name" aria-invalid={showErr('organizationName')} aria-describedby={showErr('organizationName') ? 'err-organization-name' : undefined} />
                    {showErr('organizationName') && <div className="error-text" id="err-organization-name" aria-live="polite">{reqErrors.organizationName}</div>}
                  </div>

                  <div className="input-field-cont">
                    <label htmlFor="contactName">Contact Name {!form.contactName && <span className="required-pill">Required</span>}</label>
                    <input id="contactName" name="contactName" type="text" value={form.contactName} onChange={onChange} onBlur={onBlur} data-testid="org-contact-name" aria-invalid={showErr('contactName')} aria-describedby={showErr('contactName') ? 'err-contact-name' : undefined} />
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
                <label htmlFor="phone">Phone Number</label>
                <input id="phone" name="phone" type="text" value={form.phoneDisplay || ''} readOnly data-testid="phone" />
              </div>

              <div className="input-field-cont">
                <label htmlFor="email">Email {!form.email && <span className="required-pill">Required</span>}</label>
                <input id="email" name="email" type="text" value={form.email} onChange={onChange} onBlur={onBlur} disabled={locks.email} data-testid="email" aria-invalid={showErr('email')} aria-describedby={showErr('email') ? 'err-email' : undefined} />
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
