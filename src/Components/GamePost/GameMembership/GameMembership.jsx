import React, { useState } from 'react';
import '../GameMembership/GameMembership.scss';
import { Dialog, IconButton, DialogTitle, DialogActions, DialogContent, Button, Typography, RadioGroup, FormControl, FormControlLabel, Radio, } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";

const GameMembership = () => {
  const [open, setOpen] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [selectedPrice, setSelectedPrice] = useState("");

  const handlePriceChange = (event) => {
    setSelectedPrice(event.target.value);
  };
  const handleOpen = (plan) => {
    setSelectedPlan(plan);
    setOpen(true);
  };

  const handleClose = () => {
    setOpen(false);
    setSelectedPlan(null);
    setSelectedPrice(""); // Reset price selection
  };
  const plans = [
    {
      id: "1",
      planTitle: "Free Trial",
      feature: [
        { list: "Free Access to Your Journal Videos" },
        { list: "10GB Space" },
        { list: "Limited Feedback Reports" }
      ],
      actions: "Upgrade My Plan",
      planPrice: [1684, 23927]
    },
    {
      id: "2",
      planTitle: "Champion Plan",
      feature: [
        { list: "Free Access to Your Journal Videos & Video Reports" },
        { list: "25GB Space" },
        { list: "4 Feedback Reports/Month" },
        { list: "Historical Trends" },
        { list: "Access to Advance Features" }
      ],
      actions: "Renew My Plan",
      planPrice: [1684, 23927]

    },
    {
      id: "3",
      planTitle: "Academy Plan",
      feature: [
        { list: "Flexible Plans for Academies" },
        { list: "Custom Dashboards and Reports" },
        { list: "Assessment Reports" }
      ],
      actions: "Contact Sales",

    }
  ];


  return (
    <div id="membership-outer">
      <div className='filters'>
        <h1>Your Current Plan : Free Trial</h1>
      </div>
      <div id='athlet'>
        {plans.map((plan, index) => (
          <div key={index} className='box-2'>
            <h2 className="plan">{plan.planTitle}</h2>
            <hr className="light-line" />
            <div className="features">
              <p><b>Features</b></p>
              <ul>
                {plan.feature.map((item, idx) => (
                  <li key={idx}>{item.list}</li>
                ))}
              </ul>
            </div>
            <div id="but-content">
              <button className='button' onClick={() => handleOpen(plan)} style={{ backgroundColor: "#E0E1E6", color: "#000000", }} disabled>
                {plan.actions}
              </button>
            </div>
          </div>
        ))}
      </div>

      <Dialog open={open} onClose={handleClose} fullWidth maxWidth="sm">
        <DialogTitle>
          {selectedPlan?.actions || "Plan Details"}
          <IconButton
            onClick={handleClose}
            style={{ position: "absolute", right: "16px", top: "16px" }}
          >
            <CloseIcon />
          </IconButton>
        </DialogTitle>

        <DialogContent>
          {selectedPlan?.planPrice && (
            <>
              <div style={{ width: "100%" }}>
                <FormControl  >
                  <RadioGroup
                    value={selectedPrice}
                    onChange={handlePriceChange}
                    style={{ display: "flex", justifyContent: "flex-start", flexDirection: "row", width: "100%" }}
                  >
                    {selectedPlan.planPrice.map((price, idx) => (
                      <FormControlLabel
                        key={idx}
                        value={price.toString()}
                        control={<Radio />}
                        label={`₹${price}`}
                        style={{ padding: "0 3rem 0 1rem", border: "2px solid #329633", }}

                      />
                    ))}
                  </RadioGroup>
                </FormControl>

              </div>
            </>
          )}

          {selectedPlan?.planTitle === "Academy Plan" && (
            <div style={{ marginTop: "20px" }}>
              <Typography>
                For purchasing this plan, please contact us:{" "}
                <a href="mailto:sales@visist.ai">sales@visist.ai</a>
              </Typography>
            </div>
          )}
        </DialogContent>

        <DialogActions>
          {selectedPlan?.planPrice && (
            <Button
              variant="contained"
              onClick={() =>
                alert(`You selected ₹${selectedPrice} for ${selectedPlan.planTitle}`)
              }
              disabled={!selectedPrice}
              style={{ background: "#329633" , color:"#fff"}}
            >
              Pay Now
            </Button>
          )}

          {selectedPlan?.planTitle === "Academy Plan" && (
            <Button
              variant="contained"
              style={{ background: "#329633", color:"#fff" }}

              onClick={() => alert("Contact sales@visist.ai for details")}
            >
              Contact Sales
            </Button>
          )}


        </DialogActions>
      </Dialog>
    </div>
  );
};

export default GameMembership;
