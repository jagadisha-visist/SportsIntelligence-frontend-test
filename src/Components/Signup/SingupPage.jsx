import React, { useState } from 'react';
import axios from 'axios';
import { Dialog, DialogTitle, DialogContent, DialogActions, Button, TextField, Box } from '@mui/material';
import { POST_REGISTRATION_OTP } from '../../config/endpoints';
import "./SignupPage.scss";

const SignupPage = () => {
  let [data, setData] = useState({
    name: '',
    dob: '',
    gender: '',
    height: '',
    weight: '',
    email: '',
    coach: '',
    phone: '',
    countryCode: '+1', // default country code
  });

  let { name, dob, gender, height, weight, email, coach, phone, countryCode } = data;
  let [error, setError] = useState({ phone: '' });
  let [otpModalVisible, setOtpModalVisible] = useState(false); // state for OTP modal visibility
  let [otp, setOtp] = useState(['', '', '', '']);

  let handleChange = (e) => {
    const { name, value } = e.target;
  
    if (name === 'height' || name === 'weight') {
      const regex = /^$|^\d{1,3}(\.\d{0,2})?$/;
      if (regex.test(value) || value === '') {
        setData({ ...data, [name]: value });
      }
    } else {
      setData({ ...data, [name]: value });
    }
  
    if (name === 'phone') {
      if (!/^\d*$/.test(value)) {
        setError({ ...error, phone: 'Only numeric values are allowed' });
      } else if (value.length !== 0 && value.length !== 10) {
        setError({ ...error, phone: 'Mobile number must be 10 digits' });
      } else {
        setError({ ...error, phone: '' });
      }
    }
  };

  let submit = async (e) => {
    e.preventDefault();

    if (error.phone) {
      alert("Please fix the errors before submitting the form.");
      return;
    }

    if (!name || !dob || !gender || !height || !weight || !email || !phone) {
      alert("All fields are required.");
      return;
    }

    const obj = {
      "type": "registration",
      "phone": {
        "cc": `${countryCode}`,
        "number": `${phone}`
      }
    };

    try {
      const response = await axios.post(POST_REGISTRATION_OTP, obj, {
        headers: {
          "Content-Type": "application/json",
        },
      });

      if (response.status === 200) {
        setOtpModalVisible(true); // Show OTP input modal
        alert("OTP sent successfully!");
      }
    } catch (err) {
      console.error("Error:", err);

      if (err.response) {
        alert(`Failed to send OTP: ${err.response.data.message || "Unknown error"}`);
      } else if (err.request) {
        alert("Failed to send OTP: No response from server.");
      } else {
        alert("Failed to send OTP: An unexpected error occurred.");
      }
    }
  };
  const handleOtpChange = (value, index) => {
    const newOtp = [...otp];  // Create a new copy of the OTP array
    newOtp[index] = value.slice(0, 1);  // Only keep the first character
    setOtp(newOtp);  // Update the OTP state with the new array
  
    // Automatically focus the next input field if the current one is filled
    if (value && index < otp.length - 1) {
      const nextInput = document.getElementById(`otp-${index + 1}`);
      if (nextInput) nextInput.focus();
    }
  };
  

  const handleOtpSubmit = () => {
    // alert(`OTP entered: ${otp}`); // Replace with actual verification logic
    setOtpModalVisible(false); // Close the OTP modal after submission
  };

  return (
    <>
      <div className="personalDetails_con">
        <h1 className="heading">SIGN UP</h1>
        <form>
          <fieldset className="content_con">
            <div className="content_box">
              <div className="personal-fields-container">
                <div className='input-field-cont'>
                  <label htmlFor="name">Name</label>
                  <input
                    type="text"
                    placeholder="Enter your name ..."
                    id="name"
                    name="name"
                    value={name}
                    onChange={handleChange}
                  />
                </div>
                <div className='input-field-cont'>
                  <label htmlFor="dob">DOB</label>
                  <input
                    type="date"
                    name="dob"
                    id="dob"
                    value={dob}
                    onChange={handleChange}
                  />
                </div>
                <div className='input-field-cont'>
                  <label htmlFor="gender">Gender</label>
                  <select name="gender" id="gender" onChange={handleChange}>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="others">Others</option>
                  </select>
                </div>
                <div className='input-field-cont'>
                  <label htmlFor="weight">Weight</label>
                  <input
                    type="text"  
                    name="weight"
                    id="weight"
                    placeholder="Enter your weight in kg.."
                    onChange={handleChange}
                    value={weight}
                  />
                </div>
                <div className='input-field-cont'>
                  <label htmlFor="height">Height</label>
                  <input
                    type="text"
                    name="height"
                    id="height"
                    placeholder="Enter your height in cm.."
                    onChange={handleChange}
                    value={height}
                  />
                </div>
                <div className='input-field-cont'>
                  <label htmlFor="email">Email Id</label>
                  <input
                    type="email"
                    placeholder="@gmail.com"
                    id="email"
                    name="email"
                    value={email}
                    onChange={handleChange}
                  />
                </div>
                <div className='input-field-cont'>
                  <label htmlFor="coach">Coach</label>
                  <input type="text" id="coach" name="coach" value={coach} onChange={handleChange}/>
                </div>
                <div className='input-field-cont'>
                  <label htmlFor="phone">Phone number</label>
                  <div className='mobile-number-field-con'>
                    <select
                      name="countryCode"
                      id="countryCode"
                      value={countryCode}
                      onChange={handleChange}
                    >
                      <option value="+1">+1 (USA)</option>
                      <option value="+44">+44 (UK)</option>
                      <option value="+91">+91 (India)</option>
                      <option value="+61">+61 (Australia)</option>
                    </select>
                    <input
                      type="tel"
                      placeholder="12345..."
                      name="phone"
                      id="phone"
                      value={phone}
                      onChange={handleChange}
                    />
                  </div>
                  {error.phone && <p style={{ color: 'red' }}>{error.phone}</p>}
                </div>
                <div className='input-field-cont'>
                  <div className='button-container'>
                    <button type='submit' onClick={submit}> Send OTP </button>
                  </div>
                </div>
              </div>
            </div>
          </fieldset>
        </form>
      </div>

      {/* OTP Dialog */}
      <Dialog open={otpModalVisible} onClose={() => setOtpModalVisible(false)}>
        <DialogTitle>Enter OTP</DialogTitle>
        <DialogContent>
        <Box className="otp-container">
  {otp.map((digit, index) => (
    <TextField
      key={index}
      id={`otp-${index}`}
      variant="outlined"
      inputProps={{
        maxLength: 1,
      }}
      value={digit}
      onChange={(e) => handleOtpChange(e.target.value, index)}
      className="otp-input"
    />
  ))}
</Box>

        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOtpModalVisible(false)} style={{color:'green'}} >Cancel</Button>
          <Button onClick={handleOtpSubmit} style={{color:'green'}}>Submit</Button>
        </DialogActions>
      </Dialog>
    </>
  );
};

export default SignupPage;
