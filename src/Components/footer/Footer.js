import React, { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import styles from "./Footer.module.scss"

export default function Footer() {
    const location = useLocation()
    const isReportsPath = location.pathname.startsWith('/reports/');
    const [currentYear, setCurrentYear] = useState('');

    const scrollToTop = () => {
        window.scrollTo({
            top: 0,
            left:0
        });
    };

    useEffect(() => {
        const year = new Date().getFullYear();
        setCurrentYear(year);
    }, []);

    if (isReportsPath) {
        return;
    } 

    return (
        <footer>
            <div className='container'>
                <div className={styles.wrp}>

                    <div className={styles.box}>
                        <h6>company</h6>
                        <ul>
                        <li><a href="/blogs">Blog</a></li>
                        <li><a href="/about">About us</a></li>
                            <li className={styles.socialIcons}>
                                <a href="https://www.linkedin.com/company/visist-ai/" target="_blank" rel="noopener noreferrer">
                                    <i className="fa-brands fa-linkedin"></i>
                                </a>
                                <a href="https://www.instagram.com/visist.ai/" target="_blank" rel="noopener noreferrer">
                                    <i className="fa-brands fa-instagram"></i>
                                </a>
                                <a href="https://x.com/visist_ai" target="_blank" rel="noopener noreferrer">
                                    <i className="fa-brands fa-twitter"></i>
                                </a>
                                <a href="https://www.facebook.com/profile.php?id=61573845208381" target="_blank" rel="noopener noreferrer">
                                    <i className="fa-brands fa-facebook"></i>
                                </a>
                            </li>
                        </ul>
                    </div>
                    <div className={styles.box}>
                        <h6>Contact US</h6>
                        <ul>
                            <li><a href="mailto:info@visist.ai">info@visist.ai</a></li>
                            <li><a href='https://maps.app.goo.gl/nHB3ehxGGAPM3T747' target='_blank' rel="noopener noreferrer">62/2-1, 8MAIN, 132 EMBASSY HERITAGE, MALLESWARAM, BENGALURU 560055 INDIA</a></li>

                        </ul>
                    </div>
                    <div className={styles.box}>
                        <h6>Legal</h6>
                        <ul>
                        <li><a href='/term_service'>Terms of Service</a></li>
                        <li><a href='/privacy_policy'>Privacy Policy</a></li>
                        </ul>
                    </div>
                    <div className={styles.box}>
                        <button onClick={scrollToTop}>Back to top <span><i className="fa-solid fa-arrow-up-long"></i></span></button>
                    </div>
                </div>
                <div className={styles.footer_btm}>
                    <div id='border'></div>
                    <p className={styles.company_name}>VISIST AI TECHNOLOGIES PRIVATE LIMITED &copy; {currentYear}</p>
                    <div id='border'></div>
                </div>
            </div>
        </footer>
    )
}
