import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Dialog, DialogContent, IconButton, TextField, Box, Button, Checkbox, FormControlLabel, Divider, InputAdornment, Grow } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import MailOutlineRoundedIcon from '@mui/icons-material/MailOutlineRounded';
import LockClockRoundedIcon from '@mui/icons-material/LockClockRounded';
import validator from 'email-validator';
import { useDispatch } from 'react-redux';
import { setIsLoginDialog } from '../../redux/reducers/loginSlice';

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
          inputProps={{ maxLength: 1, inputMode: 'numeric', style: { textAlign: 'center', fontWeight: 800, letterSpacing: 1 }, autoComplete: 'one-time-code' }}
          disabled={disabled}
          size="small"
          sx={{
            width: 43,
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
    }
  }, [open]);

  const canSend = useMemo(() => validator.validate(email) && !sending, [email, sending]);
  const canVerify = useMemo(() => sent && terms && otp.replace(/\D/g, '').length === 4 && !verifying, [sent, terms, otp, verifying]);

  const handleSendOtp = async () => {
    const valid = validator.validate(email);
    if (!valid) {
      setEmailError('Please enter a valid email');
      return;
    }
    setEmailError('');
    setSending(true);
    // TODO: Call backend to send OTP to email
    setTimeout(() => {
      setSending(false);
      setSent(true);
      setResendIn(30);
    }, 900);
  };

  const handleVerify = async () => {
    if (!canVerify) return;
    setVerifying(true);
    // TODO: Call backend to verify OTP for email
    setTimeout(() => {
      setVerifying(false);
      setShowSuccess(true);
      setTimeout(() => {
        setShowSuccess(false);
        try { localStorage.setItem('PRESIGN_ROLE', role); } catch {}
        onSuccess?.(email);
        onClose?.();
      }, 1200);
    }, 900);
  };

  // Resend countdown
  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setInterval(() => setResendIn((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, [resendIn]);

  // Auto-verify removed; user will click Verify & Continue

  const handleKeyDownDialog = (e) => {
    if (e.key === 'Enter') {
      if (!sent && canSend && resendIn === 0) handleSendOtp();
      else if (canVerify) handleVerify();
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="xs"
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
          maxWidth: 420,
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
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{
              height: 20,
              px: 0.75,
              borderRadius: 999,
              bgcolor: 'rgba(0,177,64,0.10)',
              color: '#007a35',
              fontSize: 11,
              fontWeight: 800,
              letterSpacing: 0.6,
              textTransform: 'uppercase'
            }}>Early Access</Box>
          </Box>
          <Box sx={{ fontSize: 20, fontWeight: 500, color: '#0a3d2a', letterSpacing: 0.2, mt: 0.5 }}>Pre‑Register here</Box>
          <Divider sx={{ width: '100%', my: 1, borderColor: '#6c8277' }} />
        </Box>
        <IconButton onClick={onClose} sx={{ color: '#243d33', position: 'absolute', right: 8, top: 8 }}>
          <CloseIcon />
        </IconButton>
      </Box>
      <DialogContent sx={{ pt: 1.25, pb: 2, px: 2 }} onKeyDown={handleKeyDownDialog}>
        {/* 1. Title is in header */}
        {/* 2. Role selection */}
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 0.75, mb: 1 }}>
          <Box sx={{color: '#0a3d2a', mr: 0.5, fontSize: 11.5, fontWeight: 800 }}>Register As:</Box>
          {[
            { key: 'player', label: 'Player' },
            { key: 'coach', label: 'Coach' },
            { key: 'organization', label: 'Organization' }
          ].map(opt => (
            <Button
              key={opt.key}
              size="small"
              variant={role === opt.key ? 'contained' : 'outlined'}
              onClick={() => setRole(opt.key)}
              color="success"
              disabled={sent}
              sx={{
                textTransform: 'none',
                fontWeight: 800,
                borderRadius: 999,
                px: 1,
                py: 0.15,
                minWidth: 0,
                backgroundImage: role === opt.key ? 'linear-gradient(135deg,#026B33)' : 'none',
                borderColor: role === opt.key ? 'transparent' : 'rgba(0,0,0,0.15)',
                color: role === opt.key ? '#fff' : '#264339',
                fontSize: 10.5,
                ...(role === opt.key
                  ? { '&:hover': { backgroundImage: 'linear-gradient(135deg,#026B33)' } }
                  : { '&:hover': { borderColor: '#026B33', color: '#026B33', backgroundColor: 'rgba(2,107,51,0.06)' } }),
                // Preserve visual style when disabled (after OTP sent), just block interaction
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

        {/* 3. Intro copy (dynamic) */}
        { !sent ? (
          <>
            <Box sx={{ textAlign: 'center', color: '#2a473c', fontSize: 14.5, mb: 0.2, marginTop: 3.5  }}>
              Enter your email to get started
            </Box>
            <Box sx={{ textAlign: 'center', color: '#70877c', fontSize: 11, mb: 3.25 }}>
              We’ll send a one‑time code. We never share your email.
            </Box>
          </>
        ) : (
          <Box sx={{ textAlign: 'center', color: '#5a6d65', fontSize: 12, mt: 3.5, mb: 1 }}>
            Incorrect Mail ID ({email})?{' '}
            <Button
              variant="text"
              size="small"
              onClick={() => { setSent(false); setOtp(''.padEnd(4, '')); }}
              sx={{ textTransform: 'none', fontWeight: 600, color: '#026B33', p: 0.5, minWidth: 'auto', lineHeight: 1 }}
            >
              Edit
            </Button>
          </Box>
        ) }

        {/* 4. Email ID (hidden after Send OTP) */}
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
          {!sent && (
            <TextField
              label="Email ID"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={Boolean(emailError)}
              helperText={emailError || ''}
              FormHelperTextProps={{ sx: { mt: 0.25, minHeight: 0 } }}
              placeholder="Enter your email"
              fullWidth
              size="small"
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <MailOutlineRoundedIcon sx={{ color: '#7c8a83' }} />
                  </InputAdornment>
                ),
                sx: {
                  '& .MuiOutlinedInput-notchedOutline': {
                    borderColor: 'rgba(0,0,0,0.12)'
                  },
                  '&:hover .MuiOutlinedInput-notchedOutline': {
                    borderColor: 'rgba(0,177,64,0.45)'
                  },
                  '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
                    borderColor: '#00b140',
                  },
                  borderRadius: 2,
                  bgcolor: '#fff'
                }
              }}
              InputLabelProps={{
                sx: { fontWeight: 700, color: '#61756c' }
              }}
              aria-label="Email address"
            />
          )}

          {/* Consent checkbox (only before OTP is sent) */}
          {!sent && (
            <FormControlLabel
              control={<Checkbox size="small" checked={terms} onChange={(e) => setTerms(e.target.checked)} sx={{ color: '#7c8a83', '&.Mui-checked': { color: '#0a8f4a' } }} />}
              label={
                <span style={{ color: '#2f4f3e' }}>
                  By signing up, you agree to our{' '}
                  <a href="/privacy-policy" target="_blank" rel="noreferrer" style={{ color: '#0a8f4a', fontWeight: 700 }}>Privacy Policy</a>
                  {' '}and{' '}
                  <a href="/terms" target="_blank" rel="noreferrer" style={{ color: '#0a8f4a', fontWeight: 700 }}>Terms of Service</a>.
                </span>
              }
              sx={{
                alignItems: 'flex-start',
                mt: 0,
                mb: 0.5,
                '& .MuiFormControlLabel-label': {
                  fontSize: 12,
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
                  py: 0.6,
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
          {sent && (
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', mt: 1 }}>
              <OtpInputs length={4} value={otp} setValue={setOtp} disabled={!sent} />
            </Box>
          )}
          {sent && (
            <>
              <Box sx={{ textAlign: 'center', color: '#5a6d65', fontSize: 12, marginTop:1 }}>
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
                  py: 0.6,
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

          {/* 7. OR */}
          <Divider sx={{ my: 0 }}><span style={{ color:'#6c8277', fontSize:12, fontWeight:700 }}>OR</span></Divider>

          {/* 8-10. Social buttons */}
          <Button variant="outlined" fullWidth startIcon={<GoogleIcon />} sx={{ textTransform:'none', fontWeight:500, borderRadius:2, color: '#000000', borderColor: '#000000', '&:hover': { color: '#026B33', borderColor: '#026B33', backgroundColor: 'rgba(2,107,51,0.06)' } }} onClick={() => console.log('Google OAuth')}>
            Continue with Google
          </Button>
          <Button variant="outlined" fullWidth startIcon={<MicrosoftIcon />} sx={{ textTransform:'none', fontWeight:500, borderRadius:2, mt: 0.75, color: '#000000', borderColor: '#000000', '&:hover': { color: '#026B33', borderColor: '#026B33', backgroundColor: 'rgba(2,107,51,0.06)' } }} onClick={() => console.log('Microsoft OAuth')}>
            Continue with Microsoft
          </Button>
          <Button variant="outlined" fullWidth startIcon={<AppleIcon />} sx={{ textTransform:'none', fontWeight:500, borderRadius:2, mt: 0.75, color: '#000000', borderColor: '#000000', mb: 1, '&:hover': { color: '#026B33', borderColor: '#026B33', backgroundColor: 'rgba(2,107,51,0.06)' } }} onClick={() => console.log('Apple OAuth')}>
            Continue with Apple
          </Button>

          {/* Consent and manual verify removed; auto-verify will trigger once OTP is filled */}

          {/* 13. Already have an account? */}
          <Box sx={{ mt: 0, textAlign: 'center', fontSize: 12, color: '#2a473c' }}>
            Already have an account?
            <Button variant="text" size="small" onClick={handleOpenSignIn} sx={{ ml: 0.5, textTransform: 'none', fontWeight: 800, color: '#007a35' }}>
              Sign in
            </Button>
          </Box>

          {showSuccess && (
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1, color: '#0a3d2a', fontWeight: 800, mt: 1.5 }}>
              <CheckCircleRoundedIcon sx={{ color: '#00b140' }} /> Verified!
            </Box>
          )}
        </Box>
      </DialogContent>
    </Dialog>
  );
}
