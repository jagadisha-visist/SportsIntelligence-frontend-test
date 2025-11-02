import React, { useState, useEffect, useRef } from 'react';
import { Link, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { Button, Dialog, DialogTitle, DialogContent, DialogActions, Avatar, Alert, Menu, MenuItem } from '@mui/material';
import './Nav.scss';
import LoginPage from '../Login/Login';
import { getUserProfile, userLogout } from '../../redux/network/userApi';
import { useDispatch, useSelector } from 'react-redux';
import { setAlertMessage, setAlertType } from '../../redux/reducers/alertSlice';
import { setIsLoginDialog } from '../../redux/reducers/loginSlice';
import { clear_User } from '../../redux/reducers/userSlice';
import logoSvg from './logo.svg';
import Tooltip, { tooltipClasses } from '@mui/material/Tooltip';
import { styled } from '@mui/material/styles';
import ReactGA from 'react-ga4';

const LightTooltip = styled(({ className, ...props }) => (
  <Tooltip {...props} classes={{ popper: className }} />
))(({ theme }) => ({
  [`& .${tooltipClasses.tooltip}`]: {
    backgroundColor: theme.palette.common.white,
    color: 'rgba(0, 0, 0, 0.87)',
    boxShadow: theme.shadows[1],
    fontSize: 14,
  },
}));

export default function Nav() {
  const navigate = useNavigate();
  const location = useLocation();
  const isSignupRoute = location.pathname === '/signup';
  const isPlaygroundRoute = location.pathname === '/playground';
  const { isLoginDialog } = useSelector(state => state.login);
  const [openDialog, setOpenDialog] = useState(false);
  const [token, setToken] = useState("");
  const jwtToken = localStorage.getItem("BQS_TOKEN");
  const env = process.env.REACT_APP_ENV;
  const dispatch = useDispatch();
  const alertData = useSelector(state => state.alert);
  const { alertMessage, alertType } = alertData;
  const [anchorEl, setAnchorEl] = useState(null);
  const [dropdownVisible, setDropdownVisible] = useState(false);
  const [selectedRole, setSelectedRole] = useState(null);
  const [standaloneData, setStandaloneData] = useState({});
  const [colorChange, setColorChange] = useState(false);

  const userData = useSelector((state) => state.user.profile);
  const { value } = userData;
  const { profileData } = value;
  const firstName = profileData?.name?.firstName;
  const profilePic = profileData?.profilePic;
  const userRole = localStorage.getItem('BQS_ROLE');

  const profileRef = useRef(null);

  useEffect(() => {
    // Do not show login dialog over the signup page or playground page
    if (isSignupRoute || isPlaygroundRoute) {
      setOpenDialog(false);
      return;
    }
    setOpenDialog(isLoginDialog);
  }, [isLoginDialog, isSignupRoute, isPlaygroundRoute]);

  useEffect(() => {
    if (alertMessage && alertType) {
      const redirectTimeout = setTimeout(() => {
        dispatch(setAlertMessage(""));
        dispatch(setAlertType(""));
      }, alertData.alertTime);
      return () => clearTimeout(redirectTimeout);
    }
  }, [alertMessage, alertType, dispatch]);

  useEffect(() => {
    if (!jwtToken || env === "standalone" || isSignupRoute) return;
    const hash = typeof window !== 'undefined' ? window.location.hash || '' : '';
    if (hash.includes('update-profile') && hash.includes('biginId=')) return;
    dispatch(getUserProfile(jwtToken));
  }, [jwtToken, dispatch, env, isSignupRoute]);

  useEffect(() => {
    const changeNavbarColor = () => {
      setColorChange(window.scrollY >= 15);
    };
    window.addEventListener("scroll", changeNavbarColor);
    return () => window.removeEventListener("scroll", changeNavbarColor);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setAnchorEl(null);
        setDropdownVisible(false);
      } else if (!isSignupRoute && !isPlaygroundRoute && profileRef.current && profileRef.current.contains(event.target) && !jwtToken) {
        // Ensure login dialog opens if not logged in, except on signup route
        dispatch(setIsLoginDialog(true));
      }
    };

    document.addEventListener("click", handleClickOutside);
    return () => {
      document.removeEventListener("click", handleClickOutside);
    };
  }, [jwtToken, dispatch, isSignupRoute, isPlaygroundRoute]);

  const handleCloseDialog = () => {
    dispatch(setIsLoginDialog(false));
    setOpenDialog(false);
  };

  const handleOnClickLogo = () => {
    try { ReactGA.event({ category: 'Nav', action: 'logo_click' }); } catch {}
    navigate("/");
  };

  const handleLoginClick = (e) => {
    e.preventDefault();
    e.stopPropagation(); // Prevent event from bubbling up
    try { ReactGA.event({ category: 'Nav', action: 'profile_click' }); } catch {}
    // If Explore Playground (trial) user on playground, go straight to Sign Up
    try {
      const isTrialExplore = sessionStorage.getItem('PG_TRIAL_MODE') === '1';
      if (!jwtToken && isPlaygroundRoute && isTrialExplore) {
        sessionStorage.setItem('openPreSignOnReturn','1');
        sessionStorage.setItem('openPreSignStep','3');
        try { ReactGA.event({ category: 'Nav', action: 'signup_redirect_from_playground' }); } catch {}
        navigate('/signup');
        return;
      }
    } catch {}
    if (isSignupRoute) {
      // Do not open login dialog from Nav while signing up
      return;
    }
    if (jwtToken) {
      try { ReactGA.event({ category: 'Nav', action: 'account_menu_toggle', label: window.innerWidth > 768 ? 'desktop' : 'mobile' }); } catch {}
      if (window.innerWidth > 768) {
        setAnchorEl(anchorEl ? null : e.currentTarget); // Toggle Menu
      } else {
        setDropdownVisible(!dropdownVisible);
      }
    } else {
      try { ReactGA.event({ category: 'Auth', action: 'login_open' }); } catch {}
      dispatch(setIsLoginDialog(true));
    }
  };

  const generateToken = () => {
    const userID = "user123";
    const newToken = btoa(`${Date.now()}-${Math.random()}`);
    localStorage.setItem("BQS_TOKEN", newToken);
    localStorage.setItem("BQS__ID", userID);
    setToken(newToken);
  };

  const chooseUsers = (e) => {
    e.stopPropagation();
    setDropdownVisible(!dropdownVisible);
    if (!localStorage.getItem("BQS_TOKEN")) {
      generateToken();
    }
  };

  const selectRole = (role) => {
    const userID = localStorage.getItem("BQS__ID");
    const data = {
      userRole: role,
      id: userID,
      token: localStorage.getItem("BQS_TOKEN"),
    };
    setStandaloneData(data);
    setSelectedRole(role);
    setDropdownVisible(false);
  };

  const handleClick = (event) => {
    event.stopPropagation();
    setAnchorEl(event.currentTarget);
  };

  const handleClose = () => {
    setAnchorEl(null);
  };

  const handleLogout = () => {
    try { ReactGA.event({ category: 'Auth', action: 'logout' }); } catch {}
    userLogout(jwtToken)
      .then(res => res.json())
      .then(() => {
        localStorage.clear();
        dispatch(clear_User());
        dispatch(setIsLoginDialog(true));
        navigate("/");
      })
      .catch(() => {
        localStorage.clear();
        dispatch(clear_User());
        dispatch(setIsLoginDialog(true));
        navigate("/");
      })
      .finally(() => setAnchorEl(null));
  };

  const ProfileIcon = () => (
    <svg
      viewBox="0 0 53 53"
      fill="#FFFFFF"
      xmlns="http://www.w3.org/2000/svg"
      width="40"
      height="40"
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M8.61799 43.2478L10.1688 41.9365C12.5603 40.2146 15.0982 38.8538 17.7823 37.854C20.4646 36.8524 23.3701 36.3516 26.4988 36.3516C29.6256 36.3516 32.5311 36.8524 35.2153 37.854C37.8975 38.8538 40.4354 40.2137 42.8288 41.9337L44.3407 43.2918C48.4698 38.9064 51 32.9987 51 26.5C51 12.969 40.031 2 26.5 2C12.969 2 2 12.969 2 26.5C2 32.977 4.51336 38.8669 8.61799 43.2478ZM53 26.5C53 41.1355 41.1355 53 26.5 53C11.8645 53 0 41.1355 0 26.5C0 11.8645 11.8645 0 26.5 0C41.1355 0 53 11.8645 53 26.5ZM20.5003 25.4666C22.1303 27.0948 24.1298 27.9088 26.4988 27.9088C28.8679 27.9088 30.8674 27.0948 32.4974 25.4666C34.1255 23.8366 34.9396 21.8371 34.9396 19.4681C34.9396 17.0991 34.1255 15.0995 32.4974 13.4695C30.8674 11.8414 28.8679 11.0273 26.4988 11.0273C24.1298 11.0273 22.1303 11.8414 20.5003 13.4695C18.8722 15.0995 18.0581 17.0991 18.0581 19.4681C18.0581 21.8371 18.8722 23.8366 20.5003 25.4666Z"
      />
    </svg>
  );

  const MobileProfileIcon = () => (
    <svg
      viewBox="0 0 53 53"
      fill="#FFFFFF"
      xmlns="http://www.w3.org/2000/svg"
      width="30"
      height="30"
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M8.61799 43.2478L10.1688 41.9365C12.5603 40.2146 15.0982 38.8538 17.7823 37.854C20.4646 36.8524 23.3701 36.3516 26.4988 36.3516C29.6256 36.3516 32.5311 36.8524 35.2153 37.854C37.8975 38.8538 40.4354 40.2137 42.8288 41.9337L44.3407 43.2918C48.4698 38.9064 51 32.9987 51 26.5C51 12.969 40.031 2 26.5 2C12.969 2 2 12.969 2 26.5C2 32.977 4.51336 38.8669 8.61799 43.2478ZM53 26.5C53 41.1355 41.1355 53 26.5 53C11.8645 53 0 41.1355 0 26.5C0 11.8645 11.8645 0 26.5 0C41.1355 0 53 11.8645 53 26.5ZM20.5003 25.4666C22.1303 27.0948 24.1298 27.9088 26.4988 27.9088C28.8679 27.9088 30.8674 27.0948 32.4974 25.4666C34.1255 23.8366 34.9396 21.8371 34.9396 19.4681C34.9396 17.0991 34.1255 15.0995 32.4974 13.4695C30.8674 11.8414 28.8679 11.0273 26.4988 11.0273C24.1298 11.0273 22.1303 11.8414 20.5003 13.4695C18.8722 15.0995 18.0581 17.0991 18.0581 19.4681C18.0581 21.8371 18.8722 23.8366 20.5003 25.4666Z"
      />
    </svg>
  );

  return (
    <>
      <nav className="nav">
        <div className="nav_wrp">
          <div className="logo" onClick={handleOnClickLogo}>
            <img src={logoSvg} alt="logo" />
          </div>
          <div className="alertContainer">
            {alertMessage && alertType && (
              <Alert severity={alertType} sx={{ zIndex: '9999' }}>
                {alertMessage}
              </Alert>
            )}
          </div>
          <div className="menuContainer">
            <div className="menu">
              {env === "standalone" ? (
                <ul>
                  {standaloneData.userRole === "Player" && (
                    <li>
                      <NavLink to="/game-posts" onClick={() => { try { ReactGA.event({ category: 'Nav', action: 'nav_click', label: 'my_videos' }); } catch {} }}>My Videos</NavLink>
                    </li>
                  )}
                  {standaloneData.userRole === "Coach" && (
                    <li>
                      <NavLink to="/coach_flow" onClick={() => { try { ReactGA.event({ category: 'Nav', action: 'nav_click', label: 'my_reviews' }); } catch {} }}>My Reviews</NavLink>
                    </li>
                  )}
                </ul>
              ) : (
                <ul>
                  {userRole === "player" && (
                    <li>
                      <NavLink to="/game-posts" onClick={() => { try { ReactGA.event({ category: 'Nav', action: 'nav_click', label: 'my_journal' }); } catch {} }}>My Journal</NavLink>
                    </li>
                  )}
                  {userRole === "coach" && (
                    <li>
                      <NavLink to="/coach_flow" onClick={() => { try { ReactGA.event({ category: 'Nav', action: 'nav_click', label: 'my_dashboard' }); } catch {} }}>My Dashboard</NavLink>
                    </li>
                  )}
                </ul>
              )}
            </div>
            <div className="profile-container" onClick={env === "standalone" ? chooseUsers : handleLoginClick} ref={profileRef} style={{ zIndex: 1000 }}>
              <LightTooltip title={
                (() => {
                  if (env === 'standalone') return (selectedRole || 'Login');
                  try {
                    const isTrialExplore = sessionStorage.getItem('PG_TRIAL_MODE') === '1';
                    if (!jwtToken && isPlaygroundRoute && isTrialExplore) return 'Sign Up';
                  } catch {}
                  return (jwtToken && firstName ? firstName : 'Login');
                })()
              } placement="bottom-end">
                <div className="profile-info">
                  {profilePic ? (
                    <Avatar src={profilePic} alt="Profile" sx={{ width: 40, height: 40 }} />
                  ) : env === "standalone" ? (
                    <ProfileIcon />
                  ) : (
                    <ProfileIcon />
                  )}
                  <div className="profile-text">
                    <div className="profile-name-wrapper">
                      <span className="profile-name">{
                        (() => {
                          if (env === 'standalone') return (selectedRole || 'Login');
                          try {
                            const isTrialExplore = sessionStorage.getItem('PG_TRIAL_MODE') === '1';
                            if (!jwtToken && isPlaygroundRoute && isTrialExplore) return 'Sign Up';
                          } catch {}
                          return (jwtToken ? (firstName || 'Account') : 'Login');
                        })()
                      }</span>
                      {(jwtToken || env === "standalone") && (
                        <svg className="dropdown-arrow" width="12" height="12" viewBox="0 0 12 12" fill="none" xmlns="http://www.w3.org/2000/svg">
                          <path d="M2 4L6 8L10 4" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                        </svg>
                      )}
                    </div>
                    {(
                      env === "standalone"
                        ? (selectedRole && standaloneData.userRole)
                        : (jwtToken && firstName && userRole)
                      ) && (
                        <span className="profile-role">{(env === "standalone" ? standaloneData.userRole : userRole)?.charAt(0).toUpperCase() + (env === "standalone" ? standaloneData.userRole : userRole)?.slice(1)}</span>
                    )}
                  </div>
                </div>
              </LightTooltip>
              {jwtToken && window.innerWidth > 768 && (
                <Menu
                  id="basic-menu"
                  anchorEl={anchorEl}
                  open={Boolean(anchorEl)}
                  onClose={handleClose}
                  MenuListProps={{ 'aria-labelledby': 'basic-button' }}
                  className="logout_menu"
                  style={{ zIndex: 1100 }}
                >
                  {/* Only show Edit Profile if not coach */}
                  {userRole !== 'coach' && (
                    <MenuItem onClick={() => { navigate("/profile/personal_details"); handleClose(); }}>
                      <Link to="/profile/personal_details" style={{ textDecoration: "none", color: "black" }}>
                        <svg width="26px" height="24px" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                          <path d="M21.2799 6.40005L11.7399 15.94C10.7899 16.89 7.96987 17.33 7.33987 16.7C6.70987 16.07 7.13987 13.25 8.08987 12.3L17.6399 2.75002C17.8754 2.49308 18.1605 2.28654 18.4781 2.14284C18.7956 1.99914 19.139 1.92124 19.4875 1.9139C19.8359 1.90657 20.1823 1.96991 20.5056 2.10012C20.8289 2.23033 21.1225 2.42473 21.3686 2.67153C21.6147 2.91833 21.8083 3.21243 21.9376 3.53609C22.0669 3.85976 22.1294 4.20626 22.1211 4.55471C22.1128 4.90316 22.0339 5.24635 21.8894 5.5635C21.7448 5.88065 21.5375 6.16524 21.2799 6.40005V6.40005Z" stroke="#000000" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                          <path d="M11 4H6C4.93913 4 3.92178 4.42142 3.17163 5.17157C2.42149 5.92172 2 6.93913 2 8V18C2 19.0609 2.42149 20.0783 3.17163 20.8284C3.92178 21.5786 4.93913 22 6 22H17C19.21 22 20 20.2 20 18V13" stroke="#000000" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                        <span style={{ fontSize: "18px" }}>Edit Profile</span>
                      </Link>
                    </MenuItem>
                  )}
                  <MenuItem onClick={handleLogout}>
                    <Link style={{ textDecoration: "none", color: "black" }}>
                      <svg width="28px" height="28px" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M12 20C7.58172 20 4 16.4183 4 12C4 7.58172 7.58172 4 12 4" stroke="#1C274C" strokeWidth="1.5" strokeLinecap="round" />
                        <path d="M10 12H20M20 12L17 9M20 12L17 15" stroke="#1C274C" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                      <span style={{ fontSize: "18px" }}>Log Out</span>
                    </Link>
                  </MenuItem>
                </Menu>
              )}
            </div>
          </div>
        </div>
      </nav>
      <Dialog open={openDialog && !isSignupRoute && !isPlaygroundRoute} onClose={handleCloseDialog}>
        <DialogTitle style={{ textAlign: "end" }}>
          <Button onClick={handleCloseDialog} sx={{ fontSize: { xs: '14px', sm: '18px', md: '20px', lg: '24px' }, color: "#000000" }}>
            <i className="fa-solid fa-xmark"></i>
          </Button>
        </DialogTitle>
        <DialogContent>
          <LoginPage onCancelDialog={handleCloseDialog} />
        </DialogContent>
        <DialogActions></DialogActions>
      </Dialog>
      <header className={`mobile_nav ${colorChange ? "colorChange" : ""}`}>
        <div className="nav_bar">
          <div className="logo">
            <Link to="/" onClick={handleOnClickLogo}>
              <img src={logoSvg} alt="logo" />
            </Link>
          </div>
          <div className="profile-container" onClick={handleLoginClick} ref={profileRef} style={{ zIndex: 1000 }}>
            <LightTooltip title={(() => { try { const isTrialExplore = sessionStorage.getItem('PG_TRIAL_MODE') === '1'; if (!jwtToken && isPlaygroundRoute && isTrialExplore) return 'Sign Up'; } catch {} return ((jwtToken && firstName) ? firstName : 'Login'); })()} placement="bottom-end">
              <div className="profile-info">
                {profilePic ? (
                  <Avatar src={profilePic} alt="Profile" sx={{ width: 30, height: 30 }} />
                ) : (
                  <MobileProfileIcon />
                )}
                <div className="profile-text">
                  <div className="profile-name-wrapper">
                    <span className="profile-name">{(() => { try { const isTrialExplore = sessionStorage.getItem('PG_TRIAL_MODE') === '1'; if (!jwtToken && isPlaygroundRoute && isTrialExplore) return 'Sign Up'; } catch {} return (jwtToken ? (firstName || 'Account') : 'Login'); })()}</span>
                    {jwtToken && (
                      <svg className={`dropdown-arrow ${dropdownVisible ? 'active' : ''}`} width="12" height="12" viewBox="0 0 12 12" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M2 4L6 8L10 4" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                    )}
                  </div>
                  {jwtToken && firstName && userRole && (
                    <span className="profile-role">{userRole.charAt(0).toUpperCase() + userRole.slice(1)}</span>
                  )}
                </div>
              </div>
            </LightTooltip>
            {jwtToken && dropdownVisible && (
              <div className={`dropdown ${dropdownVisible ? 'active' : ''}`}>
                <div className="dropdown-item" onClick={() => { navigate(userRole === "player" ? "/game-posts" : "/coach_flow"); setDropdownVisible(false); }}>
                  {userRole === "player" ? "My Journal" : "My Reviews"}
                </div>
                {/* Only show Edit Profile if not coach */}
                {userRole !== 'coach' && (
                  <div className="dropdown-item" onClick={() => { navigate("/profile/personal_details"); setDropdownVisible(false); }}>
                    Edit Profile
                  </div>
                )}
                <div className="dropdown-item" onClick={() => { handleLogout(); }}>
                  Logout
                </div>
              </div>
            )}
          </div>
        </div>
      </header>
    </>
  );
}