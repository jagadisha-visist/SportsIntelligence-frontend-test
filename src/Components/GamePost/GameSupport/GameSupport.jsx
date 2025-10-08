import React, { useEffect } from 'react'
import styles from './GameSupport.module.scss'
import ReactGA from 'react-ga4';

const GameSupport = () => {
    useEffect(() => {
        try { ReactGA.send({ hitType: 'pageview', page: '/game-posts/game-support', title: 'Game Support' }); } catch {}
    }, []);
    return (
        <div className={styles.support_container}>
            <p>
                If you have further questions or feedback or need support, please email us at
            </p>
            <p><a href="mailto:support@visist.ai">support@visist.ai</a></p>
        </div>
    )
}

export default GameSupport