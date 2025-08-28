import React, { useEffect } from 'react'
import './About.scss'
import {
  useNavigate,
} from "react-router-dom";

const About = () => {
    const navigate = useNavigate();
    const handleOnClickTrial = () => {
      navigate("/");
    };
  return (
    <section className="bg-gray-100 py-16 px-6">
      {/* Heading Section */}
      <div className="container">
         <div className="heading pb-5 text-start">
         <h1 className="text-[6rem] font-black uppercase leading-[104px] text-primary_color">About Us</h1>
         </div>
        <p className="text-[#1E1E1E] mt-4 font-medium text-center">
          VISIST.AI is transforming the future of sports training through our
          pioneering AI-powered platform. We deliver intelligent assessment
          tools that create value across the entire sports ecosystem.
        </p>
      </div>

      {/* Grid Layout */}
      <div className="flex flex-col gap-10 max-w-6xl mx-auto">
        {/* For Coaches - Image Left */}
        <div className="flex flex-col md:flex-row gap-0 items-center relative">
          <div className="w-full md:w-1/2 lg:w-3/5 relative mb-8 md:mb-0">
            <img
              src="assets/coach.png"
              alt="Coaches"
              className="rounded-lg shadow-md w-3/4 mx-auto"
            />
          </div>
          <div className="w-4/5 mx-auto -mt-8 md:-mt-10 md:mt-0 md:w-1/2 bg-white p-4 md:p-6 shadow-lg rounded-md relative md:absolute md:right-4 md:top-1/2 md:transform md:-translate-y-1/2 md:z-10 text-center md:!text-left">
            <h3 className="text-lg font-semibold text-gray-900">For Coaches</h3>
            <p className="text-gray-700 mt-2">
              We provide data-driven insights that enhance training precision
              and effectiveness, allowing them to focus on what matters most—
              developing athletes.
            </p>
          </div>
        </div>

        {/* For Athletes - Image Right */}
        <div className="flex flex-col md:flex-row-reverse gap-0 items-center relative mt-10 md:mt-16">
          <div className="w-full md:w-1/2 lg:w-3/5 relative mb-8 md:mb-0">
            <img
              src="assets/coach2.png"
              alt="Athletes"
              className="rounded-lg shadow-md w-3/4 mx-auto"
            />
          </div>
          <div className="w-4/5 mx-auto -mt-8 md:-mt-10 md:mt-0 md:w-1/2 bg-white p-4 md:p-6 shadow-lg rounded-md relative md:absolute md:left-4 md:top-1/2 md:transform md:-translate-y-1/2 md:z-10 text-center md:!text-left">
            <h3 className="text-lg font-semibold text-gray-900">
              For Athletes
            </h3>
            <p className="text-gray-700 mt-2">
              We offer a personal, lifelong smart video journal that tracks
              progress, highlights improvements, and creates a comprehensive
              record of their athletic journey.
            </p>
          </div>
        </div>

        {/* For Academies - Image Left */}
        <div className="flex flex-col md:flex-row gap-0 items-center relative mt-10 md:mt-16">
          <div className="w-full md:w-1/2 lg:w-3/5 relative mb-8 md:mb-0">
            <img
              src="assets/coach3.png"
              alt="Academies"
              className="rounded-lg shadow-md w-3/4 mx-auto"
            />
          </div>
          <div className="w-4/5 mx-auto -mt-8 md:-mt-10 md:mt-0 md:w-1/2 bg-white p-4 md:p-6 shadow-lg rounded-md relative md:absolute md:right-4 md:top-1/2 md:transform md:-translate-y-1/2 md:z-10 text-center md:!text-left">
            <h3 className="text-lg font-semibold text-gray-900">
              For Academies
            </h3>
            <p className="text-gray-700 mt-2">
              Our AI-powered platform streamlines coaching workflows,
              standardizes skill assessments, and enhances talent
              identification—turning complex processes into seamless
              experiences.
            </p>
          </div>
        </div>

        {/* For Parents - Image Right */}
        <div className="flex flex-col md:flex-row-reverse gap-0 items-center relative mt-10 md:mt-16">
          <div className="w-full md:w-1/2 lg:w-3/5 relative mb-8 md:mb-0">
            <img
              src="assets/coach4.png"
              alt="Parents"
              className="rounded-lg shadow-md w-3/4 mx-auto"
            />
          </div>
          <div className="w-4/5 mx-auto -mt-8 md:-mt-10 md:mt-0 md:w-1/2 bg-white p-4 md:p-6 shadow-lg rounded-md relative md:absolute md:left-4 md:top-1/2 md:transform md:-translate-y-1/2 md:z-10 text-center md:!text-left">
            <h3 className="text-lg font-semibold text-gray-900">For Parents</h3>
            <p className="text-gray-700 mt-2">
              We deliver engaging, in-depth insights into their child's athletic
              development, empowering them to make informed decisions about
              training investments and career pathways.
            </p>
          </div>
        </div>
        <p className="text-[#1E1E1E] mt-4 font-medium text-center">
          At VISIST.AI, we're not just building technology; we're creating the
          foundation for more successful athletic journeys—one insight at a
          time.
        </p>
      </div>

      {/* Call-to-Action Section */}
      <div className="bg-[#329633] text-white rounded-lg py-8 md:py-12 px-6 md:px-12 mt-16 mx-auto w-full md:w-4/5 lg:w-3/4 flex flex-col md:flex-row items-center justify-between gap-6 md:gap-12">
        <div className="text-center md:text-left mb-6 md:mb-0 md:w-2/3">
          <h3 className="text-xl md:text-2xl font-bold">
            Ready to <span className="uppercase">Transform</span> your game?
          </h3>
          <p className="mt-3 text-sm md:text-base md:pr-8 max-w-2xl">
            Transform your game with instant access to your training and match
            videos, powered by Our Visual Intelligence Platform. Get continuous,
            in-depth feedback that elevates your performance to the Next Level!
          </p>
        </div>
        <button onClick={handleOnClickTrial} className="bg-white text-green-700 font-semibold px-6 py-3 rounded-md shadow-md hover:bg-gray-200 w-full md:w-1/3 lg:w-1/4 text-center transition-colors duration-300">
          Start your FREE Trial
        </button>
      </div>
    </section>
  );
};

export default About