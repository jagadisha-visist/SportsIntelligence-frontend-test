import React from 'react';
import '../GameMembership/GameMembership.scss';
import { styled } from '@mui/material/styles';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import CloseIcon from '@mui/icons-material/Close';
import './Subscription.scss';
import Athlete from './Athlete';


const BootstrapDialog = styled(Dialog)(({ theme }) => ({
  '& .MuiDialogContent-root': {
    padding: theme.spacing(3),
  },
  '& .MuiDialogActions-root': {
    padding: theme.spacing(1),
  },
  '& .MuiPaper-root': {
    maxWidth: '1200px', // Set the max width of the dialog
    width: '100%', // Ensure it uses full width
  },
}));

const GameMembership = () => {
  const [open, setOpen] = React.useState(false);

  const [openClick, setOpenClick] = React.useState(false);
  

  const [activeDialog, setActiveDialog] = React.useState(null); // Track which sub-dialog is open



  const handleCloseClick = () => {
    setOpenClick(false);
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

  const price = {
    monthly: 250,
    quarterly: 700,
    yearly: 2500,
  };
  const duration=[
    "Monthly",
   "Quarterly",
    "Yearly"
  ]

  const handleClickOpen = () => {
    setActiveDialog("athlete"); // Set the active dialog to "athlete"
  };
  
  const handleClose = () => {
    setOpen(false);
  };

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
          <BootstrapDialog onClose={handleClose} aria-labelledby="customized-dialog-title" open={open}>
            <IconButton
              aria-label="close"
              onClick={handleClose}
              sx={(theme) => ({
                position: 'absolute',
                right: 8,
                top: 8,
                color: theme.palette.grey[500],
              })}
            >
              <CloseIcon />
            </IconButton>

            
          </BootstrapDialog>
 {/* Enterprise Dialog */}
 <BootstrapDialog
            onClose={handleCloseSubDialog}
            aria-labelledby="enterprise-dialog-title"
            open={activeDialog === "enterprise"}
          >
            <DialogTitle id="enterprise-dialog-title">Enterprise Plan</DialogTitle>
            <DialogContent id='dailog'>
            <div className="box-3">
          <h2>Enterprise</h2>
          <p className="head-start">
            Empower Your Academy With A Custom Solution
          </p>
          <a href="visist">
            <span>
              <u>Contact Us : Sales@Visist.ai</u>
            </span>
          </a>
          <br />
         
          <hr className="light-line" />
          <div className="features">
            <p>Features</p>
            <ul>
              {enterpriseFeatures.map((val, index) => (
                <li key={index}>{val}</li>
              ))}
            </ul>
            <button style={{ marginTop: '10px', marginBottom: '20px' }}>
            <span>Buy Now </span>
            <span className="greater">&gt;</span>
          </button>
          </div>
       
        </div>
            </DialogContent>
            <DialogActions>
              <Button onClick={handleCloseSubDialog}>Close</Button>
            </DialogActions>
          </BootstrapDialog>

          {/* Athletes Dialog */}
          <BootstrapDialog
            onClose={handleCloseSubDialog}
            aria-labelledby="athlete-dialog-title"
            open={activeDialog === "athlete"}
          >
            <DialogTitle id="athlete-dialog-title">Athlete Plan</DialogTitle>
            <DialogContent id='athlets'>
           <Athlete  price={price.monthly} duration={duration[0]}></Athlete>
           <Athlete price={price.quarterly} duration={duration[1]}></Athlete>
           <Athlete price={price.yearly} duration={duration[2]}></Athlete>
           
            </DialogContent>
            <p style={{marginLeft:'28px'}}>
    If you are an Enterprise owner,{" "}
    <span
      style={{ color: "blue", cursor: "pointer", textDecoration: "underline" }}
      onClick={() => handleOpenDialog("enterprise")}
    >
      click here
    </span></p>
            <DialogActions>
              <Button onClick={handleCloseSubDialog}>Close</Button>
            </DialogActions>
          </BootstrapDialog>
          <button>Upgrade to Premium Plan</button>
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
