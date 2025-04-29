import React, { useState, useEffect } from "react";
import { toast } from "react-toastify";
import axios from "axios";
import { useParams } from "react-router-dom";
import styles from "../create-feedback/CreateFeedback.module.scss";
import { COACH_MANUAL_FEEDBACK } from "../../../config/endpoints";

const CoachClosingFeedback = () => {
  const [closingFeedback, setClosingFeedback] = useState("");
  const [isSubmittingClosingFeedback, setIsSubmittingClosingFeedback] =
    useState(false);
  const [isClosingFeedbackSubmitted, setIsClosingFeedbackSubmitted] =
    useState(false);
  const [feedbackId, setFeedbackId] = useState(null);
  const { postId } = useParams();
  const jwtToken = localStorage.getItem("BQS_TOKEN");

  // Fetch existing feedback on component mount
  useEffect(() => {
    fetchExistingFeedback();
  }, []);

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

      // Updated to match the actual response format
      if (response.status === 200 && response.data?.data) {
        const feedbackContent = response.data.data; // The feedback is directly in data field as a string
        setClosingFeedback(feedbackContent);
        setIsClosingFeedbackSubmitted(true);
      }
    } catch (error) {
      console.error("Error fetching coach's closing feedback:", error);
      // Don't show error toast as it might be that there's no feedback yet
    }
  };

  const handleClosingFeedbackSubmit = async () => {
    if (!closingFeedback.trim()) {
      toast.error("Please enter closing feedback before submitting");
      return;
    }

    setIsSubmittingClosingFeedback(true);

    try {
      const apiUrl = COACH_MANUAL_FEEDBACK.replace("{postId}", postId);

      // Send the feedback directly as a string in the request body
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
        setIsClosingFeedbackSubmitted(true);
      } else {
        throw new Error("Failed to submit feedback");
      }
    } catch (error) {
      console.error("Error submitting closing feedback:", error);
      toast.error("Failed to submit closing feedback. Please try again.");
    } finally {
      setIsSubmittingClosingFeedback(false);
    }
  };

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
          disabled={isClosingFeedbackSubmitted}
        />
      </div>
      {isClosingFeedbackSubmitted ? (
        <div className={styles.closingFeedbackActions}>
          <button
            className={`${styles.save_button} ${styles.edit_button}`}
            onClick={() => setIsClosingFeedbackSubmitted(false)}
          >
            Edit Feedback
          </button>
        </div>
      ) : (
        <button
          className={styles.save_button}
          style={{ marginTop: "10px", alignSelf: "flex-end" }}
          onClick={handleClosingFeedbackSubmit}
          disabled={isSubmittingClosingFeedback || !closingFeedback.trim()}
        >
          {isSubmittingClosingFeedback
            ? "Submitting..."
            : "Submit Closing Feedback"}
        </button>
      )}
    </div>
  );
};

export default CoachClosingFeedback;
