import React from 'react'
import styles from './GameSupport.module.scss'

const GameSupport = () => {
    return (
        <div className={styles.support_container}>
            <p>
                If you have questions, we have answers for you here. In case we don’t, please feel free to reach out to us at
            </p>
            <p><a href="mailto:info@visist.a">info@visist.ai</a></p>
        </div>
    )
}

export default GameSupport