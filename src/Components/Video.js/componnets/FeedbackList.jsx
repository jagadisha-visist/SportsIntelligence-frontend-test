import React from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faPenToSquare, faTrash, faCheck, faXmark } from '@fortawesome/free-solid-svg-icons';
import { FaTrash as FaTrashIcon } from "react-icons/fa";
import styles from "../create-feedback/CreateFeedback.module.scss";

const FeedbackList = ({
  annotations,
  loading,
  isActive,
  expandedCommentId,
  editingCommentId,
  editedCommentText,
  setEditingCommentId,
  setEditedCommentText,
  handleUpdateComment,
  handleDeleteClick,
  toggleComment,
  handleAudioPlay,
  playingAudioId,
}) => {
  return (
    <div className={styles.annotations_list}>
      <h4>Feedback List</h4>
      {loading ? (
        <div className={styles.loader}>Loading...</div>
      ) : annotations.length === 0 ? (
        <div className={styles.no_data}>
          <p>Feedback not found</p>
        </div>
      ) : (
        annotations
          .sort((a, b) => {
            const aActive = isActive(a);
            const bActive = isActive(b);

            if (aActive && !bActive) return -1;
            if (!aActive && bActive) return 1;
            return 0;
          })
          .map((annotation) => {
            const isExpanded = expandedCommentId === annotation._id;
            const isEditing = editingCommentId === annotation._id;
            const commentText = annotation.comments[0].body;

            return (
              <div key={annotation.id} className={styles.annotation_item}>
                <div
                  className={styles.annotation_header}
                  style={{
                    backgroundColor: isActive(annotation) ? "yellow" : "#fff",
                    border: isActive(annotation)
                      ? "2px solid green"
                      : "1px solid gray",
                  }}
                >
                  <div className={styles.name}>
                    <p
                      className={styles.time_range}
                      style={{
                        color: isActive(annotation) ? "green" : "gray",
                      }}
                    >
                      {annotation.timeRange.startTime.toFixed(2)}s
                    </p>

                    {isEditing ? (
                      <div className={styles.edit_container}>
                        <textarea
                          value={editedCommentText}
                          onChange={(e) => setEditedCommentText(e.target.value)}
                          className={styles.edit_textarea}
                        />
                        <div className={styles.edit_actions}>
                          <button
                            onClick={() => handleUpdateComment(annotation)}
                            className={styles.save_edit}
                            title="Save"
                          >
                            <FontAwesomeIcon
                              icon={faCheck}
                              style={{ color: "#28a745" }}
                            />
                          </button>
                          <button
                            onClick={() => {
                              setEditingCommentId(null);
                              setEditedCommentText("");
                            }}
                            className={styles.cancel_edit}
                            title="Cancel"
                          >
                            <FontAwesomeIcon
                              icon={faXmark}
                              style={{ color: "#dc3545" }}
                            />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        {commentText.startsWith("data:audio") ? (
                          <audio
                            controls
                            onPlay={(e) => handleAudioPlay(e.target, annotation)}
                          >
                            <source src={commentText} type="audio/wav" />
                            Your browser does not support the audio element.
                          </audio>
                        ) : (
                          <p
                            className={styles.comment_text}
                            style={{
                              color: isActive(annotation) ? "green" : "gray",
                            }}
                          >
                            {isExpanded
                              ? commentText
                              : `${commentText.slice(0, 50)}${commentText.length > 50 ? "..." : ""
                              }`}
                          </p>
                        )}
                        {commentText.length > 50 &&
                          !commentText.startsWith("data:audio") && (
                            <button
                              onClick={() => toggleComment(annotation._id)}
                              className={styles.seeMoreButton}
                            >
                              {isExpanded ? "See Less" : "See More"}
                            </button>
                          )}

                        {handleUpdateComment &&
                          <div className={styles.comment_actions}>
                            {!commentText.startsWith("data:audio") && (
                              <button
                                onClick={() => {
                                  setEditingCommentId(annotation._id);
                                  setEditedCommentText(
                                    annotation.comments[0].body
                                  );
                                }}
                                className={styles.edit_button}
                                disabled={
                                  editingCommentId !== null &&
                                  editingCommentId !== annotation._id
                                }
                              >
                                <FontAwesomeIcon icon={faPenToSquare} />
                              </button>
                            )}
                            <button
                              onClick={() => handleDeleteClick(annotation)}
                              className={styles.delete_button}
                              disabled={editingCommentId !== null}
                            >
                              <FontAwesomeIcon icon={faTrash} />
                            </button>
                          </div>
                        }
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })
      )}
    </div>
  );
};

export default FeedbackList;