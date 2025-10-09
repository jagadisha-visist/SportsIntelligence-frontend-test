import React, { useEffect } from 'react'
import image3 from "./blog3Img.png"
import "./Blogs.scss"
import { useNavigate } from 'react-router-dom';
import multisports from "../BlogDetails/multisports.jpg";
import ReactGA from 'react-ga4';

export default function Blogs() {
  const navigate = useNavigate()
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  // GA: view Blogs list
  useEffect(() => {
    try { ReactGA.event({ category: 'Blogs', action: 'view' }); } catch {}
  }, []);
  const blog = [
        {
      head: "From Dirt Paths to Global Stages",
      pera: "In the heart of India's villages, a revolution is brewing. It's not just about talent anymore—it's about how....",
      ownerName: "Visist Team",
      date: "5 March 2025",
      type: [{ typeName: "Video analysis" }, { typeName: "Benefits" }],
      img: multisports,
    },
    {
      head: "Perfect Smash!",
      pera: "The badminton smash is a powerful downward attacking shot designed to end a rally or elicit a weak response from opponents. The world record for a smash is staggering 565 km/hour!...",
      ownerName: "Visist Team",
      date: "30 MAY 2024",
      type: [
        { typeName: "Grip Technique" },
        { typeName: "Positioning" },

      ],
      img: "assets/perfectSmash.jpg",
    },
    {
      head: "The Power of Video Analysis in Sports",
      pera: "Video analysis is a transformative tool for athletes and coaches aiming to enhance performance and strategy. By reviewing game footage, you can spot..",
      ownerName: "Visist Team",
      date: "2 JUNE 2024",
      type: [
        { typeName: "Video Analysis" },
        { typeName: "Benefits" },

      ],
      img: "assets/powerOfVideoAna.png",
    },
    {
      head: "VIDEO ANALYSIS IN PERFORMANCE SPORTS",
      pera: "Video analysis has become an integral tool for sports coaches and athletes to enhance performance. Here are four....",
      ownerName: "Visist Team",
      date: "28 JUNE 2024",
      type: [
        { typeName: "Video Analysis" },
        { typeName: "Benefits" },

      ],
      img: image3,
    },
  ];

  const handleClick = (index) => {
    try { ReactGA.event({ category: 'Blogs', action: 'blog_open', label: String(index + 1) }); } catch {}
    navigate(`/blogdetails/${index + 1}`);
  }


  return (
    <div>
      <section className="blog">
        <div className="container">
          <div className="heading">
            <h1>Blog</h1>
          </div>
        </div>
      </section>
      <section className='blog_box'>
        <div className='container'>
          <div className="blog_container">
            {blog.map((ele, index) => (
              <div className="box">
                <div className="item" key={index} onClick={() => handleClick(index)}>
                  <img src={ele.img} alt="" />
                  <div className="blg_info">
                    <h5 >{ele.date}</h5>
                    <ul>
                      {ele.type.map((i, idx) => (
                        <li key={idx}>{i.typeName}</li>
                      ))}
                    </ul>
                    <h2>{ele.head}</h2>
                    <p>{ele.pera}</p>
                    <div className="ownerInfo">
                      <h6>Written by</h6>
                      <h3>{ele.ownerName}</h3>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}
