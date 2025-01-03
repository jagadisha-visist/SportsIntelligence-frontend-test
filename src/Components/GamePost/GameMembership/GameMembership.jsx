import React,{useState} from 'react';
import '../GameMembership/GameMembership.scss';
import { styled } from '@mui/material/styles';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import CloseIcon from '@mui/icons-material/Close';
import { Label } from 'react-konva';



const BootstrapDialog = styled(Dialog)(({ theme }) => ({
  '& .MuiDialogContent-root': {
    padding: theme.spacing(3),
  },
  '& .MuiDialogActions-root': {
    padding: theme.spacing(1),
  },
  '& .MuiPaper-root': {
    maxWidth: '1000px', // Default max width
    width: '100%',
    marginLeft: '170px',
    marginTop: '70px',
    // overflow: 'hidden',
    scrollbarWidth: 'none', // For Firefox
    '&::-webkit-scrollbar': {
      display: 'none', // For Chrome, Safari, and Edge
    },
    // Add media queries for responsiveness
    [theme.breakpoints.down('lg')]: {
      maxWidth: '1000px',
      marginLeft: '120px',
      marginTop: '50px',
    },
    [theme.breakpoints.down('md')]: {
      maxWidth: '800px',
      marginLeft: '80px',
      marginTop: '40px',
    },
    [theme.breakpoints.down('sm')]: {
      maxWidth: '95%',
      marginLeft: '10px',
      marginTop: '20px',
    },
    // Specific styles for very small devices
    [theme.breakpoints.down('xs')]: {
      maxWidth: '100%', // Fit the screen width
      marginLeft: '0px',
      marginTop: '10px',
      padding: '8px', // Optional: Reduce padding
    },
  },
}));


const GameMembership = () => {
  const [contactDailog,setContactDailog]=useState(false);
  const handleContactClose=()=>{
    setContactDailog(false);
  }
  const [payDailog,setPayDailog]=useState(false);
  const handlePayClose=()=>{
    setPayDailog(false);
  }
  const [activeDialog, setActiveDialog] = React.useState(null); // Track which sub-dialog is open
 
  const handleClickOpen = () => {
    setActiveDialog("athlete"); // Set the active dialog to "athlete"
  };

  const handleOpenDialog = (dialogType) => {
    setActiveDialog(dialogType); // Open specific sub-dialog
  };
  const handleCloseSubDialog = () => {
    setActiveDialog(null); // Close the sub-dialog
  };
  

  // const freeFeatures = [
  //   "Lifetime Free Journal On Signing Up.",
  //   "Upload Game Or Training Videos To Your Channel.",
  //   "10GB Free Space.",
  //   "Submit Videos For Feedback (Additional Fee may Apply).",
  //   "Access To FAQ And Exclusive Content As it Becomes Available.",
  // ];

  // const paidFeatures = [
  //   "50 GB Free Space.",
  //   "4 Feedback reports Per Month.",
  // ];

  const enterpriseFeatures = [
    "500GB Free Space.",
    "4 Feedback Reports Per Month.",
    "Customized Solutions Tailored For Academics.",
    "Scalable Storage And Feedback Options.",
    "Dedicated Support Team.",
  ];

  const features = {
    "freetrial":{
      1:"LifeTime free Access to Your Journal Videos.",
      2:"10GB Space",
      3:"Limited Feedback Reports (additional fees may apply)"
    },
    "champion":{
      1:"LifeTime free Access to Your Journal Videos.",
      2:"25GB Space",
      3:"4Feedback Reports/Month",
      4:"Historical Trends",
      5:"Access to Advance Features"
    },
    "academy":{
      1:"LifeTime free Access to Academy Students.",
      2:"Custom Dashboards and Reports",
      3:"Assessment Reports"
    }
  };
  const plans=[
    "Upgrade to Champion Plan",
    "Renew My Plan",
    "Contact Sales"
  ]
  const duration=[
    "Free Trial",
   "Champion Plan",
    "Academy Plan"
  ]

  const planDetails = [
    "Lifetime free journal.",
    "Upload game or training videos to your journal.",
    "10GB free space.",
    "Submit videos for feedback (additional fees may apply).",
  ];

  return (
    <div id="membership-outer">
      <div id="membership">
        {/* Membership Header */}

        {/* Plan Details */}
        <div id="memb-plan">
          <h2 className="memb-head">Plan Details</h2>
        </div>

        {/* Current Plan Details */}
        <div className="memb-body" id="memb-body">
          <div>
            <h2 className="memb-head">Current Plan: Free Trial</h2>
          </div>
          <ul>
            {planDetails.map((detail, index) => (
              <li key={index}>{detail}</li>
            ))}
          </ul>
        </div>

        {/* Action Buttons */}
        <div className="memb-body" id="memb-button">
        {/* <button>Buy more storage</button> */}
         <button id='button' onClick={handleClickOpen}>Buy more storage</button>
 {/* Enterprise Dialog */}
 <BootstrapDialog
            onClose={handleCloseSubDialog}
            aria-labelledby="enterprise-dialog-title"
            open={activeDialog === "enterprise"}
          >
            <div style={{display:'flex',justifyContent:'flex-end'}}>
            <DialogActions>
              <Button onClick={handleCloseSubDialog} style={{color:'black', fontWeight:'900',fontSize:'20px'}}><CloseIcon/></Button>
            </DialogActions>
            </div>
           
            
            <DialogContent id='dailog'>
            <div className="box-3">
          <h2>Enterprise</h2>
          <p className="head-start">
            Empower Your Academy With A Custom Solution
          </p>
            <span>
              Contact Us : <a href="mailto://sales@visist.ai"><u>sales@Visist.ai</u></a> 
            </span>
          <br />
        
          <div className="features">
            <p><b>Features</b></p>
            <ul>
              {enterpriseFeatures.map((val, index) => (
                <li key={index}>{val}</li>
              ))}
            </ul>
           
            <button className='button' onClick={() => setContactDailog(true)}>
            <span>Buy Now </span>
          </button>
            
        
          </div>
       
        </div>
            </DialogContent>
            
          </BootstrapDialog>
          <BootstrapDialog open={contactDailog} aria-labelledby="athlete-dialog-title" onClose={handleContactClose}>
            <div style={{display:'flex',justifyContent:'space-between'}}>
            <DialogTitle>Contact Us</DialogTitle>
            <DialogActions>
          <Button onClick={handleContactClose} style={{color:'black', fontWeight:'900',fontSize:'20px'}}>
            <CloseIcon/>
          </Button>
        </DialogActions>
      
            </div>
           
            <DialogContent>
            
          <p style={{fontSize:'16px' ,fontWeight:'500'}}>For purchasing this plan, please contact us : <a href="mailto:sales@visist.ai">sales@visist.ai</a></p>
        </DialogContent>
        
          </BootstrapDialog>
          {/* Athletes Dialog */}
          <BootstrapDialog
            onClose={handleCloseSubDialog}
            aria-labelledby="athlete-dialog-title"
            open={activeDialog === "athlete"}
          >
            <div style={{display:'flex',justifyContent:'flex-end'}}>
            <DialogActions>
              <Button onClick={handleCloseSubDialog} style={{color:'black', fontWeight:'900',fontSize:'20px'}}><CloseIcon/></Button>
            </DialogActions>
           
            </div>
            <DialogTitle id="athlete-dialog-title"><b>Your Current Plan:Free Trial</b></DialogTitle>
            <DialogContent id='athlet'>
            <fieldset className="box-2">
  {/* <h2>{duration}</h2> */}
  <span>
    <span className="rupee">{duration[0]}</span>
  </span>
  {/* <p className="head-start">Take Your Training To The Next Level</p> */}
  <hr className="light-line" />
  <div className="features">
    <p><b>Features</b></p>
    <ul>
      {Object.values(features.freetrial).map((feature, index) => (
        <li key={index}>{feature}</li>
      ))}
    </ul>
    <div id="but-content">
      <button className='button' onClick={() => setPayDailog(true)}>
        <span>{plans[0]}</span>
      </button>
    </div>
    <BootstrapDialog
      open={payDailog}
      aria-labelledby="athlete-dialog-title"
      onClose={handlePayClose}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <DialogTitle>Champion Plan</DialogTitle>
        <DialogActions>
          <Button
            onClick={handlePayClose}
            style={{ color: 'black', fontWeight: '900', fontSize: '20px' }}
          >
            <CloseIcon />
          </Button>
        </DialogActions>
      </div>
      <DialogContent>
        <div className="payment">
    <input type='radio' id='payment-1' name='payment' value='1999'/>
    <label for='payment-1'>1999</label><br></br>
    </div>
    <div className="payment">
    <input type='radio' id='payment-2' name='payment' value='7499'/>
    <label for='payment-2'>7499</label>
    </div>
    
          <button className='button-payment'>
            <span>Pay Now </span>
          </button>
  
      </DialogContent>
    </BootstrapDialog>
  </div>
</fieldset>

      <fieldset className="box-2">
  <span>
    <span className="rupee">{duration[1]}</span>
  </span>
  <hr className="light-line" />
  <div className="features">
    <p><b>Features</b></p>
    <ul>
      {Object.values(features.champion).map((feature, index) => (
        <li key={index}>{feature}</li>
      ))}
    </ul>
    <div id="but-content">
      <button className='button' onClick={() => setContactDailog(true)}>
        <span>{plans[1]}</span>
      </button>
    </div>
    
    <BootstrapDialog
      open={contactDailog}
      aria-labelledby="athlete-dialog-title"
      onClose={handleContactClose}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <DialogTitle>Pay Now</DialogTitle>
        <DialogActions>
          <Button onClick={handleContactClose} style={{ color: 'black', fontWeight: '900', fontSize: '20px' }}>
            <CloseIcon />
          </Button>
        </DialogActions>
      </div>
      <DialogContent>
        <p style={{ fontSize: '16px', fontWeight: '500' }}>
          For purchasing this plan, please contact us: <a href="mailto:sales@visist.ai">sales@visist.ai</a>
        </p>
      </DialogContent>
    </BootstrapDialog>
  </div>
</fieldset>

      <fieldset className="box-2">
      {/* {duration === "Quarterly" && (
          <legend className="popular-badge">POPULAR</legend>
        )} */}
        {/* <h2>{duration}</h2> */}
        <span>
          <span className="rupee">{duration[2]}</span>
        </span>
        {/* <p className="head-start">Take Your Training To The Next Level</p> */}
        <hr className="light-line" />
        <div className="features">
          <p><b>Features</b></p>
          <ul>
          {Object.values(features.academy).map((feature, index) => (
          <li key={index}>{feature}</li>
        ))}
          </ul>
           <div id="but-content">
            <button className='button' onClick={() => setContactDailog(true)}>
            <span>Contact Sales</span>
          </button>
            </div>
        <BootstrapDialog open={contactDailog} aria-labelledby="athlete-dialog-title" onClose={handleContactClose}>
            <div style={{display:'flex',justifyContent:'space-between'}}>
            <DialogTitle>Contact Us</DialogTitle>
            <DialogActions>
          <Button onClick={handleContactClose} style={{color:'black', fontWeight:'900',fontSize:'20px'}}>
            <CloseIcon/>
          </Button>
        </DialogActions>
            </div>
            
            <DialogContent>
          <p style={{fontSize:'16px' ,fontWeight:'500'}}>For purchasing this plan, please contact us : <a href="mailto:sales@visist.ai">sales@visist.ai</a></p>
        </DialogContent>
        
          </BootstrapDialog>
        </div>
      </fieldset>
           
            </DialogContent>
            <p style={{marginLeft:'28px'}}>
    If you are an Enterprise owner,{" "}
    <span
      style={{ color: "blue", cursor: "pointer", textDecoration: "underline" }}
      onClick={() => handleOpenDialog("enterprise")}
    >
      click here
    </span></p>
       
          </BootstrapDialog>
          <button  onClick={handleClickOpen}>Upgrade to Premium Plan</button>
        </div>

        {/* Payment Info */}
        <div className="memb-body" id="memb-payment">
          <h2 className="memb-head">Payment History</h2>
          {/* Replace with dynamic payment info component when available */}
          {/* <LastPayment id={} /> */}
        </div>
      </div>
    </div>
  );
};

export default GameMembership;
