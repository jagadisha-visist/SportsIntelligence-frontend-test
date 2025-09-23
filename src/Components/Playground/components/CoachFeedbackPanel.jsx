import React, { useEffect } from 'react';

const CoachFeedbackPanel = ({
  styles,
  coachFeedbackText,
  setCoachFeedbackText,
  coachFeedbacks,
  expandedIds,
  editingId,
  editingText,
  setEditingText,
  handleSaveCoachFeedback,
  handleDeleteFeedback,
  toggleExpand,
  handleStartEdit,
  handleCancelEdit,
  handleCommitEdit,
  // audio feedback props from hook
  audioComment,
  isRecording,
  handleStartRecording,
  handleStopRecording,
  handleDeleteAudio,
  // highlight currently active feedback by id
  activeId,
}) => {
  // Scroll the active item into view when it changes
  useEffect(() => {
    if (!activeId) return;
    const el = document.querySelector(`[data-feedback-id="${activeId}"]`);
    if (el && typeof el.scrollIntoView === 'function') {
      try { el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch {}
    }
  }, [activeId]);
  return (
    <div className={styles.coachPanel}>
      <h3 className={styles.coachTitle}>Add Feedback</h3>
      <div className={styles.feedbackInputRow}>
        <textarea
          className={styles.feedbackTextarea}
          placeholder="Feedback"
          value={coachFeedbackText}
          onChange={(e) => setCoachFeedbackText(e.target.value)}
        />
        <button
          type="button"
          className={styles.micButton}
          title={isRecording ? 'Stop recording' : 'Record voice'}
          onClick={isRecording ? handleStopRecording : handleStartRecording}
          aria-pressed={isRecording}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            {/* Mic body */}
            <path d="M12 14a3 3 0 003-3V7a3 3 0 10-6 0v4a3 3 0 003 3z" fill="#fff"/>
            {/* Arc */}
            <path d="M19 11a7 7 0 01-14 0" stroke="#fff" strokeWidth="2" strokeLinecap="round"/>
            {/* Stem */}
            <path d="M12 18v3" stroke="#fff" strokeWidth="2" strokeLinecap="round"/>
            {isRecording && (
              <circle cx="20" cy="4" r="3" fill="#ef4444" />
            )}
          </svg>
        </button>
      </div>
      {audioComment && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
          <audio controls src={audioComment} />
          <button type="button" className={styles.iconBtn} onClick={handleDeleteAudio} aria-label="Delete audio">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <polyline points="3,6 5,6 21,6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </button>
        </div>
      )}
      <button
        type="button"
        className={`${styles.saveBtn} ${(!coachFeedbackText.trim() && !audioComment) ? styles.disabled : ''}`}
        disabled={!coachFeedbackText.trim() && !audioComment}
        onClick={handleSaveCoachFeedback}
      >
        Save Feedback
      </button>

      <h3 className={styles.feedbackListTitle}>Feedback List</h3>
      {coachFeedbacks.length === 0 ? (
        <div className={styles.emptyFeedback}>Feedback not found</div>
      ) : (
        <ul className={styles.feedbackList}>
          {(() => {
            const ordered = [...coachFeedbacks].sort((a, b) => (Number(a.timeSec) || 0) - (Number(b.timeSec) || 0));
            if (activeId) {
              const idx = ordered.findIndex(x => x.id === activeId);
              if (idx > 0) {
                ordered.unshift(...ordered.splice(idx, 1));
              }
            }
            return ordered;
          })().map(item => {
            const secs = Math.max(0, Math.floor(Number(item.timeSec || 0)));
            const mm = String(Math.floor(secs / 60)).padStart(2, '0');
            const ss = String(secs % 60).padStart(2, '0');
            const timeLabel = `${mm}:${ss}`;
            const isExpanded = expandedIds.has(item.id);
            const MAX_LEN = 120;
            const long = (item.text || '').length > MAX_LEN;
            const isActive = activeId === item.id;
            const shownText = (!long || isExpanded || isActive) ? item.text : `${item.text.slice(0, MAX_LEN)}…`;

            const isEditing = editingId === item.id;
            const activeItemStyle = isActive ? {
              background: 'linear-gradient(0deg, rgba(236, 253, 245, 0.9), rgba(236, 253, 245, 0.9))',
              outline: '2px solid #10b981',
              boxShadow: '0 6px 14px rgba(16, 185, 129, 0.18)',
              transform: 'translateY(-1px)',
              transition: 'background 120ms ease, box-shadow 120ms ease, transform 120ms ease',
              position: 'relative',
            } : undefined;
            return (
              <li
                key={item.id}
                className={styles.feedbackItem}
                data-feedback-id={item.id}
                style={activeItemStyle}
              >
                {/* Time label */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  {/* left accent bar for active */}
                  {isActive && (
                    <span aria-hidden style={{ width: 4, height: 18, borderRadius: 8, background: '#10b981' }} />
                  )}
                  <span style={{ fontSize: 12, color: '#374151', background: '#eef2ff', border: '1px solid #c7d2fe', borderRadius: 6, padding: '2px 6px' }}>{timeLabel}</span>
                  {isActive && (
                    <span style={{ fontSize: 11, color: '#065f46', background: '#a7f3d0', border: '1px solid #34d399', borderRadius: 6, padding: '2px 6px' }}>Now</span>
                  )}
                </div>

                {/* Content / Edit area */}
                {!isEditing ? (
                  <div>
                    <p style={{ margin: '4px 0 8px' }}>{shownText}
                      {long && !isExpanded && !isActive && (
                        <>
                          {' '}
                          <button type="button" onClick={() => toggleExpand(item.id)} className={styles.hint} style={{ padding: 0 }}>See more</button>
                        </>
                      )}
                      {long && isExpanded && !isActive && (
                        <>
                          {' '}
                          <button type="button" onClick={() => toggleExpand(item.id)} className={styles.hint} style={{ padding: 0 }}>See less</button>
                        </>
                      )}
                      {/* Audio preview for this item, if present */}
                      {item?.audio && (
                        <div style={{ marginTop: 6 }}>
                          <audio controls src={item.audio} />
                        </div>
                      )}
                    </p>
                    <div className={styles.feedbackActions}>
                     <button
                       type="button"
                       className={`${styles.iconBtn} ${styles.iconEdit}`}
                       onClick={() => handleStartEdit(item)}
                       aria-label="Edit feedback"
                     >
                       <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                         <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                         <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                       </svg>
                     </button>
                     <button
                       type="button"
                       className={`${styles.iconBtn} ${styles.iconDelete}`}
                       onClick={() => handleDeleteFeedback(item.id)}
                       aria-label="Delete feedback"
                     >
                       <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                         <polyline points="3,6 5,6 21,6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                         <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                       </svg>
                     </button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <textarea
                      className={styles.editTextarea}
                      value={editingText}
                      onChange={(e) => setEditingText(e.target.value)}
                      rows={3}
                      autoFocus
                    />
                    <div className={styles.editActions}>
                      <button
                        type="button"
                        className={`${styles.iconBtn} ${styles.iconSave}`}
                        onClick={handleCommitEdit}
                        aria-label="Save changes"
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                          <polyline points="20,6 9,17 4,12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                        </svg>
                      </button>
                      <button
                        type="button"
                        className={`${styles.iconBtn} ${styles.iconCancel}`}
                        onClick={handleCancelEdit}
                        aria-label="Cancel edit"
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                          <line x1="18" y1="6" x2="6" y2="18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                          <line x1="6" y1="6" x2="18" y2="18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                        </svg>
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export default CoachFeedbackPanel;
