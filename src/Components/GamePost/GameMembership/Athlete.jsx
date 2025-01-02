import React,{useState} from 'react';
import { styled } from '@mui/material/styles';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import CloseIcon from '@mui/icons-material/Close';

const Athlete = ({ features, duration,plans }) => {

  console.log(features,duration)
  const BootstrapDialog = styled(Dialog)(({ theme }) => ({
    '& .MuiDialogContent-root': {
      padding: theme.spacing(3),
    },
    '& .MuiDialogActions-root': {
      padding: theme.spacing(1),
    },
  '& .MuiPaper-root': {
      maxWidth: '1200px', // Set the max width of the dialog
      width: '100%', 
      marginLeft:'170px',
      marginTop:'70px',
      overflow: 'hidden', 
      scrollbarWidth: 'none', // For Firefox
      '&::-webkit-scrollbar': {
        display: 'none', // For Chrome, Safari, and Edge
      },
    },
  }));
  const [contactDailog,setContactDailog]=useState(false);
  const handleContactClose=()=>{
    setContactDailog(false);
  }
 
  return (
    <>
      <fieldset className="box-2">
      {duration === "Quarterly" && (
          <legend className="popular-badge">POPULAR</legend>
        )}
        {/* <h2>{duration}</h2> */}
        <span>
          <span className="rupee">{duration}</span>
        </span>
        {/* <p className="head-start">Take Your Training To The Next Level</p> */}
        <hr className="light-line" />
        <div className="features">
          <p><b>Features</b></p>
          <ul>
          {Object.values(features).map((feature, index) => (
          <li key={index}>{feature}</li>
        ))}
          </ul>
          <button onClick={() => setContactDailog(true)}>
          <span>{plans}</span> 
        </button>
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
    </>
  );
};

export default Athlete;
