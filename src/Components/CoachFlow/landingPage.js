import React, { useState , useEffect} from 'react';
import './landing.scss';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { getUserProfile } from '../../redux/network/userApi';


export default function LandingPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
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
                  {/* Shuttlecock icon (provided design) */}
                  <svg
                    viewBox="0 0 30 140"
                    width="2em"
                    height="2em"
                    fill="#000"
                    xmlns="http://www.w3.org/2000/svg"
                    aria-hidden="true"
                    style={{ marginRight: '10px', display: 'inline-block', verticalAlign: 'middle' }}
                  >
                    {/* Feathers - 5 segments fanning out */}
                    <path d="M50 10 L30 20 L15 40 L45 80 Z" fill="#000" />
                    <path d="M50 10 L40 17 L40 40 L50 80 Z" fill="#000" />
                    <path d="M50 10 L50 15 L50 40 L50 80 Z" fill="#000" />
                    <path d="M50 10 L60 17 L60 40 L50 80 Z" fill="#000" />
                    <path d="M50 10 L70 20 L85 40 L55 80 Z" fill="#000" />

                    {/* White separator lines between feathers */}
                    <line x1="40" y1="15" x2="47" y2="75" stroke="#fff" strokeWidth="2"/>
                    <line x1="50" y1="12" x2="50" y2="75" stroke="#fff" strokeWidth="2"/>
                    <line x1="60" y1="15" x2="53" y2="75" stroke="#fff" strokeWidth="2"/>

                    {/* Binding rings */}
                    <rect x="40" y="80" width="20" height="4" rx="2" fill="#000" />
                    <rect x="39" y="87" width="22" height="4" rx="2" fill="#000" />
                    <rect x="38" y="94" width="24" height="4" rx="2" fill="#000" />

                    {/* Cork base */}
                    <ellipse cx="50" cy="106" rx="13" ry="8" fill="#000" />
                  </svg>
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
