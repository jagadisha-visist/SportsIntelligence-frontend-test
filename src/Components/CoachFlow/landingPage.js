import React, { useState , useEffect} from 'react';
import './landing.scss';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { getUserProfile } from '../../redux/network/userApi';
import ReactGA from 'react-ga4';


export default function LandingPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const jwtToken = localStorage.getItem("BQS_TOKEN");
  const userData = useSelector((state) => state.user.profile);
  //const exclusiveFeaturesList = useSelector((state) => state.user.profile);
  const [isAcademyReportsLinkDisabled, setIsAcademyReportsLinkDisabled] = useState(!(userData?.value?.exclusiveFeaturesList?.some((feature) => (feature.exclusiveFeatureName === 'Generate AI Feedback'))));


  const toggleMenu = () => {
    setIsMenuOpen(!isMenuOpen);
  };

  // useEffect(() => {

  //   setIsAcademyReportsLinkDisabled(!localStorage.getItem("exclusiveFeaturesEnabled")?.includes('Generate AI Feedback') );

  // }, []);
  
  //to get remainingReviews
  useEffect(() => {
      if (jwtToken) {
        console.log("calling dispatcher");
        dispatch(getUserProfile(jwtToken))
      }
  }, [jwtToken, dispatch])

  // GA: pageview for Coach Flow routes under landing
  useEffect(() => {
    try {
      ReactGA.send({ hitType: 'pageview', page: pathname, title: 'Coach Flow' });
    } catch {}
  }, [pathname]);
  
  useEffect(() => {
    setIsAcademyReportsLinkDisabled(!(userData?.value?.exclusiveFeaturesList?.some((feature) => (feature.exclusiveFeatureName === 'Generate AI Feedback'))));
  }, [userData]);


  const sidemenu = [
    { url: 'pending-video', name: 'Video Queue' }, 
    { url: 'reviewd-video', name: 'My Reviews' },
    !isAcademyReportsLinkDisabled && { url: 'academy-reports', name: 'Academy Reports' },
    { url: '/playground', name: "SmartJournal Playground", external: true },
  ].filter(Boolean); ;


  const handleButtonClick = (name) => {
    alert(`Button clicked for ${name}`);
  };

  return (
    <div className='wrp'>
      {/* Hamburger Menu Icon */}
      {/* Sidebar */}
      <nav className={`sidenav ${isMenuOpen ? 'open' : ''}`}>
        {/* <button className='hamburger-menu' onClick={toggleMenu}>
          <i className={`fa-solid ${isMenuOpen ? 'fa-times' : 'fa-bars'}`}></i>
        </button> */}
        <ul>
          {sidemenu.map((ele, index) => (
            <li key={index} className='menu-item'>
              {ele.external ? (
                <button 
                  onClick={() => navigate(ele.url)}
                  className="nav-button"
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'inherit',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    width: '100%',
                    textAlign: 'left',
                    fontSize: 'inherit',
                    fontWeight: '500',
                    textDecoration: 'none'
                  }}
                >
                  {/* Shuttlecock icon replaced with image from public/playground */}
                  <img
                    src="/playground/shuttles.png"
                    alt="Shuttlecock"
                    style={{ width: '20px', height: '20px', marginRight: '5px',marginLeft: '13px', display: 'inline-block', verticalAlign: 'middle' }}
                  />
                  {ele.name}
                </button>
              ) : (
                <NavLink to={ele.url} className={({ isActive }) => isActive ? "active" : ""}>
                  <i className="fa-solid fa-video"></i>
                  {ele.name}
                </NavLink>
              )}
            </li>
          ))}
        </ul>
      </nav>

      {/* Main Content */}
      <div className='content'>
      <div className="toggle_button" onClick={toggleMenu}>
          <button
            // onClick={myFunction}
            className={isMenuOpen ? "menuicons" : ""}
          >
            <span></span>
            <span></span>
            <span></span>
          </button>
        </div>
        <div style={{ padding: '0 2rem' }}>
          <Outlet />
        </div>
      </div>
    </div>
  );
}
