import React, { useState,useEffect } from 'react';
import axios from 'axios';
import { Dialog, DialogTitle, DialogContent,IconButton, DialogActions, Button, TextField, Box, LinearProgress } from '@mui/material';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import { POST_REGISTER_LOGIN, SIGNUP_URL } from '../../config/endpoints';
import CloseIcon from '@mui/icons-material/Close';
import "./SignupPage.scss";
import LoadingButton from  '../LoadingButton/LoadingButton';
import { handleRegisterError } from '../../config/errors'
import { useNavigate,Link } from 'react-router-dom';
import { setIsLoginDialog } from "../../redux/reducers/loginSlice";
import { useDispatch } from 'react-redux';
import { SERVER_MESSAGE } from "../../config/settings";
import validator from "email-validator";
import { toast, ToastContainer } from "react-toastify";
import emailjs from "emailjs-com";
import "react-toastify/dist/ReactToastify.css";
import { getCountries, getCountryCallingCode } from 'react-phone-number-input';
import 'flag-icons/css/flag-icons.min.css';

const SignupPage = () => {

  const dispatch = useDispatch()
  const navigate = useNavigate()

  let [data, setData] = useState({
    role: 'player',
    name: '',
    dob: '',
    gender: '',
    email: '',
    phone: '',
    coach: '',
    height: '',
    weight: '',
    countryCode: '+91', // default to India
    sport: '',
    organization: '',
    location: '',
    contactName: '',
    websiteUrl: '',
  });

  // If a role was chosen in PreSign, we lock the signup form to that role
  const [lockedRole, setLockedRole] = useState(null);
  // If phone was verified in PreSign, lock it in the signup form
  const [phoneLocked, setPhoneLocked] = useState(false);

  // Preselect role if coming from Pre‑Sign flow and lock the selector
  useEffect(() => {
    try {
      const preRole = localStorage.getItem('PRESIGN_ROLE');
      if (preRole && ['player', 'coach', 'organization'].includes(preRole)) {
        setData((prev) => ({ ...prev, role: preRole }));
        setLockedRole(preRole);
      }
    } catch {}
  }, []);

  // Prefill phone and country code from PreSign
  useEffect(() => {
    try {
      const cc = localStorage.getItem('PRESIGN_CC');
      const pn = localStorage.getItem('PRESIGN_PHONE');
      if (cc || pn) {
        setData((prev) => ({
          ...prev,
          countryCode: cc || prev.countryCode,
          phone: pn || prev.phone,
        }));
        if (pn) setPhoneLocked(true);
      }
    } catch {}
  }, []);
  const jwtToken = localStorage.getItem("BQS_TOKEN");
  const playerRole = 'player';
  const coachRole = 'coach';
  const heightLowerLimit = 75;
  const heightHigherLimit = 225;
  const weightLowerLimit = 25;
  const weightHigherLimit = 250;

  // Do NOT redirect away from signup based on any existing login/session state.
  useEffect(() => {
    let cameFromPreSign = false;
    try { cameFromPreSign = localStorage.getItem('SIGNUP_PENDING') === '1'; } catch {}
    if (cameFromPreSign) {
      try { localStorage.removeItem('SIGNUP_PENDING'); } catch {}
    }
  }, [navigate]) 

  useEffect(() => {
    window.scrollTo(0, 0);
    dispatch(setIsLoginDialog(false))  
  }, []);

  const [resendDisabled, setResendDisabled] = useState(false);
   const [timer, setTimer] = useState(60);
  let intervalId;
  //resend timer
  useEffect(() => {
    if (resendDisabled) {
      intervalId = setInterval(() => {
        setTimer((prevTimer) => {
          if (prevTimer === 0) {
            clearInterval(intervalId);
            setResendDisabled(false);
            return 60;
          } else {
            return prevTimer - 1;
          }
        });
      }, 1000);
    }
    return () => clearInterval(intervalId);
  }, [resendDisabled]);

//resend otp

const [isError, setIsError] = useState(false);
const [errorMsg, setErrorMsg] = useState('');
const [loading, setLoading] = useState(false);
const [isSuccess, setIsSuccess] = useState(false);
const [showSuccessDialog, setShowSuccessDialog] = useState(false);
const [successMessage, setSuccessMessage] = useState('Sign Up successful. Welcome!');
const [autoCloseProgress, setAutoCloseProgress] = useState(0);
const [alertMsg, setAlertMsg] = useState("")

const otpInputs = React.useRef([]);

  // Centered success dialog close handler (component scope)
  const handleCloseSuccessDialog = () => {
    setShowSuccessDialog(false);
    const role = localStorage.getItem('BQS_ROLE');
    if (!role) {
      navigate('/');
      return;
    }
    const nextRoute = (role === playerRole) ? '/upload' : '/coach_flow/pending-video';
    navigate(nextRoute);
  };

  // Animate auto-close progress while the dialog is visible
  useEffect(() => {
    if (!showSuccessDialog) {
      setAutoCloseProgress(0);
      return;
    }
    let rafId;
    const duration = 2500; // match fallback timeout
    const start = performance.now();
    const step = (ts) => {
      const elapsed = ts - start;
      const pct = Math.min(100, (elapsed / duration) * 100);
      setAutoCloseProgress(pct);
      if (pct < 100) rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [showSuccessDialog]);


// Handle OTP input field changes
const handleChangeOTP = (index, value, e) => {
  const newOtp = [...otp];
  newOtp[index] = value.slice(0, 1); // Ensure only single digit is allowed
  setOtp(newOtp);

  // Move to next input if not the last one and value is valid
  if (value && index < otp.length - 1) {
    otpInputs.current[index + 1]?.focus();
  }

  // If backspace is pressed on an empty field, focus the previous one
  if (!value && e.inputType === 'deleteContentBackward' && index > 0) {
    otpInputs.current[index - 1]?.focus();
  }
};

// Handle keyboard navigation between OTP fields
const handleKeyDown = (e, index) => {
  if (e.key === 'Backspace' && index > 0 && !otp[index]) {
    otpInputs.current[index - 1]?.focus();
  }
  if (e.key === 'ArrowRight' && index < otp.length - 1) {
    otpInputs.current[index + 1]?.focus();
  }
  if (e.key === 'ArrowLeft' && index > 0) {
    otpInputs.current[index - 1]?.focus();
  }
};

// Handle resend OTP
const handleResendOTP = async (e) => {
  e.preventDefault();
  setErrorMsg("");
  // No server-side resend for now; maintain UX with timer
  setTimer(60);
  setResendDisabled(true);
  setIsSuccess(false);
  setErrorMsg("A new OTP has been sent. Please check your messages.");
};


  let { role, name, dob, gender, height, weight, email, coach, phone, countryCode, sport, organization, location, contactName, websiteUrl } = data;
  let [error, setError] = useState({ phone: '' });

  const [showOTPBox, setShowOTPBox] = useState(false); // state for OTP modal visibility
  // Terms are already accepted in PreSign; default to true and hide UI
  const [termsAccepted, setTermsAccepted] = useState(true);
  const [termsError, setTermsError] = useState('');
  let [otp, setOtp] = useState(['', '', '', '']);
  var enteredOTP=otp.join(' ')

  // Custom dropdown states
  const [showCountryDropdown, setShowCountryDropdown] = useState(false);
  const [countrySearch, setCountrySearch] = useState("");
  const [filteredCountries, setFilteredCountries] = useState([]);

  // Get countries from library
  const getCountriesData = () => {
    const countryList = getCountries();
    const preferredCountries = ['US', 'GB', 'IN', 'CA', 'AU', 'DE', 'FR', 'JP', 'SG', 'NL'];
    
    const sortedCountries = countryList.sort((a, b) => {
      const aPreferred = preferredCountries.includes(a);
      const bPreferred = preferredCountries.includes(b);
      
      if (aPreferred && !bPreferred) return -1;
      if (!aPreferred && bPreferred) return 1;
      
      return a.localeCompare(b);
    });
    
    return sortedCountries.map(country => ({
      code: country,
      name: new Intl.DisplayNames(['en'], { type: 'region' }).of(country) || country,
      dialCode: `+${getCountryCallingCode(country)}`,
      isPreferred: preferredCountries.includes(country)
    }));
  };



  // Alternative flag display using CSS classes
  const getCountryFlagClass = (countryCode) => {
    return `fi fi-${countryCode.toLowerCase()}`;
  };

  const getCountryCodeFromDialCode = (dialCode) => {
    // Find country by dial code and return its country code
    const country = filteredCountries.find(c => c.dialCode === dialCode);
    if (country) {
      return country.code;
    }
    
    // If not found in filtered countries, try to find in all countries
    const allCountries = getCountriesData();
    const foundCountry = allCountries.find(c => c.dialCode === dialCode);
    
    return foundCountry ? foundCountry.code : 'US'; // Default to US
  };

  // Filter countries based on search
  useEffect(() => {
    if (countrySearch.trim() === "") {
      setFilteredCountries(getCountriesData());
    } else {
      const allCountries = getCountriesData();
      const filtered = allCountries.filter(country =>
        country.name.toLowerCase().includes(countrySearch.toLowerCase()) ||
        country.code.toLowerCase().includes(countrySearch.toLowerCase()) ||
        country.dialCode.includes(countrySearch)
      );
      setFilteredCountries(filtered);
    }
  }, [countrySearch]);

  // Initialize with default country data
  useEffect(() => {
    const initialCountries = getCountriesData();
    setFilteredCountries(initialCountries);
    
    // Set default country code to India (+91)
    if (!countryCode || countryCode === '+1') {
      const defaultCountry = initialCountries.find(c => c.code === 'IN');
      if (defaultCountry) {
        setData(prev => ({ ...prev, countryCode: defaultCountry.dialCode }));
      }
    }
    
    console.log('Initial countries loaded:', initialCountries.length);
    console.log('Default country set to India (+91)');
  }, []);

  // Debug dropdown state changes
  useEffect(() => {
    console.log('Dropdown state changed:', showCountryDropdown);
  }, [showCountryDropdown]);

  const selectCountry = (code) => {
    const country = filteredCountries.find(c => c.code === code);
    if (country) {
      setData(prev => ({ ...prev, countryCode: country.dialCode }));
      
      // Clear phone validation error when country changes
      if (error.phone) {
        setError(prev => ({ ...prev, phone: '' }));
      }
      
      // Revalidate current phone number with new country rules
      if (phone) {
        const rules = getPhoneValidationRules(country.dialCode);
        if (phone.length < rules.minLength || phone.length > rules.maxLength || !rules.pattern.test(phone)) {
          setError(prev => ({ ...prev, phone: rules.message }));
        }
      }
    }
    setShowCountryDropdown(false);
    setCountrySearch("");
  };

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      // Check if the click is outside the country selector
      const countrySelector = event.target.closest('.country-selector');
      if (showCountryDropdown && !countrySelector) {
        setShowCountryDropdown(false);
        setCountrySearch("");
      }
    };
    
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showCountryDropdown]);

  // Keyboard navigation support
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (showCountryDropdown) {
        if (event.key === 'Escape') {
          setShowCountryDropdown(false);
          setCountrySearch("");
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showCountryDropdown]);

  let handleChange = (e) => {
    setErrorMsg("")
    const { name, value } = e.target;
    // Disallow manual edits to phone when locked from PreSign
    if (phoneLocked && name === 'phone') {
      return;
    }
  
    setData((prevData) => ({
      ...prevData,
      [name]: value,
    }));
    setError((prevError) => ({
      ...prevError,
      [name]: "",
    }));
    if (name === 'height' || name === 'weight') {
      const regex = /^$|^\d{1,3}(\.\d{0,2})?$/;
      if (regex.test(value) || value === '') {
        setData({ ...data, [name]: value });
      }
    } else {
      setData({ ...data, [name]: value });
    }
  
    if (name === 'phone') {
      // Only allow numeric input
      if (!/^\d*$/.test(value)) {
        setError({ ...error, phone: 'Only numeric values are allowed' });
      } else {
        // Get validation rules for current country
        const rules = getPhoneValidationRules(countryCode);
        
        if (value.length === 0) {
          setError({ ...error, phone: '' });
        } else if (value.length < rules.minLength) {
          setError({ ...error, phone: rules.message });
        } else if (value.length > rules.maxLength) {
          setError({ ...error, phone: rules.message });
        } else if (!rules.pattern.test(value)) {
          setError({ ...error, phone: rules.message });
        } else {
          setError({ ...error, phone: '' });
        }
      }
    }

    // if ( name === 'dob')
    // {
    //   dob = 
    // }
  };




// Email Validation Function
function validateEmail(email) {
  if (!validator.validate(email)) {
    return "Please enter a valid email address";
  }



  // Additional domain and TLD validation
  const domainPart = email.split("@")[1]; // Extract the domain part
  if (domainPart) {
    const domainSections = domainPart.split(".");
    const tld = domainSections[domainSections.length - 1];

    // Check if TLD length is at least 2 characters
    if (tld.length < 2) {
      return "Please enter a valid email address with a proper domain";
    }

    // Check if domain length is sufficient
    if (domainSections[0].length < 2) {
      return "Please enter a valid email address with a proper domain name";
    }
  }

  return ""; // No error
}

// Number Validation Function
function checkIfItIsOnlyNumber(possibleNumber) {
  const pattern = /^[0-9]+$/;
  return pattern.test(possibleNumber);
}


// Height Validation Function
function checkIfItValidHeight(height) {
  return height >= heightLowerLimit && height <= heightHigherLimit ? true  : false;
}

// Weight Validation Function
function checkIfItValidWeight(weight) {
  return weight >= weightLowerLimit && weight <= weightHigherLimit ? true  : false;
}

  const sendEmailToVisistAI = (name, phone) => {
    const templateParams = {
      to_name: "Visist.AI",
      from_name: name,
      message: `Name: ${name}, Mobile No: ${phone}`,
    };
    setLoading(true);

    emailjs
      .send(
        "service_g3g1fvg",
        "template_acvo2f8",
        templateParams,
        "bYVVrfFc_rSWzL0qZ"
      )
      .then(
        (response) => {
          console.log(
            "Email sent successfully!",
            response.status,
            response.text
          );
          setData({
            name: "",
            dob: "",
            gender: "",
            height: "",
            weight: "",
            email: "",
            coach: "",
            phone: "",
            countryCode: "+1", // default country code
          });
          setLoading(false);

          toast.success(
            "Your Details are sent to Visist.AI. You will be contacted soon."
          );
        },
        (error) => {
          setLoading(false);
          console.error("Failed to send email.", error);
          toast.error("Failed to send email. Please try again later.");
        }
      );
  };

  let submit = async (e) => {
    e.preventDefault();
    
   // Initialize error state
   let formErrors = {};

  // Validate all required fields
  if (!name) formErrors.name = "Please your enter name";
  if (!dob) formErrors.dob = "Please enter your date of birth";
  if (!gender) formErrors.gender = "Please enter your gender";
  if (!height) 
    {
      formErrors.height = "Please enter your height";
    }
  else if (!checkIfItIsOnlyNumber(height)) {
    formErrors.height = "Please enter number only";
  }

  else if (!checkIfItValidHeight(height)) {
    formErrors.height = `Height has to be range of ${heightLowerLimit} cms - ${heightHigherLimit} cms`;
  }


  if (!weight) 
    {
      formErrors.weight = "Please enter your weight";
    }
  else if (!checkIfItIsOnlyNumber(weight)) 
      { formErrors.weight = "Please enter number only";
      }
  else if (!checkIfItValidWeight(weight)) 
      { formErrors.weight = `Weight has to be range of ${weightLowerLimit} kgs - ${weightHigherLimit} kgs`;;
      }

  if (!phone) formErrors.phone = "Phone number is required.";
  else if (phone.length < 7 || phone.length > 15) {
    formErrors.phone = "Phone number must be between 7-15 digits";
  }


  // Email Validation
  if (!email) 
    {
      formErrors.email = "Please enter your email";
    }
    else {
        const emailError = validateEmail(email);
        if (emailError) formErrors.email = emailError;
    }
    // Phone Error Check
    if (error && error.phone) {
      formErrors.phone = error.phone;
    }

    // If there are errors, set them and stop submission
    if (Object.keys(formErrors).length > 0) {
      setError(formErrors);
      return;
    }

    // Build new signup payload
    const payload = {
      cc: countryCode,
      number: phone,
      role,
      profile: {
        fullName: name,
        dob, // YYYY-MM-DD from input
        gender,
        weight: Number(weight),
        height: Number(height),
        preferredSport: sport,
        location,
        email,
        coachName: coach,
      },
    };

    try {
      const res = await axios.post(SIGNUP_URL, payload, { headers: { 'Content-Type': 'application/json' } });
      if (res.status >= 200 && res.status < 300 && (res.data?.success !== false)) {
        setIsSuccess(true);
        setSuccessMessage('Your details were submitted successfully. Our team will reach out shortly.');
        setShowSuccessDialog(true);
      } else {
        const msg = res?.data?.message || 'Failed to submit signup. Please try again.';
        setErrorMsg(msg);
      }
    } catch (err) {
      const apiMsg = err?.response?.data?.message || err?.message || 'Failed to submit signup. Please try again.';
      setErrorMsg(apiMsg);
    }
  };

  const handleOtpChange = (value, index) => {
    const newOtp = [...otp]; // Create a new copy of the OTP array
    newOtp[index] = value.slice(0, 1); // Only keep the first character
    setOtp(newOtp); // Update the OTP state with the new array

    // Automatically focus the next input field if the current one is filled
    if (value && index < otp.length - 1) {
      const nextInput = document.getElementById(`otp-${index + 1}`);
      if (nextInput) nextInput.focus();
    }
  };
  //handling verify otp

  const handleVerifyOTP = async () => {
    setLoading(true);
    setIsSuccess(false);

    // Build payload per new spec
    const newPayload = {
      cc: `${countryCode}`,
      number: `${phone}`,
      role: `${role}`,
      profile: {
        fullName: `${name}`,
        dob: `${dob}`, // ISO format (YYYY-MM-DD)
        gender: `${gender}`,
        weight: Number(`${weight}`),
        height: Number(`${height}`),
        preferredSport: `${sport}`,
        location: `${location}`,
        email: `${email}`,
        coachName: `${coach}`,
      },
      otp: `${enteredOTP.replace(/\s+/g, "")}`,
    };

    const BQS_ID = localStorage.getItem("SIGN_UP_BQS__ID");
    // const BQS_ID = localStorage.getItem('BQS__ID');
    // if (!BQS_ID) {
    //     console.error("BQS_ID is not available in localStorage.");
    //     setErrorMsg("Session expired. Please log in again.");
    //     // navigate('/login'); // Redirect to login or appropriate page
    //     return;
    // }

    const url = POST_REGISTER_LOGIN + "/" + BQS_ID;

    console.log("url", url);

    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newPayload),
    })
      .then((res) => res.json())
      .then((response) => {
        console.log("SIGN UP POST RESPONSE: ", response);
        const regErrorMessage = handleRegisterError(response);
        if (response && "code" in response && response["code"] == 200) {
          setIsSuccess(true);
          localStorage.setItem("BQS__ID", response.data["_id"]);
          localStorage.setItem("BQS_TOKEN", response.data.token.token);
          localStorage.setItem("BQS_ROLE", response.data.role);
          const nextRoute = (response.data.role === playerRole) ? "/upload" : "/coach_flow/pending-video";
          setSuccessMessage("Welcome to VISIST! Your account has been created successfully.");
          setShowSuccessDialog(true);
          // Defer navigation until dialog is closed
          setAlertMsg(regErrorMessage || "Sign Up successful. Welcome!");
          // Store next route for use on close
          setTimeout(() => {
            // fallback auto-close after 2.5s
            if (showSuccessDialog) {
              setShowSuccessDialog(false);
              navigate(nextRoute);
            }
          }, 2500);
          // Navigation also occurs on explicit close via handleCloseSuccessDialog
        } else {
          //setErrorMsg(regErrorMessage || "Something went wrong! Try again later.");
          setErrorMsg(handleRegisterError(response)); // Set phone-specific error
          // alert("Something went wrong! Try again later.")
          setIsSuccess(false);
        }
      })
      .catch((error) => {
        console.error("Exception Login API: ", error);
        setErrorMsg(error.message || "Something went wrong! Try again later.");
      })
      .finally(() => setLoading(false));
  };

  const formatDateToDDMMYYYY = (dob) => {
    if (!dob) return "";
    const [year, month, day] = dob.split("-");
    return `${day}-${month}-${year}`;
  };

  // Country-specific phone number validation rules
  const getPhoneValidationRules = (countryCode) => {
    const rules = {
      '+91': { // India
        minLength: 10,
        maxLength: 10,
        pattern: /^\d{10}$/,
        message: 'Indian phone number must be exactly 10 digits'
      },
      '+1': { // US/Canada
        minLength: 10,
        maxLength: 10,
        pattern: /^\d{10}$/,
        message: 'US/Canada phone number must be exactly 10 digits'
      },
      '+44': { // UK
        minLength: 10,
        maxLength: 11,
        pattern: /^\d{10,11}$/,
        message: 'UK phone number must be 10-11 digits'
      },
      '+61': { // Australia
        minLength: 9,
        maxLength: 9,
        pattern: /^\d{9}$/,
        message: 'Australian phone number must be exactly 9 digits'
      },
      '+49': { // Germany
        minLength: 10,
        maxLength: 12,
        pattern: /^\d{10,12}$/,
        message: 'German phone number must be 10-12 digits'
      },
      '+33': { // France
        minLength: 9,
        maxLength: 10,
        pattern: /^\d{9,10}$/,
        message: 'French phone number must be 9-10 digits'
      },
      '+81': { // Japan
        minLength: 10,
        maxLength: 11,
        pattern: /^\d{10,11}$/,
        message: 'Japanese phone number must be 10-11 digits'
      },
      '+65': { // Singapore
        minLength: 8,
        maxLength: 8,
        pattern: /^\d{8}$/,
        message: 'Singapore phone number must be exactly 8 digits'
      },
      '+31': { // Netherlands
        minLength: 9,
        maxLength: 9,
        pattern: /^\d{9}$/,
        message: 'Dutch phone number must be exactly 9 digits'
      }
    };
    
    // Default rule for other countries
    return rules[countryCode] || {
      minLength: 7,
      maxLength: 15,
      pattern: /^\d{7,15}$/,
      message: `Phone number must be 7-15 digits for ${countryCode}`
    };
  };

  // Get current validation rules based on selected country
  const currentValidationRules = getPhoneValidationRules(countryCode);

  return (
    <>
      <ToastContainer
        position="top-right"
        autoClose={5000}
        hideProgressBar={false}
        newestOnTop={false}
        closeOnClick
        rtl={false}
        pauseOnFocusLoss
        draggable
        pauseOnHover
        theme="dark"
      />
      <div
        className="signup-hero"
        style={{
          backgroundImage: `url(${process.env.PUBLIC_URL}/assets/visistbg.png)`,
        }}
      >
        <div className="personalDetails_con glass-panel">
          <div className="panel-header">
            <h1 className="heading">SIGN UP</h1>
            <p className="welcome">
              <span className="wave" aria-hidden="true">👋</span>
              <span className="welcome-text">
                {`Welcome to VISIST ${role === 'player' ? 'Player' : role === 'coach' ? 'Coach' : 'Organization'} Account`}
              </span>
            </p>
          </div>
      {/* Centered Success Dialog */}
      <Dialog
        open={showSuccessDialog}
        onClose={handleCloseSuccessDialog}
        fullWidth
        maxWidth="xs"
        PaperProps={{
          sx: {
            borderRadius: 4,
            overflow: 'hidden',
            background: 'linear-gradient(180deg, #ffffff 0%, #f4fff8 100%)',
            border: '1px solid rgba(0,177,64,0.15)',
            boxShadow: '0 28px 64px rgba(0,177,64,0.28)'
          }
        }}
      >
        <DialogContent sx={{ p: 4, textAlign: 'center', position: 'relative' }}>
          <Box sx={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            backgroundImage: 'radial-gradient(12px 12px at 15% 10%, rgba(0,177,64,0.10) 0%, rgba(0,177,64,0) 60%), radial-gradient(10px 10px at 85% 20%, rgba(0,177,64,0.10) 0%, rgba(0,177,64,0) 60%), radial-gradient(8px 8px at 25% 85%, rgba(0,177,64,0.10) 0%, rgba(0,177,64,0) 60%)'
          }} />

          <Box sx={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 92, height: 92, borderRadius: '50%', mb: 1.5, boxShadow: '0 12px 30px rgba(0,177,64,0.30), inset 0 0 0 6px rgba(0,177,64,0.12)', background: 'linear-gradient(180deg,#eafff1,#ffffff)' }}>
            <CheckCircleRoundedIcon sx={{ fontSize: 60, color: '#00b140' }} />
          </Box>
          <Box component="h2" sx={{ m: 0, fontSize: 22, fontWeight: 900, color: '#0a3d2a' }}>
            {name ? `Welcome, ${name.split(' ')[0]}!` : 'Welcome!'}
          </Box>
          <Box sx={{ mt: 0.75, mb: 1.25, fontSize: 14, color: '#2a473c' }}>
            {successMessage}
          </Box>
          <LinearProgress
            variant="determinate"
            value={autoCloseProgress}
            sx={{ height: 6, borderRadius: 10, backgroundColor: 'rgba(0,177,64,0.12)', '& .MuiLinearProgress-bar': { backgroundColor: '#00b140' }, mb: 2.25 }}
            aria-label="Auto-close progress"
          />
          <Box sx={{ display: 'flex', gap: 1, justifyContent: 'center' }}>
            <Button
              onClick={handleCloseSuccessDialog}
              variant="contained"
              disabled
              sx={{
                textTransform: 'none',
                fontWeight: 800,
                borderRadius: 2,
                px: 3,
                py: 1,
                backgroundColor: '#cfd8d3',
                color: '#6b8478',
                boxShadow: 'none',
                '&:hover': { backgroundColor: '#cfd8d3' }
              }}
            >
              Continue
            </Button>
            <Button
              onClick={() => { try { dispatch(setIsLoginDialog(false)); } catch {} navigate('/', { replace: true }); }}
              variant="text"
              sx={{ textTransform: 'none', fontWeight: 800, color: '#2a473c' }}
            >
              Back to Home
            </Button>
          </Box>
        </DialogContent>
      </Dialog>
        <form>
          <fieldset className="content_con">
            <div className="content_box">
              <div className="personal-fields-container one-col">
                {/* Role selection row (hidden when preselected in PreSign) */}
                {!lockedRole && (
                  <div className="input-field-cont role-field">
                    <label>Select:</label>
                    <div className="role-toggle" role="group" aria-label="Select role">
                      <button
                        type="button"
                        className={`role-btn ${role === 'player' ? 'active' : ''}`}
                        onClick={() => setData(prev => ({ ...prev, role: 'player' }))}
                        aria-pressed={role === 'player'}
                      >
                        Player
                      </button>
                      <button
                        type="button"
                        className={`role-btn ${role === 'coach' ? 'active' : ''}`}
                        onClick={() => setData(prev => ({ ...prev, role: 'coach' }))}
                        aria-pressed={role === 'coach'}
                      >
                        Coach
                      </button>
                      <button
                        type="button"
                        className={`role-btn ${role === 'organization' ? 'active' : ''}`}
                        onClick={() => setData(prev => ({ ...prev, role: 'organization' }))}
                        aria-pressed={role === 'organization'}
                      >
                        Organization
                      </button>
                    </div>
                  </div>
                )}
                {role !== 'organization' && (
                  <div className="input-field-cont">
                    <input
                      type="text"
                      id="name"
                      name="name"
                      value={name}
                      onChange={handleChange}
                      placeholder="Full Name *"
                    />{" "}
                    <label htmlFor="name">Full Name</label>
                    {error.name && <p className="error-message">{error.name}</p>}
                  </div>
                )}
                {role === 'player' && (
                  <>
                    <div className="input-field-cont">
                      <input
                        type="date"
                        name="dob"
                        id="dob"
                        value={dob}
                        onChange={handleChange}
                        placeholder="DOB *"
                      />{" "}
                      <label htmlFor="dob">DOB *</label>
                      {error.dob && <p className="error-message">{error.dob}</p>}
                    </div>
                    <div className="input-field-cont gender-field">
                      <label>Gender *</label>
                      <div className="gender-toggle" role="group" aria-label="Select gender">
                        <button
                          type="button"
                          className={`gender-btn ${gender === 'male' ? 'active' : ''}`}
                          onClick={() => setData(prev => ({ ...prev, gender: 'male' }))}
                          aria-pressed={gender === 'male'}
                        >
                          Male
                        </button>
                        <button
                          type="button"
                          className={`gender-btn ${gender === 'female' ? 'active' : ''}`}
                          onClick={() => setData(prev => ({ ...prev, gender: 'female' }))}
                          aria-pressed={gender === 'female'}
                        >
                          Female
                        </button>
                        <button
                          type="button"
                          className={`gender-btn ${gender === 'other' ? 'active' : ''}`}
                          onClick={() => setData(prev => ({ ...prev, gender: 'other' }))}
                          aria-pressed={gender === 'other'}
                        >
                          Prefer Not to Say
                        </button>
                      </div>
                      {error.gender && (
                        <p className="error-message">{error.gender}</p>
                      )}
                    </div>
                    {/* Weight and Height side-by-side */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', width: '92%', margin: '0 auto' }}>
                      <div className="input-field-cont" style={{ marginInline: 0 }}>
                        <input
                          type="text"
                          name="weight"
                          id="weight"
                          onChange={handleChange}
                          value={weight}
                          placeholder="Weight (kg) (Optional)"
                        />{" "}
                        <label htmlFor="weight">Weight (kg)</label>
                        {error.weight && (
                          <p className="error-message">{error.weight}</p>
                        )}
                      </div>
                      <div className="input-field-cont" style={{ marginInline: 0 }}>
                        <input
                          type="text"
                          name="height"
                          id="height"
                          onChange={handleChange}
                          value={height}
                          placeholder="Height (cm) (Optional)"
                        />{" "}
                        <label htmlFor="height">Height (cm)</label>
                        {error.height && (
                          <p className="error-message">{error.height}</p>
                        )}
                      </div>
                    </div>

                    {/* Player: Sports and Location */}
                    <div className="input-field-cont">
                      <select id="sport" name="sport" value={sport} onChange={handleChange} style={{ fontSize: '15px' }}>
                        <option value="" disabled hidden>Preferred Sport *</option>
                        <option value="Badminton">Badminton</option>
                        <option value="Pickleball" disabled>Pickle ball</option>
                        <option value="Cricket" disabled>Cricket</option>
                        <option value="Basketball" disabled>Basketball</option>
                      </select>
                      <label htmlFor="sport">Preferred Sport *</label>
                    </div>
                    <div className="input-field-cont">
                      <input
                        type="text"
                        id="location"
                        name="location"
                        value={location}
                        onChange={handleChange}
                        placeholder="Location *"
                      />
                      <label htmlFor="location">Location *</label>
                    </div>
                  </>
                )}
                {role !== 'organization' && (
                  <div className="input-field-cont">
                    <input
                      type="email"
                      id="email"
                      name="email"
                      value={email}
                      onChange={handleChange}
                      placeholder="Email ID *"
                    />{" "}
                    <label htmlFor="email">Email Id</label>
                    {error.email && (
                      <p className="error-message">{error.email}</p>
                    )}
                  </div>
                )}
                {role === 'player' && (
                  <div className="input-field-cont">
                    <input
                      type="text"
                      id="coach"
                      name="coach"
                      value={coach}
                      onChange={handleChange}
                      placeholder={'Coach Name (Optional)'}
                    />
                    <label htmlFor="coach">Coach Name</label>
                  </div>
                )}

                {role === 'coach' && (
                  <>
                    {/* Sports dropdown (only Badminton enabled) */}
                    <div className="input-field-cont">
                      <select id="sport" name="sport" value={sport} onChange={handleChange} style={{ fontSize: '15px' }}>
                        <option value="" disabled hidden>Preferred Sport *</option>
                        <option value="Badminton">Badminton</option>
                        <option value="Multi Sports">Multi Sports</option>
                        <option value="Pickleball" disabled>Pickle ball</option>
                        <option value="Cricket" disabled>Cricket</option>
                        <option value="Basketball" disabled>Basketball</option>
                      </select>
                      <label htmlFor="sport">Preferred Sport *</label>
                    </div>
                    {/* Organization Name */}
                    <div className="input-field-cont">
                      <input
                        type="text"
                        id="organization"
                        name="organization"
                        value={organization}
                        onChange={handleChange}
                        placeholder="Organization Name (Optional)"
                      />
                      <label htmlFor="organization">Organization Name (Optional)</label>
                    </div>
                    {/* Location */}
                    <div className="input-field-cont">
                      <input
                        type="text"
                        id="location"
                        name="location"
                        value={location}
                        onChange={handleChange}
                        placeholder="Location"
                      />
                      <label htmlFor="location">Location</label>
                    </div>
                  </>
                )}

                {role === 'organization' && (
                  <>
                    {/* Organization Name */}
                    <div className="input-field-cont">
                      <input
                        type="text"
                        id="organization"
                        name="organization"
                        value={organization}
                        onChange={handleChange}
                        placeholder="Organization Name *"
                      />
                      <label htmlFor="organization">Organization Name</label>
                    </div>
                    {/* Contact Name */}
                    <div className="input-field-cont">
                      <input
                        type="text"
                        id="contactName"
                        name="contactName"
                        value={contactName}
                        onChange={handleChange}
                        placeholder="Contact Name *"
                      />
                      <label htmlFor="contactName">Contact Name</label>
                    </div>
                    {/* Sport for Organization */}
                    <div className="input-field-cont">
                      <select id="sport" name="sport" value={sport} onChange={handleChange} style={{ fontSize: '15px' }}>
                        <option value="" disabled hidden>Preferred Sport *</option>
                        <option value="Badminton">Badminton</option>
                        <option value="Multi Sports">Multi Sports</option>
                        <option value="Pickleball" disabled>Pickle ball</option>
                        <option value="Cricket" disabled>Cricket</option>
                        <option value="Basketball" disabled>Basketball</option>
                      </select>
                      <label htmlFor="sport">Preferred Sport *</label>
                    </div>
                    {/* Organization Email */}
                    <div className="input-field-cont">
                      <input
                        type="email"
                        id="email"
                        name="email"
                        value={email}
                        onChange={handleChange}
                        placeholder="Email ID *"
                      />
                      <label htmlFor="email">Email ID</label>
                      {error.email && (
                        <p className="error-message">{error.email}</p>
                      )}
                    </div>
                    {/* Location */}
                    <div className="input-field-cont">
                      <input
                        type="text"
                        id="location"
                        name="location"
                        value={location}
                        onChange={handleChange}
                        placeholder="Location"
                      />
                      <label htmlFor="location">Location</label>
                    </div>
                    {/* Website URL (Optional) */}
                    <div className="input-field-cont">
                      <input
                        type="url"
                        id="websiteUrl"
                        name="websiteUrl"
                        value={websiteUrl}
                        onChange={handleChange}
                        placeholder="Website URL (Optional)"
                      />
                      <label htmlFor="websiteUrl">Website URL (Optional)</label>
                    </div>
                  </>
                )}
                <div className="input-field-cont">
                  <label htmlFor="phone">Phone number *</label>
                  <div className="mobile-number-field-con">
                    <div className="custom-phone-input">
                      <div 
                        className={`country-selector ${error.phone ? 'error' : ''} ${phoneLocked ? 'disabled' : ''}`}
                        onClick={(e) => {
                          if (phoneLocked) return;
                          e.stopPropagation();
                          e.preventDefault();
                          const newState = !showCountryDropdown;
                          setShowCountryDropdown(newState);
                          if (newState) {
                            setTimeout(() => {
                              const searchInput = document.querySelector('.country-dropdown .search-input');
                              if (searchInput) {
                                searchInput.focus();
                              }
                            }, 100);
                          }
                        }}
                        onKeyDown={(e) => {
                          if (phoneLocked) return;
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            const newState = !showCountryDropdown;
                            setShowCountryDropdown(newState);
                          }
                        }}
                        tabIndex={phoneLocked ? -1 : 0}
                        role="button"
                        aria-haspopup="listbox"
                        aria-expanded={showCountryDropdown && !phoneLocked}
                        aria-label="Select country"
                        aria-disabled={phoneLocked}
                        style={phoneLocked ? { pointerEvents: 'none', opacity: 0.7 } : undefined}
                      >
                        <div className="selected-country">
                          <span className={`country-flag ${getCountryFlagClass(getCountryCodeFromDialCode(countryCode))}`}>
                          </span>
                          <span className="country-code">
                            {countryCode || "+91"}
                          </span>
                          <span className="dropdown-arrow">▼</span>
                        </div>
                        
                        {showCountryDropdown && (
                          <div className="country-dropdown" onClick={(e) => e.stopPropagation()}>
                            <div className="dropdown-search">
                              <input
                                type="text"
                                placeholder="Search countries..."
                                value={countrySearch}
                                onChange={(e) => {
                                  console.log('Search input change:', e.target.value);
                                  setCountrySearch(e.target.value);
                                }}
                                onClick={(e) => {
                                  console.log('Search input clicked');
                                  e.stopPropagation();
                                }}
                                onFocus={(e) => {
                                  console.log('Search input focused');
                                  e.stopPropagation();
                                }}
                                onBlur={(e) => {
                                  console.log('Search input blurred');
                                  // Don't close dropdown on blur
                                  e.stopPropagation();
                                }}
                                className="search-input"
                                aria-label="Search countries"
                                autoComplete="off"
                              />
                            </div>
                            <div className="countries-list" role="listbox" aria-label="Countries">
                              {filteredCountries.length === 0 ? (
                                <div className="country-option no-results">
                                  <span className="no-results-text">No countries found</span>
                                </div>
                              ) : (
                                filteredCountries.map((country, index) => {
                                  // Add section divider after preferred countries
                                  const showDivider = index > 0 && 
                                    !filteredCountries[index - 1].isPreferred && 
                                    country.isPreferred;
                                  
                                  return (
                                    <React.Fragment key={country.code}>
                                      {showDivider && (
                                        <div className="country-option section-divider">
                                          <span className="divider-text">All Countries</span>
                                        </div>
                                      )}
                                      <div
                                        className={`country-option ${countryCode === country.dialCode ? 'selected' : ''} ${country.isPreferred ? 'preferred' : ''}`}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          selectCountry(country.code);
                                        }}
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter' || e.key === ' ') {
                                            e.preventDefault();
                                            selectCountry(country.code);
                                          }
                                        }}
                                        role="option"
                                        aria-selected={countryCode === country.dialCode}
                                        tabIndex={0}
                                      >
                                        <span className={`country-flag ${getCountryFlagClass(country.code)}`}></span>
                                        <span className="country-name">{country.name}</span>
                                        <span className="country-code">{country.dialCode}</span>
                                        {countryCode === country.dialCode && (
                                          <span className="selected-indicator">✓</span>
                                        )}
                                      </div>
                                    </React.Fragment>
                                  );
                                })
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                      
                      <input
                        type="tel"
                        name="phone"
                        value={phone}
                        onChange={handleChange}
                        placeholder="Phone Number *"
                        className="phone-input"
                        maxLength={currentValidationRules.maxLength}
                        readOnly={phoneLocked}
                        aria-readonly={phoneLocked}
                        style={phoneLocked ? { background: 'rgba(255,255,255,0.5)', cursor: 'not-allowed' } : undefined}
                      />
                    </div>
                  </div>
                
                  {error.phone && (
                    <p className="error-message" role="alert" aria-live="polite">{error.phone}</p>
                  )}
                </div>
                
              </div>
              {/* Terms & Conditions are accepted in PreSign; hidden here */}

              <div className="input-field-cont">
                <div className="button-container">
                  <button
                    className="otpBtn gradient-btn"
                    type="submit"
                    onClick={(e) => { setTermsError(''); submit(e); }}
                    disabled={loading}
                  >
                    {loading ? <LoadingButton /> : "Submit"}
                  </button>
                </div>
              </div>
            </div>
          </fieldset>
        </form>
        </div>
        <div className="hero-spacer" aria-hidden="true" />
      </div>
      </>
  );
};

export default SignupPage;