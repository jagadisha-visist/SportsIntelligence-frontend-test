import React, { useEffect } from 'react';
import styles from './GameFeedbackOutlet.module.scss';
import GameFeedbackSidebar from '../GameFeedbackSidebar/GameFeedbackSidebar'
import { Outlet, useLocation } from 'react-router-dom';
import ReactGA from 'react-ga4';



const GameFeedbackOutlet = () => {
    const { pathname } = useLocation();

    useEffect(() => {
        try {
            ReactGA.send({ hitType: 'pageview', page: pathname, title: 'Game Feedback' });
        } catch {}
    }, [pathname]);

    return (
        <div className={styles.GameFeedbackOutlet}>
            <GameFeedbackSidebar />
            <div className={styles.hrLine}></div>
            <Outlet />
        </div>
    )
}

export default GameFeedbackOutlet