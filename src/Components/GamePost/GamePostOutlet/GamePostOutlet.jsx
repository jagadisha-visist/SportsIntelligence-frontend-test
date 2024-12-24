import React from 'react'
import GamePostSidebar from '../GamePostSidebar/GamePostSidebar'
import { Outlet } from 'react-router-dom'
import styles from './GamePostOutlet.module.scss'

const GamePostOutlet = () => {
    return (
        <div className={styles.GamePostOutlet}>
            <div className={styles.sidebar}>
                <GamePostSidebar />
            </div>
            <div className={styles.Outlet}>

                <Outlet />
            </div>
        </div>
    )
}

export default GamePostOutlet