import React from 'react';

const Athlete = ({ price, duration }) => {
  const paidFeatures = [
    "50 GB Free Space.",
    "4 Feedback reports Per Month.",
  ];

  return (
    <div>
      <fieldset className="box-2">
      {duration === "Quarterly" && (
          <legend className="popular-badge">POPULAR</legend>
        )}
        <h2>{duration}</h2>
        <span>
          <span className="rupee">&#8377; {price}</span>
        </span>
        {/* <p className="head-start">Take Your Training To The Next Level</p> */}
        <hr className="light-line" />
        <div className="features">
          <p>Features</p>
          <ul>
            {paidFeatures.map((val, index) => (
              <li key={index}>{val}</li>
            ))}
          </ul>
          <button style={{ marginTop: '10px', marginBottom: '20px' }}>
          <span>Buy Now</span> <span className="greater">&gt;</span>
        </button>
        </div>
      </fieldset>
    </div>
  );
};

export default Athlete;
