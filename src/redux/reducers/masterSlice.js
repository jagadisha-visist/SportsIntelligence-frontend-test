import { createSlice } from '@reduxjs/toolkit'

export const masterSlice = createSlice({
    name: `public`,
    initialState: {
        storeMaster: {
            isStarted: false,
            isError: false,
            error: '',
            value: [],
        },
        // roleMaster: {
        //     isStarted: false,
        //     isError: false,
        //     error: '',
        //     value: [],
        //     hasLoadedValue: false,
        // },                
    },
    reducers: {
        isStarted_GetstoreMasters: (state) => {
            state.storeMaster.isStarted = true;
            state.storeMaster.isError = false;
        },
        success_GetstoreMasters: (state, action) => {
            let { payload } = action;
            state.storeMaster.isError = false;
            state.storeMaster.isStarted = false;
            state.storeMaster.error = '';
            state.storeMaster.value = payload;
        },
        error_GetstoreMasters: (state, action) => {
            let { payload } = action;
            state.storeMaster.isError = true;
            state.storeMaster.isStarted = false;
            state.storeMaster.hasLoadedValue = false;
            state.storeMaster.error = payload;
        },
        
    }
})

export const {
    isStarted_GetstoreMasters, success_GetstoreMasters, error_GetstoreMasters,

} = masterSlice.actions
export default masterSlice.reducer