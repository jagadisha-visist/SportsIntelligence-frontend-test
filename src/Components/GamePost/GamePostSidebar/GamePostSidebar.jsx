import React from 'react'
import styles from './GamePostSidebar.module.scss'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { Avatar } from '@mui/material'
import { useDispatch } from 'react-redux';
import { setUploadGuidelineVideoDialogOpen } from '../../../redux/reducers/loginSlice';
import UploadGuidelineVideoModel from '../../UploadGuidelineVideoModel/UploadGuidelineVideoModel';

const guidelines = [
  {
    id: "1",
    guideline:
      "Position camera 2.5m behind baseline (or as far back as possible). \nUse tripod at 1.5-2m height for stability. Select phone with wide angle zoom of 0.6x or less. Record in landscape mode",
  },
  {
    id: "2",
    guideline:
      "Use bright, even lighting. Keep court clear of obstructions.",
  },
  {
    id: "3",
    guideline:
      "Format: MP4 (Android) or MOV (iOS). Resolution: 1080p at 30fps. Maximum size: 300MB.\n Ensure auto-rotate is set to ON while recording",
  },
  {
    id: "4",
    guideline:
      "For the best results use chrome browser for Android and safari browser for iphone. Submit directly through Visist.ai app",
  },
];

const GamePostSidebar = ({isMenuOpen, toggleMenu}) => {
    const dispatch = useDispatch()
    const { pathname } = useLocation()
    const isGameVideoPath = pathname.includes("game-videos")

    const handleOpenUploadVideoGuidelineDialog = () => {
        dispatch(setUploadGuidelineVideoDialogOpen(true))
    }

    return (
        <div className={`${styles.GamePostSidebar} ${isMenuOpen ? styles.open : ''}`}>
            <ul >
                <li>
                    <NavLink
                        to="game-videos"
                        onClick={toggleMenu}
                        className={({ isActive }) => (isActive ? styles.active : "")}
                    >
                        <i className="fa-solid fa-video"></i>
                        Videos</NavLink>
                </li>
                <li>
                    <NavLink
                        to="game-reports"
                        onClick={toggleMenu}
                        className={({ isActive }) => (isActive ? styles.active : "")}
                    >
                        <i className="fa-solid fa-bars"></i>
                        Reports</NavLink>
                </li>
                <li>
                    <NavLink
                        to="game-membership"
                        onClick={toggleMenu}
                        className={({ isActive }) => (isActive ? styles.active : "")}>
                        <i className="fa-solid fa-desktop"></i>
                        Membership
                    </NavLink>
                </li>
                <li>
                    <NavLink
                        to="game-supports"
                        onClick={toggleMenu}
                        className={({ isActive }) => (isActive ? styles.active : "")}
                    >
                        <i className="fa-solid fa-phone"></i>
                        Support</NavLink>
                </li>
            </ul>

            {
                isGameVideoPath &&
                <div className={styles.guideline_video_wrap}>
                    <div className={styles.content_wrap}>
                        <div className={styles.header}>
                            <h2>Guidelines to Record and Upload</h2>
                        </div>
                        <div className={styles.content}>
                            <div className={styles.guidelines_wrp}>
                                {guidelines.map((ele) => {
                                    return (
                                        <div key={ele.id} className={styles.guidelines_list}>
                                            <Avatar
                                                sx={{
                                                    width: {
                                                        xs: "2px",
                                                        md: "4px",
                                                        lg: "6px"
                                                    },
                                                    height: {
                                                        xs: "2px",
                                                        md: "4px",
                                                        lg: "6px"
                                                    },
                                                    padding: {
                                                        xs: "10px",
                                                        md: "12px",
                                                        lg: "14px"
                                                    },
                                                    backgroundColor: "#247E45"
                                                }}
                                            >
                                                {ele.id}
                                            </Avatar>

                                            <p>{ele.guideline}</p>
                                        </div>
                                    );
                                })}
                            </div>

                            <div className={styles.bottom_wrap}>
                                <p onClick={handleOpenUploadVideoGuidelineDialog}>or <Link>Watch the guideline video <i className="fa-solid fa-arrow-up-right-from-square"></i></Link></p>
                            </div>
                        </div>

                    </div>
                </div>
            }

            <UploadGuidelineVideoModel />

        </div>
    )
}

export default GamePostSidebar