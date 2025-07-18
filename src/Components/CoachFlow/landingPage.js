import React, { useState , useEffect} from 'react';
import './landing.scss';
import { NavLink, Outlet } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { getUserProfile } from '../../redux/network/userApi';


export default function LandingPage() {
  const dispatch = useDispatch();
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
                              <NavLink to={ele.url} className={({ isActive }) => isActive ? "active" : ""}>
                <i className="fa-solid fa-video"></i>
                {ele.name}
              </NavLink>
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
