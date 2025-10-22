import React, { useState, useRef, useEffect } from "react";
import { Input, Button, Alert } from "antd";
import "./LoginPage.scss";
import { Link, useNavigate } from "react-router-dom";
import { POST_LOGIN_OTP, POST_LOGIN_OTP_VERIFY } from "../../config/endpoints";
import LoadingButton from "../LoadingButton/LoadingButton";
import { handleLoginError, handleOtpError } from '../../config/errors'
import { getCountries, getCountryCallingCode } from 'react-phone-number-input';
import 'flag-icons/css/flag-icons.min.css';
import PreSignDialog from "../PreSign/PreSignDialog";
import ReactGA from 'react-ga4';

import { SERVER_MESSAGE } from "../../config/settings";


const LoginPage = ({ onCancelDialog }) => {
  const navigate = useNavigate();
  // GA: page view for Login dialog/page
  useEffect(() => {
    try { ReactGA.send({ hitType: 'pageview', page: '/login', title: 'Login' }); } catch {}
  }, []);


  const [showOTPBox, setShowOTPBox] = useState(false);
  const [otp, setOTP] = useState(["", "", "", ""]);
  const [resendDisabled, setResendDisabled] = useState(false);
  const [timer, setTimer] = useState(60);
  const [mobileNumber, setMobileNumber] = useState("");
  const [countryCode, setcountryCode] = useState("+91")
  const otpInputs = useRef([]);
  otpInputs.current = Array(4).fill(null);
  const [signupOTP, setSignupOTP] = useState(false);
  const [isError, setIsError] = useState(false)
  const [errorMsg, setErrorMsg] = useState("");
  const [loading, setLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [alertMsg, setAlertMsg] = useState("")
  const [redirectionPath, setRedirectionPath] = useState('/')
  const [showPreSign, setShowPreSign] = useState(false);

  // Country selector states
  const [showCountryDropdown, setShowCountryDropdown] = useState(false);
  const [countrySearch, setCountrySearch] = useState("");
  const [filteredCountries, setFilteredCountries] = useState([]);

  const inputRef = useRef(null);

  useEffect(() => {
    if (otpInputs.current[0]) {
      otpInputs.current[0].focus();
    }
  }, [showOTPBox]);

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.focus();
    }
  }, []);

  useEffect(() => {
    otpInputs[0]?.current?.focus()
  }, [signupOTP]);

  useEffect(() => {
    if (isSuccess) {
      const redirectTimeout = setTimeout(() => {
        navigate(redirectionPath);
        onCancelDialog();
      }, 1000);
      return () => clearTimeout(redirectTimeout);
    }
  }, [isSuccess]);

  // Country selector functions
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

  const getCountryFlagClass = (countryCode) => {
    return `fi fi-${countryCode.toLowerCase()}`;
  };

  const getCountryCodeFromDialCode = (dialCode) => {
    const country = filteredCountries.find(c => c.dialCode === dialCode);
    if (country) {
      return country.code;
    }
    
    const allCountries = getCountriesData();
    const foundCountry = allCountries.find(c => c.dialCode === dialCode);
    
    return foundCountry ? foundCountry.code : 'IN';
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
        setcountryCode(defaultCountry.dialCode);
      }
    }
  }, []);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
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

  let intervalId;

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

  const handleSendOTP = () => {
    try { ReactGA.event({ category: 'Login', action: 'send_otp_click' }); } catch {}
    setErrorMsg('');
    setAlertMsg("")
    const rules = getPhoneValidationRules(countryCode);
    if (!rules.pattern.test(mobileNumber)) {
      setIsError(true)
      setErrorMsg(rules.message);
      return;
    }
    setLoading(true);
    
    // Handle UAE phone numbers - add leading zero if needed for backend compatibility
    // TODO: Backend should be updated to accept 9-digit UAE phone numbers natively
    // This is a temporary workaround until backend validation is updated
    let formattedPhone = mobileNumber;
    if (countryCode === '+971' && mobileNumber.length === 9) {
      formattedPhone = '0' + mobileNumber;
    }
    
    var obj = {
      "type": signupOTP ? 'registration' : 'login',
      "phone": {
        "cc": countryCode,
        "number": formattedPhone
      }
    }
    console.log(obj)
    var apiUrl = new URL(POST_LOGIN_OTP);
    fetch(apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(obj)
    }).then(res => {
      return res.json();
    }).then(response => {
      console.log("LOGIN-OTP RESPONSE: ", response);
      const errorMsg = SERVER_MESSAGE ? response.message : handleOtpError(response)
      console.log(errorMsg)
      if (response && 'code' in response && response['code'] == 200) {
        try { ReactGA.event({ category: 'Login', action: 'send_otp_success' }); } catch {}
        if (signupOTP) {
          localStorage.setItem('SIGN_UP_BQS__ID', response?.data["_id"]);
          setRedirectionPath("/signup")
          setIsSuccess(true)
          setAlertMsg(errorMsg || "OTP has been sent. Redirecting to sign up page.")
        } else {
          setShowOTPBox(true);
          setResendDisabled(true);
          setErrorMsg(errorMsg || "OTP has been sent");
          setIsError(false)
        }

      } else {
        console.log("Error while generating OTP: ", response);
        setErrorMsg(errorMsg || "Something went wrong");
        setIsError(true)
        try { ReactGA.event({ category: 'Login', action: 'send_otp_error', label: String(response?.code || '') }); } catch {}
      }
    }).catch(error => {
      setErrorMsg(error.message || "something went wrong");
      setIsError(true)
      try { ReactGA.event({ category: 'Login', action: 'send_otp_error', label: error?.message || 'network' }); } catch {}
    }).finally(() => setLoading(false));
  };

  const handleVerifyOTP = () => {
    try { ReactGA.event({ category: 'Login', action: 'verify_click' }); } catch {}
    let optInString = otp.filter(Boolean).join("");

    if (!optInString) {
      setErrorMsg("Please enter otp received on your mobile number")
      setIsError(true)
      return
    } else if (optInString.length < 4) {
      setErrorMsg("Please Enter valid Otp")
      setIsError(true)
      return
    }
    setLoading(true);
    
    // Handle UAE phone numbers - add leading zero if needed for backend compatibility
    // TODO: Backend should be updated to accept 9-digit UAE phone numbers natively
    // This is a temporary workaround until backend validation is updated
    let formattedPhoneForVerify = mobileNumber;
    if (countryCode === '+971' && mobileNumber.length === 9) {
      formattedPhoneForVerify = '0' + mobileNumber;
    }
    
    var obj = {
      "phone": {
        "cc": countryCode,
        "number": formattedPhoneForVerify
      },
      "otp": optInString,
    }
    var apiUrl = new URL(POST_LOGIN_OTP_VERIFY);
    fetch(apiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(obj)
    }).then(res => {
      return res.json();
    }).then(response => {
      console.log("LOGIN-OTP RESPONSE: ", response);
      const loginErrorMsg = SERVER_MESSAGE ? response.message : handleLoginError(response)

      if (response && 'code' in response && response['code'] == 200) {
        try { ReactGA.event({ category: 'Login', action: 'verify_success' }); } catch {}
        localStorage.setItem('BQS__ID', response.data["_id"]);
        localStorage.setItem('BQS_TOKEN', response.data.token.token);
        localStorage.setItem('BQS_ROLE', response.data.role);
        localStorage.setItem('BQS_USER_NAME', response.data.profileData.name.firstName);

        setRedirectionPath(response?.data?.role === "coach" ? "/coach_flow/pending-video" : "/game-posts/game-videos")
        setIsSuccess(true)
        setAlertMsg(loginErrorMsg || "OTP Verified! You're now logged in.")
      } else {
        console.log("Error >>>>")
        clearInterval(intervalId);
        setResendDisabled(true)
        setErrorMsg(loginErrorMsg || `Oops! Something went wrong. Please try again later`);
        setIsError(true)
        try { ReactGA.event({ category: 'Login', action: 'verify_error', label: String(response?.code || '') }); } catch {}
      }
    }).catch(error => {
      setErrorMsg(error.message || "Oops! Something went wrong. Please try again later");
      setIsError(true)
      try { ReactGA.event({ category: 'Login', action: 'verify_error', label: error?.message || 'network' }); } catch {}
    }).finally(() => setLoading(false));
  };

  const handleResendOTP = () => {
    handleSendOTP()
    setTimer(60);
    setResendDisabled(true);
    setOTP(["", "", "", ""])
    try { ReactGA.event({ category: 'Login', action: 'resend_otp' }); } catch {}
  };

  const handleChangeMobileNumber = (e) => {
    const value = e.target.value;
    setErrorMsg('');
    const rules = getPhoneValidationRules(countryCode);
    if (/^\d*$/.test(value) && value.length <= rules.maxLength) {
      setMobileNumber(value);
    }
  };

  const handleOnKeyDownMobileNumber = (e) => {
    if (e.key === "Enter") {
      handleSendOTP();
    }
  };

  const handleChangeOTP = (index, value) => {
    setErrorMsg('');
    
    if (!/^\d*$/.test(value)) {
      return;
    }
    const newOTP = [...otp];
    newOTP[index] = value;
    setOTP(newOTP);

    if (value !== '' && index < 3 && otpInputs.current[index + 1]) {
      otpInputs.current[index + 1].focus();
    }
  };

  const closeSignup = () => {
    setSignupOTP(!signupOTP);
    setErrorMsg("")
  }

  const selectCountry = (code) => {
    const country = filteredCountries.find(c => c.code === code);
    if (country) {
      setcountryCode(country.dialCode);
    }
    setShowCountryDropdown(false);
    setCountrySearch("");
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
      },
      '+971': { // UAE
        minLength: 9,
        maxLength: 9,
        pattern: /^\d{9}$/,
        message: 'UAE phone number must be exactly 9 digits'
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

  const handleKeyDown = (e, index) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0 && otpInputs.current[index - 1]) {
      otpInputs.current[index - 1].focus();
      const newOTP = [...otp];
      newOTP[index - 1] = '';
      setOTP(newOTP);
    } else if (e.key === 'Enter') {
      handleVerifyOTP();
    } else if (e.key === 'ArrowLeft' && index > 0 && otpInputs.current[index - 1]) {
      otpInputs.current[index - 1].focus();
    } else if (e.key === 'ArrowRight' && index < 3 && otpInputs.current[index + 1]) {
      otpInputs.current[index + 1].focus();
    }
  };

  return (
    <>
    <div className="login-page">
      {
        isSuccess && alertMsg && <Alert
          message={alertMsg}
          type="success"
          showIcon
          className="success-alert"
        />
      }

      {
        !showOTPBox && (
          <>
            {
              signupOTP ? null :
                <>
                  <section className="header-section">
                    <div className="heading">
                      <h1 >Sign In to Visist.ai</h1>
                    </div>
                    <div className="divider"></div>
                  </section>
                </>
            }
            <section className="mobile-login-section">
              <div className="mobile-login">
                <h5 variant="h2">Enter your mobile number</h5>
                <div className="input_wrp">
                  <div className="country-code-input">
                    <div 
                      className="country-selector"
                      onClick={(e) => {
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
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          const newState = !showCountryDropdown;
                          setShowCountryDropdown(newState);
                        }
                      }}
                      tabIndex={0}
                      role="button"
                      aria-haspopup="listbox"
                      aria-expanded={showCountryDropdown}
                      aria-label="Select country"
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
                              placeholder="Search countries by name, code, or dial code..."
                              value={countrySearch}
                              onChange={(e) => setCountrySearch(e.target.value)}
                              onClick={(e) => e.stopPropagation()}
                              onFocus={(e) => e.stopPropagation()}
                              onBlur={(e) => e.stopPropagation()}
                              className="search-input"
                              aria-label="Search countries"
                              autoComplete="off"
                            />
                          </div>
                          <div className="countries-list" role="listbox" aria-label="Countries">
                            {filteredCountries.length === 0 ? (
                              <div className="country-option no-results">
                                <span className="no-results-text">No countries found matching "{countrySearch}"</span>
                              </div>
                            ) : (
                              filteredCountries.map((country, index) => {
                                const showDivider = index > 0 && 
                                  !filteredCountries[index - 1].isPreferred && 
                                  country.isPreferred;
                                
                                return (
                                  <React.Fragment key={country.code}>
                                    {showDivider && (
                                      <div className="country-option section-divider">
                                        <span className="divider-text">Popular Countries</span>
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
                                      title={`${country.name} (${country.dialCode})`}
                                    >
                                      <span className={`country-flag ${getCountryFlagClass(country.code)}`}></span>
                                      <div className="country-info">
                                        <span className="country-name">{country.name}</span>
                                        <span className="country-code-small">{country.code}</span>
                                      </div>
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
                  </div>
                  <div className="mobile-number-input">
                    <Input
                      placeholder="Mobile Number"
                      value={mobileNumber}
                      type="tel"
                      pattern="[0-9]*"
                      inputMode="numeric"
                      onChange={(e) => handleChangeMobileNumber(e)}
                      onKeyDown={(e) => handleOnKeyDownMobileNumber(e)}
                      ref={inputRef}
                      maxLength={getPhoneValidationRules(countryCode).maxLength}
                      size="large"
                      className="ant-input-custom"
                    />
                  </div>
                </div>
                <p>
                  By signing up, you agree to our <Link to="/privacy_policy">Privacy Policy</Link> and <Link to="/term_service">Terms of Service.</Link>
                </p>

                {errorMsg && (
                  <p className={`${isError ? 'error-message' : 'success-message'}`}>
                    {errorMsg}
                  </p>
                )}

                <Button
                  type="primary"
                  className="otpBtn"
                  size="large"
                  block
                  onClick={handleSendOTP}
                  loading={loading}
                >
                  {loading ? <LoadingButton /> : "Send OTP"}
                </Button>
                {
                  signupOTP ?
                    <p>
                      Already have an account?<Link to='' onClick={closeSignup} > Login</Link>{" "}
                    </p>
                    :
                    <p>
                      Don't have an account?

                      <Link to='' onClick={(e) => { e.preventDefault(); try { ReactGA.event({ category: 'Login', action: 'explore_presign_open' }); } catch {} setShowPreSign(true); }}>Explore</Link>{" "}

                    </p>
                }
              </div>
            </section>
          </>
        )
      }
      {
        showOTPBox && (
          <div className="otp-container">
            {/* OTP Header */}
            <div className="otp-header">
              <h1 className="otp-title">Login with OTP</h1>
              <h2 className="otp-subtitle">Enter OTP</h2>
            </div>

            {/* OTP Input Form */}
            <div className="otp-form">
              {/* OTP Input Fields */}
              <div className="otp-inputs">
                {otp.map((digit, index) => (
                  <input
                    key={index}
                    ref={(el) => (otpInputs.current[index] = el)}
                    type="text"
                    inputMode="numeric"
                    pattern="\d*"
                    maxLength={1}
                    value={digit}
                    onChange={(e) => handleChangeOTP(index, e.target.value)}
                    onKeyDown={(e) => handleKeyDown(e, index)}
                    autoComplete="off"
                    className="otp-input"
                    placeholder=""
                  />
                ))}
              </div>

              {/* OTP Instructions */}
              <div className="otp-instructions">
                <p className="phone-info">
                  Enter the OTP sent to <strong>{countryCode}{mobileNumber}</strong>
                </p>
                
                {/* Success Message */}
                {errorMsg && !isError && (
                  <div className="success-banner">
                    <span className="success-icon">✓</span>
                    <span className="success-text">{errorMsg}</span>
                  </div>
                )}

                {/* Error Message */}
                {errorMsg && isError && (
                  <div className="error-message">
                    {errorMsg}
                  </div>
                )}
              </div>

              {/* Resend OTP */}
              <div className="resend-otp">
                {resendDisabled ? (
                  <span className="resend-timer">
                    Resend OTP in <strong>{timer}</strong> seconds
                  </span>
                ) : (
                  <button 
                    type="button" 
                    onClick={handleResendOTP}
                    className="resend-link"
                  >
                    Resend OTP
                  </button>
                )}
              </div>

              {/* Login Button */}
              <div className="button-container">
                <Button
                  type="primary"
                  className="login-btn"
                  size="large"
                  onClick={handleVerifyOTP}
                  loading={loading}
                  disabled={isSuccess}
                >
                  {loading ? <LoadingButton /> : "Login"}
                </Button>
              </div>
            </div>
          </div>
        )
      }
    </div >
    <PreSignDialog
      open={showPreSign}
      onClose={() => setShowPreSign(false)}
      onSuccess={() => {
        setShowPreSign(false);
        navigate('/signup');
        onCancelDialog && onCancelDialog();
      }}
    />
    </>
  );
};

export default LoginPage;
