// import { createSlice } from "@reduxjs/toolkit";
// import { createUpdateFeedback, getCoachFeedback } from "../network/coachAPI";

// const feedbackSlice = createSlice({
//   name: 'feedback',
//   initialState: {
//     feedbackData: null,
//     isLoading: false,
//     error: null,
//   },
//   reducers: {
//     clearFeedbackState: (state) => {
//       state.feedbackData = null;
//       state.isLoading = false;
//       state.error = null;
//     },
//   },
//   extraReducers: (builder) => {
//     builder
//       // Handle createUpdateFeedback
//       .addCase(createUpdateFeedback.pending, (state) => {
//         state.isLoading = true;
//         state.error = null;
//       })
//       .addCase(createUpdateFeedback.fulfilled, (state, action) => {
//         state.isLoading = false;
//         state.feedbackData = action.payload;
//       })
//       .addCase(createUpdateFeedback.rejected, (state, action) => {
//         state.isLoading = false;
//         state.error = action.payload;
//       })

//       // Handle getCoachFeedback
//       .addCase(getCoachFeedback.pending, (state) => {
//         state.isLoading = true;
//         state.error = null;
//       })
//       .addCase(getCoachFeedback.fulfilled, (state, action) => {
//         state.isLoading = false;
//         state.feedbackData = action.payload;
//       })
//       .addCase(getCoachFeedback.rejected, (state, action) => {
//         state.isLoading = false;
//         state.error = action.payload;
//       });
//   },
// });

// export const { clearFeedbackState } = feedbackSlice.actions;
// export default feedbackSlice.reducer;