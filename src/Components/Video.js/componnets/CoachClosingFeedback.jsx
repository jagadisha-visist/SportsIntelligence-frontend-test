import React, { useState, useEffect } from "react";
import { toast } from "react-toastify";
import axios from "axios";
import { useParams } from "react-router-dom";
import styles from "./CoachClosingFeedback.module.scss";
import { COACH_MANUAL_FEEDBACK } from "../../../config/endpoints";

const CoachClosingFeedback = ({ readOnly = false, coachManualFeedback = null }) => {
  const [closingFeedback, setClosingFeedback] = useState("");
  const [feedbackStatus, setFeedbackStatus] = useState("idle"); // 'idle' | 'submitting' | 'submitted'
  const { postId } = useParams();
  const jwtToken = localStorage.getItem("BQS_TOKEN");

  // Initialize with coachManualFeedback if provided
  useEffect(() => {
    if (coachManualFeedback && coachManualFeedback.trim() !== "") {
      setClosingFeedback(coachManualFeedback);
      setFeedbackStatus("submitted");
    } else {
      // Reset to empty state when coachManualFeedback is empty/null
      setClosingFeedback("");
      setFeedbackStatus("idle");
    }
  }, [coachManualFeedback]);

  // Fetch existing feedback on component mount (only if no coachManualFeedback provided)
  useEffect(() => {
    if (!coachManualFeedback || coachManualFeedback.trim() === "") {
      fetchExistingFeedback();
    }
  }, [coachManualFeedback, postId]); // Add postId dependency to refetch when video changes

  const fetchExistingFeedback = async () => {
    if (!postId || !jwtToken) return;

    try {
      const apiUrl = COACH_MANUAL_FEEDBACK.replace("{postId}", postId);
      const response = await axios.get(apiUrl, {
        headers: {
          Authorization: `Bearer ${jwtToken}`,
          "Content-Type": "application/json",
        },
      });

      if (response.status === 200 && response.data?.data) {
        const feedbackContent = response.data.data;
        setClosingFeedback(feedbackContent);
        setFeedbackStatus("submitted");
      }
    } catch (error) {
      console.error("Error fetching coach's closing feedback:", error);
    }
  };

  const handleClosingFeedbackSubmit = async () => {
    if (!closingFeedback.trim()) {
      toast.error("Please enter closing feedback before submitting");
      return;
    }

    setFeedbackStatus("submitting");

    try {
      const apiUrl = COACH_MANUAL_FEEDBACK.replace("{postId}", postId);

      const response = await axios.put(
        apiUrl,
        { coachManualFeedback: closingFeedback },
        {
          headers: {
            Authorization: `Bearer ${jwtToken}`,
            "Content-Type": "application/json",
          },
        }
      );

      if (response.status === 200 || response.status === 201) {
        toast.success("Closing feedback submitted successfully!");
        setFeedbackStatus("submitted");
      } else {
        throw new Error("Failed to submit feedback");
      }
    } catch (error) {
      console.error("Error submitting closing feedback:", error);
      toast.error("Failed to submit closing feedback. Please try again.");
      setFeedbackStatus("idle");
    }
  };

  // If readOnly is true and no feedback exists, don't render anything
  if (readOnly && (!closingFeedback || closingFeedback.trim() === "")) {
    return null;
  }

  // If readOnly is true and feedback exists, just render the text
  if (readOnly) {
    return (
      <div className={styles.coachClosingFeedback}>
        <h3>Coach's Closing Feedback</h3>
        <div className={styles.feedback_input_container}>
          <div className={styles.readOnlyFeedback}>
            {closingFeedback}
          </div>
        </div>
      </div>
    );
  }

  // Regular editable version
  return (
    <div className={styles.coachClosingFeedback}>
      <h3>Coach's Closing Feedback</h3>
      <div className={styles.feedback_input_container}>
        <textarea
          placeholder="Add your closing feedback and suggestions for the player..."
          className={styles.closingFeedbackInput}
          style={{ fontWeight: "bold", minHeight: "120px" }}
          value={closingFeedback}
          onChange={(e) => setClosingFeedback(e.target.value)}
          disabled={feedbackStatus === "submitted"}
        />
      </div>
      {feedbackStatus === "submitted" && closingFeedback && closingFeedback.trim() !== "" ? (
        <div className={styles.closingFeedbackActions}>
          <button
            className={`${styles.save_button} ${styles.edit_button}`}
            onClick={() => setFeedbackStatus("idle")}
          >
            Edit Feedback
          </button>
        </div>
      ) : (
        <button
          className={styles.save_button}
          style={{ marginTop: "10px", alignSelf: "flex-end" }}
          onClick={handleClosingFeedbackSubmit}
          disabled={feedbackStatus === "submitting" || !closingFeedback.trim()}
        >
          {feedbackStatus === "submitting"
            ? "Submitting..."
            : "Submit Closing Feedback"}
        </button>
      )}
    </div>
  );
};

export default CoachClosingFeedback;
