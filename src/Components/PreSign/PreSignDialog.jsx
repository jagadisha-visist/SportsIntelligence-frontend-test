import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Dialog, DialogContent, IconButton, TextField, Box, Button, Checkbox, FormControlLabel, Divider, InputAdornment, Grow } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import PhoneIphoneRoundedIcon from '@mui/icons-material/PhoneIphoneRounded';
import LockClockRoundedIcon from '@mui/icons-material/LockClockRounded';
import PlayCircleOutlineRoundedIcon from '@mui/icons-material/PlayCircleOutlineRounded';
import AssignmentIndRoundedIcon from '@mui/icons-material/AssignmentIndRounded';
import { useDispatch } from 'react-redux';
import { useNavigate, Link } from 'react-router-dom';
import { setIsLoginDialog } from '../../redux/reducers/loginSlice';
import PhoneInput from 'react-phone-input-2';
import 'react-phone-input-2/lib/style.css';
import axios from 'axios';
import { REQUEST_OTP_URL, VERIFY_OTP_URL } from '../../config/endpoints';
import ReactGA from 'react-ga4';

const OtpInputs = ({ length = 4, value, setValue, disabled }) => {
  const inputsRef = useRef([]);
  const wasDisabledRef = useRef(disabled);

  const handleChange = (idx, v) => {
    const next = v.replace(/\D/g, '').slice(-1);
    const arr = value.split('');
    arr[idx] = next || '';
    const newVal = arr.join('');
    setValue(newVal);
    if (next && idx < length - 1) inputsRef.current[idx + 1]?.focus();
  };

  // Auto-focus first box once enabled
  useEffect(() => {
    if (wasDisabledRef.current && !disabled) {
      // Transitioned from disabled -> enabled
      setTimeout(() => inputsRef.current[0]?.focus(), 50);
    }
    wasDisabledRef.current = disabled;
  }, [disabled]);

  useEffect(() => {
    if (!wasDisabledRef.current && disabled) {
      // When disabled becomes true, keep focus on current input
      const currentIndex = inputsRef.current.findIndex(input => input && input === document.activeElement);
      if (currentIndex !== -1) {
        inputsRef.current[currentIndex]?.blur();
      }
    }
    wasDisabledRef.current = disabled;
  }, [disabled]);

  // (Dialog history handling is implemented in PreSignDialog where `open`/`onClose` exist)

  const handleKeyDown = (e, idx) => {
    if (e.key === 'Backspace' && !value[idx] && idx > 0) inputsRef.current[idx - 1]?.focus();
  };
  const handlePaste = (e) => {
    const pasted = (e.clipboardData.getData('text') || '').replace(/\D/g, '').slice(0, length);
    if (pasted.length) {
      e.preventDefault();
      const arr = value.split('');
      for (let i = 0; i < pasted.length; i++) arr[i] = pasted[i];
      setValue(arr.join('').padEnd(length, ''));
      const nextIndex = Math.min(pasted.length, length - 1);
      inputsRef.current[nextIndex]?.focus();
    }
  };

  return (
    <Box sx={{ display: 'flex', gap: 1 }} onPaste={handlePaste}>
      {Array.from({ length }).map((_, idx) => (
        <TextField
          key={idx}
          inputRef={(el) => (inputsRef.current[idx] = el)}
          value={value[idx] || ''}
          onChange={(e) => handleChange(idx, e.target.value)}
          onKeyDown={(e) => handleKeyDown(e, idx)}
          type="password"
          inputProps={{ maxLength: 1, inputMode: 'numeric', style: { textAlign: 'center', fontWeight: 800, letterSpacing: 1, fontSize: 18 }, autoComplete: 'one-time-code' }}
          disabled={disabled}
          size="small"
          sx={{
            width: 52,
            '& .MuiOutlinedInput-root': {
              borderRadius: 2,
              bgcolor: disabled ? '#f3f5f4' : '#ffffff',
            },
            '& .MuiOutlinedInput-root.Mui-focused .MuiOutlinedInput-notchedOutline': {
              borderColor: '#00b140',
              boxShadow: '0 0 0 3px rgba(0,177,64,0.15)'
            }
          }}
        />
      ))}
    </Box>
  );
};

// Inline brand icons (official-like vectors)
const GoogleIcon = (props) => (
  <Box component="svg" viewBox="0 0 48 48" sx={{ width: 18, height: 18 }} {...props}>
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3c-1.6 4.6-6 8-11.3 8-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.7 1.1 7.7 2.9l5.7-5.7C33.2 6.2 28.8 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20c11 0 19.8-8 19.8-20 0-1.3-.1-2.2-.2-3.5z"/>
    <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.4 16.5 18.8 12 24 12c3 0 5.7 1.1 7.7 2.9l5.7-5.7C33.2 6.2 28.8 4 24 4 16 4 9 8.6 6.3 14.7z"/>
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.2-5.2l-6.1-5c-2 1.5-4.6 2.4-7.1 2.4-5.2 0-9.6-3.4-11.2-8l-6.6 5C9 39.4 15.9 44 24 44z"/>
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-0.8 2.3-2.2 4.2-4 5.6l6.1 5C40.9 35.6 44 30.6 44 24c0-1.2-0.1-2.3-0.4-3.5z"/>
  </Box>
);

const MicrosoftIcon = (props) => (
  <Box component="svg" viewBox="0 0 23 23" sx={{ width: 18, height: 18 }} {...props}>
    <path fill="#F35325" d="M1 1h10v10H1z"/>
    <path fill="#81BC06" d="M12 1h10v10H12z"/>
    <path fill="#05A6F0" d="M1 12h10v10H1z"/>
    <path fill="#FFBA08" d="M12 12h10v10H12z"/>
  </Box>
);

const AppleIcon = (props) => (
  <Box component="svg" viewBox="0 0 24 24" sx={{ width: 18, height: 18 }} {...props}>
    <path fill="#000" d="M16.365 1.43c0 1.14-.46 2.24-1.21 3.04-.77.83-2.05 1.5-3.12 1.41-.14-1.09.46-2.29 1.17-3.03.81-.85 2.16-1.46 3.16-1.42zM20.67 17.06c-.59 1.37-2.57 4.75-4.56 4.79-1.07.02-1.9-.72-3.19-.72-1.29 0-2.19.7-3.19.74-2 .08-5.26-4.58-5.26-8.55 0-3.72 2.4-5.68 4.76-5.72 1.14-.02 2.22.78 2.98.78.74 0 2.1-.96 3.55-.82.6.03 2.29.24 3.37 1.85-2.88 1.76-2.44 6.16.54 7.65z"/>
  </Box>
);

export default function PreSignDialog({ open, onClose, onSuccess }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [role, setRole] = useState('player');
  const handleOpenSignIn = () => {
    if (typeof onClose === 'function') onClose();
    dispatch(setIsLoginDialog(true));
  };
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState('');
  const [otp, setOtp] = useState(''.padEnd(4, ''));
  const [terms, setTerms] = useState(false);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [sent, setSent] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [phoneCountry, setPhoneCountry] = useState({ dialCode: '91', countryCode: 'in' });
  const [postVerify, setPostVerify] = useState(false);
  const enterDetailsBtnRef = useRef(null);
  const [verifyError, setVerifyError] = useState('');
  const [loginCount, setLoginCount] = useState(() => {
    try { return parseInt(localStorage.getItem('LOGIN_COUNT') || '0', 10) || 0; } catch { return 0; }
  });
  // Explore info dialog state (after clicking Explore Playground)
  const [showExploreInfo, setShowExploreInfo] = useState(false);
  // Explore attempt limit dialog
  const [showLimitDialog, setShowLimitDialog] = useState(false);

  // Helpers to manage Explore attempts per verified phone
  const getExploreAttemptKey = () => {
    try {
      const cc = localStorage.getItem('PRESIGN_CC') || '';
      const pn = localStorage.getItem('PRESIGN_PHONE') || '';
      const key = `EXPLORE_ATTEMPTS_${cc}${pn}`;
      return key;
    } catch { return 'EXPLORE_ATTEMPTS_'; }
  };
  const getExploreAttempts = () => {
    try { return parseInt(localStorage.getItem(getExploreAttemptKey()) || '0', 10) || 0; } catch { return 0; }
  };
  const incExploreAttempts = () => {
    try {
      const key = getExploreAttemptKey();
      const next = (parseInt(localStorage.getItem(key) || '0', 10) || 0) + 1;
      localStorage.setItem(key, String(next));
      return next;
    } catch { return 0; }
  };

  // Manage dialog as its own history session so Back closes it
  const sessionPushedRef = useRef(false);
  const closedByBackRef = useRef(false);
  const stepPushCountRef = useRef(0); // how many extra states we pushed for steps
  const popHandlerRef = useRef(null);
  const prevSentRef = useRef(false);
  const prevPostVerifyRef = useRef(false);

  useEffect(() => {
    const getCurrentStep = () => (postVerify ? 3 : sent ? 2 : 1);
    const handlePopState = (e) => {
      const state = e?.state || {};
      const targetStep = state && state.presignSession ? (state.step || 1) : null;
      const currentStep = getCurrentStep();

      if (targetStep !== null) {
        // Determine direction by comparing steps
        if (targetStep > currentStep) {
          // Block all forward navigation within modal (steps 1-3)
          try { window.history.go(-1); } catch {}
          return;
        }
        if (targetStep < currentStep) {
          // Back navigation
          if (targetStep === 2) {
            // From 3 -> 2
            if (!sent) setSent(true);
            setPostVerify(false);
            return;
          }
          if (targetStep === 1) {
            // From 2 -> 1
            setSent(false);
            setOtp(''.padEnd(4, ''));
            setVerifyError('');
            setPostVerify(false);
            return;
          }
        }
        // targetStep === currentStep: no-op
        return;
      }

      // No presign state: treat as close
      closedByBackRef.current = true;
      if (typeof onClose === 'function') onClose();
    };
    if (open) {
      try { window.history.pushState({ presignSession: true, step: 1 }, '', window.location.href); } catch {}
      sessionPushedRef.current = true;
      popHandlerRef.current = handlePopState;
      window.addEventListener('popstate', popHandlerRef.current);
      // If a return-step was requested (e.g., from Signup/Playground), restore that step
      try {
        const stepStr = sessionStorage.getItem('openPreSignStep');
        if (stepStr === '3') {
          if (!sent) setSent(true);
          setPostVerify(true);
        }
        // If Explore Info (Smartjournal) should be shown, trigger it now
        const wantExploreInfo = sessionStorage.getItem('openPreSignShowExploreInfo') === '1';
        if (wantExploreInfo) {
          if (!sent) setSent(true);
          setPostVerify(true);
          setShowExploreInfo(true);
        }
        sessionStorage.removeItem('openPreSignStep');
        sessionStorage.removeItem('openPreSignShowExploreInfo');
      } catch {}
    }
    return () => {
      if (popHandlerRef.current) window.removeEventListener('popstate', popHandlerRef.current);
    };
  }, [open, onClose, sent, postVerify]);

  // When advancing steps, push a history state so Back navigates within dialog
  useEffect(() => {
    // Detect transition 1 -> 2
    if (open && !prevSentRef.current && sent) {
      try { window.history.pushState({ presignSession: true, step: 2 }, '', window.location.href); stepPushCountRef.current += 1; } catch {}
    }
    // Detect transition 2 -> 3
    if (open && !prevPostVerifyRef.current && postVerify) {
      try { window.history.pushState({ presignSession: true, step: 3 }, '', window.location.href); stepPushCountRef.current += 1; } catch {}
    }
    prevSentRef.current = sent;
    prevPostVerifyRef.current = postVerify;
  }, [open, sent, postVerify]);

  // If dialog closed via UI (not by Back), pop all pushed states to keep history clean
  useEffect(() => {
    if (!open && sessionPushedRef.current) {
      if (!closedByBackRef.current) {
        const steps = stepPushCountRef.current + 1; // step states + initial open state
        try { window.history.go(-steps); } catch {}
      }
      sessionPushedRef.current = false;
      closedByBackRef.current = false;
      stepPushCountRef.current = 0;
      prevSentRef.current = false;
      prevPostVerifyRef.current = false;
    }
  }, [open]);

  // GA: dialog open/close
  useEffect(() => {
    try {
      if (open) ReactGA.event({ category: 'PreSign', action: 'presign_open' });
    } catch {}
  }, [open]);

  const wrappedOnClose = (...args) => {
    try { ReactGA.event({ category: 'PreSign', action: 'presign_close' }); } catch {}
    if (typeof onClose === 'function') onClose(...args);
  };

  // History handling for Explore Info sub-dialog
  useEffect(() => {
    const handlePopState = () => {
      setShowExploreInfo(false);
    };
    if (showExploreInfo) {
      try { window.history.pushState({ presignExploreInfo: true }, '', window.location.href); } catch {}
      window.addEventListener('popstate', handlePopState);
    }
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [showExploreInfo]);

  useEffect(() => {
    if (!open) {
      setEmail('');
      setEmailError('');
      setOtp(''.padEnd(4, ''));
      setTerms(false);
      setSending(false);
      setVerifying(false);
      setSent(false);
      setShowSuccess(false);
      setResendIn(0);
      setVerifyError('');
    }
  }, [open]);

  // Basic mobile number validator: require 9 or 10 digits in the NATIONAL number (excluding country dial code)
  // This supports both Indian (10 digits) and UAE (9 digits) phone numbers
  const isValidPhone = useMemo(() => {
    const digits = (email || '').replace(/\D/g, '');
    const dialLen = phoneCountry?.dialCode ? String(phoneCountry.dialCode).replace(/\D/g, '').length : 0;
    const nationalLen = Math.max(0, digits.length - dialLen);
    return nationalLen === 9 || nationalLen === 10;
  }, [email, phoneCountry]);
  const canSend = useMemo(() => isValidPhone && !sending, [isValidPhone, sending]);
  const canVerify = useMemo(() => sent && terms && otp.replace(/\D/g, '').length === 4 && !verifying, [sent, terms, otp, verifying]);

  const handleSendOtp = async () => {
    try { ReactGA.event({ category: 'PreSign', action: 'send_otp_click' }); } catch {}
    const valid = isValidPhone;
    if (!valid) {
      setEmailError('Please enter a valid mobile number');
      return;
    }
    setEmailError('');
    setSending(true);
    try {
      const digits = (email || '').replace(/\D/g, '');
      const dial = phoneCountry?.dialCode ? String(phoneCountry.dialCode).replace(/\D/g, '') : '91';
      const ccWithPlus = `+${dial}`;
      let national = digits.startsWith(dial) ? digits.slice(dial.length) : digits;
      
      // Handle UAE phone numbers - add leading zero if needed for backend compatibility
      // TODO: Backend should be updated to accept 9-digit UAE phone numbers natively
      // This is a temporary workaround until backend validation is updated
      if (ccWithPlus === '+971' && national.length === 9) {
        national = '0' + national;
      }
      
      const payload = { cc: ccWithPlus, number: national, role };
      console.debug('Request OTP payload', payload);
      const { data } = await axios.post(REQUEST_OTP_URL, payload, { headers: { 'Content-Type': 'application/json', Accept: 'application/json' } });
      if (data?.success) {
        try { ReactGA.event({ category: 'PreSign', action: 'send_otp_success' }); } catch {}
        setSent(true);
        setResendIn(30);
      } else {
        setEmailError(data?.message || 'Failed to send OTP. Please try again.');
        try { ReactGA.event({ category: 'PreSign', action: 'send_otp_error', label: data?.message || '' }); } catch {}
      }
    } catch (err) {
      console.error('OTP request failed', err?.response?.data || err?.message || err);
      setEmailError(err?.response?.data?.message || 'Failed to send OTP. Please try again.');
      try { ReactGA.event({ category: 'PreSign', action: 'send_otp_error', label: err?.message || 'network' }); } catch {}
    } finally {
      setSending(false);
    }
  };

  const handleVerify = async () => {
    try { ReactGA.event({ category: 'PreSign', action: 'verify_click' }); } catch {}
    if (!canVerify) return;
    setVerifying(true);
    setVerifyError('');
    
    // Check for role switch attempt BEFORE making API call
    const previousRole = localStorage.getItem('PRESIGN_ROLE');
    const currentRole = role;
    
    // If user is attempting to switch roles, set flags for signup page
    if (previousRole && previousRole !== currentRole) {
      localStorage.setItem('ROLE_SWITCH_DETECTED', '1');
      localStorage.setItem('PREVIOUS_ROLE_FOR_SWITCH', previousRole);
      try { ReactGA.event({ category: 'PreSign', action: 'role_switch_attempt', label: `${previousRole}->${currentRole}` }); } catch {}
    }
    
    try {
      const dial = phoneCountry?.dialCode ? String(phoneCountry.dialCode).replace(/\D/g, '') : '91';
      const ccWithPlus = `+${dial}`;
      const digitsPhone = (email || '').replace(/\D/g, '');
      let national = digitsPhone.startsWith(dial) ? digitsPhone.slice(dial.length) : digitsPhone;
      
      // Handle UAE phone numbers - add leading zero if needed for backend compatibility
      // TODO: Backend should be updated to accept 9-digit UAE phone numbers natively
      // This is a temporary workaround until backend validation is updated
      if (ccWithPlus === '+971' && national.length === 9) {
        national = '0' + national;
      }
      
      const otpDigits = otp.replace(/\D/g, '');

      const payload = { cc: ccWithPlus, number: national, otp: otpDigits };
      console.debug('Verify OTP payload', payload);
      const { data } = await axios.post(VERIFY_OTP_URL, payload, { headers: { 'Content-Type': 'application/json', Accept: 'application/json' } });
      if (!data?.success) {
        setVerifyError(data?.message || 'Invalid or expired OTP. Please try again.');
        setVerifying(false);
        try { ReactGA.event({ category: 'PreSign', action: 'verify_error', label: data?.message || '' }); } catch {}
        return;
      }

      // Save minimal values from response. Do NOT authenticate here.
      try {
        // Intentionally DO NOT set BQS_TOKEN or BQS_ROLE here to avoid switching to coach environment.
        if (data?.role) {
          localStorage.setItem('PRESIGN_ROLE', data.role);
        }
        if (typeof data?.loginCount === 'number') {
          localStorage.setItem('LOGIN_COUNT', String(data.loginCount));
          setLoginCount(Number(data.loginCount));
        }
        if (data?.number) localStorage.setItem('PRESIGN_PHONE', String(data.number));
        localStorage.setItem('PRESIGN_CC', ccWithPlus);
        // Reset trial chat state if this is a NEW verified number
        try {
          const newKey = `${ccWithPlus}${national}`;
          const prevKey = sessionStorage.getItem('PG_TRIAL_PHONE_KEY') || '';
          if (newKey && newKey !== prevKey) {
            sessionStorage.setItem('PG_TRIAL_ASK_COUNT', '0');
            sessionStorage.setItem('PG_TRIAL_PHONE_KEY', newKey);
          }
        } catch {}
      } catch {}

      setShowSuccess(true);
      try { ReactGA.event({ category: 'PreSign', action: 'verify_success' }); } catch {}
      setTimeout(() => {
        setShowSuccess(false);
        // Ensure fallbacks if response omitted some fields
        try {
          if (!localStorage.getItem('PRESIGN_ROLE')) localStorage.setItem('PRESIGN_ROLE', role);
          if (!localStorage.getItem('PRESIGN_PHONE') && national) localStorage.setItem('PRESIGN_PHONE', national);
        } catch {}
        setPostVerify(true); // Show post-verify options
      }, 1200);
    } catch (err) {
      console.error('OTP verification failed', err?.response?.data || err?.message || err);
      setVerifyError(err?.response?.data?.message || 'Invalid or expired OTP. Please try again.');
      try { ReactGA.event({ category: 'PreSign', action: 'verify_error', label: err?.message || 'network' }); } catch {}
    } finally {
      setVerifying(false);
    }
  };

  // Resend countdown
  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setInterval(() => setResendIn((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, [resendIn]);

  // Focus primary action when post-verify screen shows
  useEffect(() => {
    if (postVerify) {
      setTimeout(() => enterDetailsBtnRef.current?.focus(), 50);
    }
  }, [postVerify]);

  // Auto-verify removed; user will click Verify & Continue

  const handleKeyDownDialog = (e) => {
    if (e.key === 'Enter') {
      if (!sent && canSend && resendIn === 0) handleSendOtp();
      else if (canVerify) handleVerify();
    }
  };

  return (
    <>
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="sm"
      TransitionComponent={Grow}
      keepMounted
      PaperProps={{
        sx: {
          borderRadius: 3,
          overflow: 'hidden',
          background:
            'radial-gradient(1200px 500px at 10% -10%, rgba(0,177,64,0.10) 0%, rgba(0,177,64,0.00) 60%),\
             radial-gradient(1200px 500px at 110% 110%, rgba(0,177,64,0.10) 0%, rgba(0,177,64,0.00) 60%),\
             linear-gradient(180deg, #ffffff 0%, #f7fff9 100%)',
          border: '1px solid rgba(0,177,64,0.14)',
          maxWidth: 560,
          width: '100%'
        }
      }}
      BackdropProps={{
        sx: {
          background: 'rgba(255, 255, 255, 0.72)',
          backdropFilter: 'blur(8px)'
        }
      }}
    >
      <Box sx={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', px: 2, pt: 1.75 }}>
        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          {/* Early Access badge removed */}
          <Box sx={{ fontSize: 30, fontWeight: 500, color: '#0a3d2a', letterSpacing: 0.2, mt: 0.5 }}>EXPLORE!</Box>
          <Divider sx={{ width: '100%', my: 1, borderColor: '#6c8277' }} />
        </Box>
        <IconButton onClick={wrappedOnClose} sx={{ color: '#243d33', position: 'absolute', right: 8, top: 8 }}>
          <CloseIcon />
        </IconButton>
      </Box>
      <DialogContent sx={{ pt: 1.25, pb: 2, px: 2 }} onKeyDown={handleKeyDownDialog}>
        {/* 1. Title is in header */}
        {/* 2. Role selection (step 1 only). Step 2 shows static summary */}
        {!sent && (
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1.2, mb: 1 }}>
            <Box sx={{color: '#0a3d2a', mr: 0.5, fontSize: 14, fontWeight: 800 }}>Register As:</Box>
            {[
              { key: 'player', label: 'Player' },
              { key: 'coach', label: 'Coach' },
              { key: 'organization', label: 'Organization' }
            ].map(opt => (
              <Button
                key={opt.key}
                size="small"
                variant={role === opt.key ? 'contained' : 'outlined'}
                onClick={() => { try { if (role !== opt.key) ReactGA.event({ category: 'PreSign', action: 'role_change', label: opt.key }); } catch {} setRole(opt.key) }}
                color="success"
                disabled={sent}
                sx={{
                  textTransform: 'none',
                  fontWeight: 800,
                  borderRadius: 999,
                  px: 1.25,
                  py: 0.35,
                  minWidth: 0,
                  backgroundImage: role === opt.key ? 'linear-gradient(135deg,#026B33)' : 'none',
                  borderColor: role === opt.key ? 'transparent' : 'rgba(0,0,0,0.15)',
                  color: role === opt.key ? '#fff' : '#264339',
                  fontSize: 13,
                  ...(role === opt.key
                    ? { '&:hover': { backgroundImage: 'linear-gradient(135deg,#026B33)' } }
                    : { '&:hover': { borderColor: '#026B33', color: '#026B33', backgroundColor: 'rgba(2,107,51,0.06)' } }),
                  '&.Mui-disabled': {
                    backgroundImage: role === opt.key ? 'linear-gradient(135deg,#026B33)' : 'none',
                    borderColor: role === opt.key ? 'transparent' : 'rgba(0,0,0,0.15)',
                    color: role === opt.key ? '#fff' : '#264339',
                    opacity: 1,
                    cursor: 'not-allowed'
                  }
                }}
              >
                {opt.label}
              </Button>
            ))}
          </Box>
        )}
        {sent && !postVerify && (
          <Box sx={{ display:'flex', alignItems:'center', justifyContent:'center', gap: 0.75, mb: 1 }}>
            <Box sx={{ color:'#0a3d2a', fontSize:14, fontWeight:800 }}>Registering as:</Box>
            <Box sx={{ color:'#016a33', fontSize:14, fontWeight:900, px:1, py:0.25, borderRadius:999, bgcolor:'rgba(2,107,51,0.08)', border:'1px solid rgba(2,107,51,0.25)' }}>
              {role.charAt(0).toUpperCase() + role.slice(1)}
            </Box>
          </Box>
        )}

        {/* 3. Intro copy (dynamic) */}
        { !sent ? (
          <>
            <Box sx={{ textAlign: 'center', color: '#2a473c', fontSize: 18, mb: 0.2, marginTop: 3.5  }}>
              Enter your mobile number to get started
            </Box>
            <Box sx={{ textAlign: 'center', color: '#70877c', fontSize: 14, mb: 3.25 }}>
              We’ll send a one‑time code. We never share your number.
            </Box>
          </>
        ) : sent && !postVerify ? (
          <Box sx={{ textAlign: 'center', color: '#5a6d65', fontSize: 12, mt: 3.5, mb: 1 }}>
            OTP has been sent to (+{email}).{' '}
            <Button
              variant="text"
              size="small"
              onClick={() => { setSent(false); setOtp(''.padEnd(4, '')); }}
              sx={{ textTransform: 'none', fontWeight: 600, color: '#026B33', p: 0.5, minWidth: 'auto', lineHeight: 1 }}
            >
              Edit
            </Button>
          </Box>
        ) : null }

        {/* 4. Email ID (hidden after Send OTP) */}
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
          {!sent && (
            <Box>
              <Box component="label" sx={{ display: 'block', mb: 0.5, fontWeight: 700, color: '#61756c', fontSize: 14.5 }}>
                Mobile phone
              </Box>
              <PhoneInput
                country={phoneCountry?.countryCode || 'in'}
                value={email}
                onChange={(value, country) => {
                  setEmail(value);
                  setPhoneCountry(country);
                  if (emailError) setEmailError('');
                }}
                enableSearch
                inputProps={{
                  name: 'phone',
                  required: true,
                  autoComplete: 'tel',
                  'aria-label': 'Mobile phone number'
                }}
                placeholder="Enter your mobile number"
                containerStyle={{ width: '100%' }}
                inputStyle={{ width: '100%', height: 48, borderRadius: 10, fontSize: 16 }}
                buttonStyle={{ borderTopLeftRadius: 10, borderBottomLeftRadius: 10 }}
              />
              {Boolean(emailError) && (
                <Box sx={{ color: '#d32f2f', fontSize: 12, mt: 0.5 }}>{emailError}</Box>
              )}
            </Box>
          )}

          {/* Consent checkbox (only before OTP is sent) */}
          {!sent && (
            <FormControlLabel
              control={<Checkbox size="small" checked={terms} onChange={(e) => setTerms(e.target.checked)} sx={{ color: '#7c8a83', '&.Mui-checked': { color: '#0a8f4a' } }} />}
              label={
                <span style={{ color: '#2f4f3e' }}>
                  By signing up, you are accepting our{' '}
                  <Link to="/term_service" style={{ color: '#0a8f4a', fontWeight: 700 }}>Terms</Link>
                  {' '}and{' '}
                  <Link to="/privacy_policy" style={{ color: '#0a8f4a', fontWeight: 700 }}>Conditions</Link>.
                </span>
              }
              sx={{
                alignItems: 'flex-start',
                mt: 0,
                mb: 0.5,
                '& .MuiFormControlLabel-label': {
                  fontSize: 13.5,
                  lineHeight: 1.35,
                  color: '#2f4f3e'
                },
                '& .MuiCheckbox-root': {
                  paddingTop: 0.25,
                  paddingBottom: 0.25,
                  mr: 1,
                  ml: 2.5
                }
              }}
            />
          )}

          {/* 5. Send OTP (hidden after sent) */}
          {!sent && (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, marginBottom: 0.25 }}>
              <Button
                variant="contained"
                color="success"
                onClick={handleSendOtp}
                disabled={!canSend || resendIn > 0 || !terms}
                fullWidth
                sx={{
                  textTransform: 'none',
                  fontWeight: 900,
                  borderRadius: 2,
                  py: 0.9,
                  fontSize: 16,
                  backgroundImage: 'linear-gradient(135deg,#026B33)',
                  '&:hover': { backgroundImage: 'linear-gradient(135deg, #005a00, #00a23a)' },
                  '&:active': { backgroundImage: 'linear-gradient(135deg, #005a00, #00a23a)' },
                  '&.Mui-focusVisible': { backgroundImage: 'linear-gradient(135deg, #005a00, #00a23a)' },
                  '&.Mui-disabled': {
                    backgroundImage: 'none',
                    backgroundColor: '#c9d2cf',
                    color: '#ffffff',
                    boxShadow: 'none'
                  }
                }}
              >
                {sending ? 'Sending…' : 'Send OTP'}
              </Button>
            </Box>
          )}

          {/* 6. OTP */}
          {sent && !postVerify && (
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', mt: 1 }}>
              <OtpInputs length={4} value={otp} setValue={setOtp} disabled={!sent} />
            </Box>
          )}
          {sent && !postVerify && verifyError && (
            <Box sx={{ textAlign: 'center', color: '#c62828', fontSize: 12, mt: 0.75 }}>{verifyError}</Box>
          )}
          {sent && !postVerify && (
            <>
              <Box sx={{ textAlign: 'center', color: '#5a6d65', fontSize: 14, marginTop:1 }}>
                Didn’t get a code?
                <Button variant="text" size="small" onClick={handleSendOtp} disabled={resendIn > 0} sx={{ ml: 0.5, textTransform: 'none', fontWeight: 600 , color: '#026B33', px: 0.5, py: 0, minWidth: 'auto', lineHeight: 1 }}>
                  {resendIn > 0 ? `Resend in ${resendIn}s` : 'Resend' }
                </Button>
              </Box>
              {/* Primary action moves here after OTP is sent */}
              <Button
                variant="contained"
                color="success"
                onClick={handleVerify}
                disabled={!canVerify}
                sx={{
                  mt: 0.5,
                  textTransform: 'none',
                  fontWeight: 900,
                  borderRadius: 2,
                  py: 0.9,
                  backgroundImage: 'linear-gradient(135deg,#026B33)',
                  '&:hover': { backgroundImage: 'linear-gradient(135deg, #005a00, #00a23a)' },
                  '&:active': { backgroundImage: 'linear-gradient(135deg, #005a00, #00a23a)' },
                  '&.Mui-focusVisible': { backgroundImage: 'linear-gradient(135deg, #005a00, #00a23a)' },
                  '&.Mui-disabled': {
                    backgroundImage: 'none',
                    backgroundColor: '#c9d2cf',
                    color: '#ffffff',
                    boxShadow: 'none'
                  }
                }}
              >
                {verifying ? 'Verifying…' : 'Verify & Continue'}
              </Button>
            </>
          )}

          {/* Post-verify options */}
          {postVerify && (
            <>
              <Divider sx={{ my: 1.25 }} />
              <Box sx={{ textAlign: 'center', mb: 1 }}>
                <Box sx={{ fontSize: 20, fontWeight: 800, color: '#0a3d2a' }}>{loginCount > 1 ? 'Welcome Back! What would you like to do?' : 'You’re in! What would you like to do?'}</Box>
                <Box sx={{ fontSize: 14, color: '#6b8478' }}>Choose an option to continue</Box>
              </Box>
              <Box sx={{ display: 'flex', flexDirection: 'row', gap: 1 }}>
                <Button
                  variant="outlined"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    // Navigate to Explore Products page
                    try { ReactGA.event({ category: 'PreSign', action: 'explore_products_click' }); } catch {}
                    if (typeof onClose === 'function') onClose();
                    navigate('/explore');
                  }}
                  sx={{
                    flex: 1,
                    textTransform: 'none',
                    fontWeight: 800,
                    borderRadius: 2,
                    color: '#026B33',
                    borderColor: '#026B33',
                    bgcolor: '#eef2f1',
                    minHeight: 50,
                    fontSize: 14,
                    '&:hover': { borderColor: '#026B33', backgroundColor: 'rgba(2,107,51,0.06)' }
                  }}
                >
                  <PlayCircleOutlineRoundedIcon sx={{ mr: 1 }} /> Explore Our Products
                </Button>
                <Button
                  variant="contained"
                  color="success"
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    try { localStorage.setItem('SIGNUP_PENDING', '1'); } catch {}
                    // Force-close any login dialog and the current PreSign dialog
                    try { dispatch(setIsLoginDialog(false)); } catch {}
                    try { ReactGA.event({ category: 'PreSign', action: 'presign_signup_click' }); } catch {}
                    if (typeof onClose === 'function') onClose();
                    // Mark that Back should reopen PreSign at step 3
                    try {
                      sessionStorage.setItem('openPreSignOnReturn', '1');
                      sessionStorage.setItem('openPreSignStep', '3');
                      sessionStorage.setItem('fromPreSignNav', '1');
                    } catch {}
                    navigate('/signup');
                  }}
                  ref={enterDetailsBtnRef}
                  sx={{
                    flex: 1,
                    textTransform: 'none',
                    fontWeight: 900,
                    borderRadius: 2,
                    py: 0.9,
                    fontSize: 16,
                    backgroundColor: '#026B33',
                    minHeight: 50,
                    boxShadow: 'none',
                    '&:hover': { backgroundColor: '#026B33' },
                    '&:active': { backgroundColor: '#026B33' },
                    '&.Mui-focusVisible': { backgroundColor: '#026B33' }
                  }}
                >
                  <AssignmentIndRoundedIcon sx={{ mr: 1 }} /> Sign Up
                </Button>
              </Box>
            </>
          )}

          {/* 7-10. Social sign-in temporarily disabled */}
          {false && (
            <>
              <Divider sx={{ my: 0 }}><span style={{ color:'#6c8277', fontSize:12, fontWeight:700 }}>OR</span></Divider>
              <Button variant="outlined" fullWidth startIcon={<GoogleIcon />} sx={{ textTransform:'none', fontWeight:500, borderRadius:2, color: '#000000', borderColor: '#000000', '&:hover': { color: '#026B33', borderColor: '#026B33', backgroundColor: 'rgba(2,107,51,0.06)' } }} onClick={() => console.log('Google OAuth')}>
                Continue with Google
              </Button>
              <Button variant="outlined" fullWidth startIcon={<MicrosoftIcon />} sx={{ textTransform:'none', fontWeight:500, borderRadius:2, mt: 0.75, color: '#000000', borderColor: '#000000', '&:hover': { color: '#026B33', borderColor: '#026B33', backgroundColor: 'rgba(2,107,51,0.06)' } }} onClick={() => console.log('Microsoft OAuth')}>
                Continue with Microsoft
              </Button>
              <Button variant="outlined" fullWidth startIcon={<AppleIcon />} sx={{ textTransform:'none', fontWeight:500, borderRadius:2, mt: 0.75, color: '#000000', borderColor: '#000000', mb: 1, '&:hover': { color: '#026B33', borderColor: '#026B33', backgroundColor: 'rgba(2,107,51,0.06)' } }} onClick={() => console.log('Apple OAuth')}>
                Continue with Apple
              </Button>
            </>
          )}

          {/* Consent and manual verify removed; auto-verify will trigger once OTP is filled */}

          {/* 13. Already have an account? (hidden after verification) */}
          {!postVerify && (
            <Box sx={{ mt: 0, textAlign: 'center', fontSize: 14, color: '#2a473c' }}>
              Already have an account?
              <Button variant="text" size="small" onClick={handleOpenSignIn} sx={{ ml: 0.5, textTransform: 'none', fontWeight: 800, color: '#007a35' }}>
                Sign in
              </Button>
            </Box>
          )}

          {showSuccess && (
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1, color: '#0a3d2a', fontWeight: 800, mt: 1.5 }}>
              <CheckCircleRoundedIcon sx={{ color: '#00b140' }} /> Verified!
            </Box>
          )}
        </Box>
      </DialogContent>
    </Dialog>
    {/* Explore Info Dialog */}
    <Dialog open={showExploreInfo} onClose={() => {
      setShowExploreInfo(false);
      // Pop the temporary history state if present
      try { if (window.history.state && window.history.state.presignExploreInfo) window.history.back(); } catch {}
      // Close the parent PreSignDialog to reveal previous screen
      if (typeof onClose === 'function') onClose();
    }} fullWidth maxWidth="sm" TransitionComponent={Grow}
      PaperProps={{ sx: { borderRadius: 5, overflow: 'hidden', background: 'linear-gradient(180deg,#ffffff 0%, #f6fff9 100%)', border: '1px solid rgba(0,177,64,0.14)', boxShadow:'0 30px 80px rgba(0,0,0,0.28)' } }}
      BackdropProps={{ sx: { background: 'rgba(0,0,0,0.50)', backdropFilter: 'blur(10px)' } }}
    >
      <Box sx={{ position:'relative', px:2.5, pt:2.5 }}>
        <IconButton onClick={() => {
          setShowExploreInfo(false);
          try { if (window.history.state && window.history.state.presignExploreInfo) window.history.back(); } catch {}
          if (typeof onClose === 'function') onClose();
        }} sx={{ position:'absolute', right:8, top:8, color:'#1d3a2f' }}>
          <CloseIcon />
        </IconButton>
        <Box sx={{ textAlign:'left' }}>
          <Box sx={{ fontSize:28, fontWeight:900, letterSpacing:0.2, color:'#0c5f35',textAlign: 'center' }}>Match Insights</Box>
          <Box sx={{ mt:0.5, fontSize:13.5, color:'#5c746a', textAlign:'center', fontWeight:500 }}>
            An AI‑powered, cloud‑based personal journal for athletes
          </Box>
        </Box>
        <Box sx={{ mt:1.25, mb:1.5, height:1, background:'linear-gradient(90deg, rgba(2,107,51,0.35), rgba(2,107,51,0.10) 50%, rgba(2,107,51,0.00))', borderRadius:1 }} />
      </Box>
      <DialogContent sx={{ pb:2.75, px:2.5 }}>
        <Box sx={{ color:'#2a473c', fontSize:17, lineHeight:1.7, mb:1.25 ,fontWeight:700,textAlign:'center'}}>
          Dive into the playground to experience how our AI analyzes match videos and explore features:
        </Box>
        <Box sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', md: '1fr 1fr 1fr' },
          gap: 2,
        }}>
          {[
            { src: '/playground/sample/heatmap.png', title: 'Heatmap' },
            { src: '/playground/sample/tracking.png', title: 'Tracking' },
            { src: '/playground/sample/occupancy.png', title: 'Occupancy' },
          ].map((card, idx) => (
            <Box key={idx} sx={{
              borderRadius: 3,
              px: 2,
              py: 2,
              background: 'linear-gradient(180deg, #ffffff, #f7fbf9)',
              border: '1px solid rgba(0,0,0,0.08)',
              boxShadow: '0 14px 32px rgba(0,0,0,0.10)',
              transition: 'transform 220ms ease, box-shadow 220ms ease',
              '&:hover': { transform: 'translateY(-4px)', boxShadow: '0 22px 44px rgba(0,0,0,0.12)' },
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center'
            }}>
              {/* Framed tall image */}
              <Box sx={{
                width: '82%',
                maxWidth: 260,
                borderRadius: 2,
                p: 1.2,
                background: '#eaf4ef',
                border: '1px solid rgba(2,107,51,0.35)',
                boxShadow: 'inset 0 0 0 2px rgba(2,107,51,0.12)'
              }}>
                <Box sx={{ position: 'relative', width: '100%', pt: '170%', borderRadius: 1.5, overflow: 'hidden', background: 'linear-gradient(180deg,#0b6a35 0%, #09532a 100%)' }}>
                  <Box component="img" src={card.src} alt={card.title} sx={{
                    position: 'absolute', inset: 0,
                    width: '100%', height: '100%', objectFit: 'cover'
                  }} />
                </Box>
              </Box>
              {/* Pill label */}
              <Box sx={{
                mt: 1.25,
                px: 2,
                py: 0.6,
                borderRadius: 999,
                background: '#ffffff',
                border: '1px solid rgba(0,0,0,0.10)',
                boxShadow: '0 6px 16px rgba(0,0,0,0.08)',
                fontWeight: 600,
                color: '#0a3d2a',
                fontSize: 11.5,
              }}>
                {card.title}
              </Box>
            </Box>
          ))}
        </Box>
        <Box sx={{ display:'flex', justifyContent:'center' }}>
          <Button variant="contained" color="success" onClick={() => {
            // Enforce 5-entry limit to Playground via Explore flow
            try {
              const current = getExploreAttempts();
              if ((current || 0) >= 5) {
                setShowLimitDialog(true);
                return;
              }
            } catch {}

            try {
              sessionStorage.setItem('openPreSignOnReturn','1');
              sessionStorage.setItem('openPreSignStep','3');
              sessionStorage.setItem('PG_TRIAL_MODE','1');
              sessionStorage.setItem('PG_TRIAL_START', String(Date.now()));
              // Do NOT reset PG_TRIAL_ASK_COUNT here; preserve existing count to respect trial limits
              // Tag the current verified phone for per-number scoping
              try {
                const digits = (email || '').replace(/\D/g, '');
                const dial = phoneCountry?.dialCode ? String(phoneCountry.dialCode).replace(/\D/g, '') : '91';
                const ccWithPlusBtn = `+${dial}`;
                const nationalBtn = digits.startsWith(dial) ? digits.slice(dial.length) : digits;
                if (nationalBtn) sessionStorage.setItem('PG_TRIAL_PHONE_KEY', `${ccWithPlusBtn}${nationalBtn}`);
              } catch {}
              // Only force-randomize if there is no previously selected video
              try {
                const savedSel = localStorage.getItem('PLAYGROUND_SELECTED_VIDEO');
                if (!savedSel || savedSel === 'none') {
                  sessionStorage.setItem('PG_TRIAL_FORCE_RANDOM','1');
                } else {
                  sessionStorage.removeItem('PG_TRIAL_FORCE_RANDOM');
                }
              } catch {}
            } catch {}
            // Count this Explore start against the limit (after passing check)
            incExploreAttempts();
            if (typeof onClose === 'function') onClose();
            setShowExploreInfo(false);
            navigate('/playground');
          }} sx={{ mt:2.25, textTransform:'none', fontWeight:900, borderRadius:999, px:3.25, py:1.1, backgroundImage: 'linear-gradient(135deg,#026B33,#00b140)', boxShadow:'0 14px 30px rgba(0,177,64,0.28)', '&:hover': { backgroundImage: 'linear-gradient(135deg,#026B33,#00923a)' } }}>
            Explore Now
          </Button>
        </Box>
      </DialogContent>
    </Dialog>
    {/* Explore Limit Dialog */}
    <Dialog
      open={showLimitDialog}
      onClose={() => setShowLimitDialog(false)}
      fullWidth
      maxWidth="sm"
      TransitionComponent={Grow}
      PaperProps={{ sx: { borderRadius: 3, overflow: 'hidden', background: 'linear-gradient(180deg,#ffffff,#f7fff9)', border: '1px solid rgba(0,177,64,0.14)' } }}
      BackdropProps={{ sx: { background: 'rgba(0,0,0,0.45)', backdropFilter: 'blur(8px)' } }}
    >
      <DialogContent sx={{ p: 0 }}>
        <Box sx={{ p: 2 }}>
          <Box sx={{ display:'flex', alignItems:'center', gap:1.25, px:1.5, py:0.75, mx:'auto', mb:1, width:'fit-content', borderRadius:999, bgcolor:'rgba(0,177,64,0.08)', border:'1px solid rgba(0,177,64,0.25)', color:'#026B33', fontWeight:800 }}>
            <Box component="img" src="/playground/shuttle.png" alt="Shuttlecock" sx={{ width:20, height:20 }} />
            <span>SmartJournal Trial</span>
          </Box>
          <Box sx={{ textAlign:'center' }}>
            <Box sx={{ fontSize:22, fontWeight:900, color:'#0a3d2a' }}>Reached Limit</Box>
            <Box sx={{ color:'#2a473c', mt:0.5 }}>You have used 5 trial visits. Please Sign Up to explore more.</Box>
          </Box>
          <Divider sx={{ my:1.25 }} />
          <Box sx={{ display:'flex', gap:1, justifyContent:'center', pb:0.5 }}>
            <Button onClick={() => setShowLimitDialog(false)} sx={{ textTransform:'none', fontWeight:800, color:'#026B33' }}>Back</Button>
            <Button
              variant="contained"
              color="success"
              onClick={() => {
                try {
                  sessionStorage.setItem('openPreSignOnReturn','1');
                  sessionStorage.setItem('openPreSignStep','3');
                } catch {}
                if (typeof onClose === 'function') onClose();
                setShowLimitDialog(false);
                navigate('/signup');
              }}
              sx={{ textTransform:'none', fontWeight:900, borderRadius:2 }}
            >
              Sign Up
            </Button>
          </Box>
        </Box>
      </DialogContent>
    </Dialog>
    </>
  );
}
