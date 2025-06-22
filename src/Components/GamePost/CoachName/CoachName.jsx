import React, {useEffect } from 'react';
import './CoachName.scss';


const CoachName = ({coachName}) => {


    useEffect(()=> 
      {
        console.log("coachName",coachName);
      },[]);

    return(<div className='coach-name-container'>
            Coach : {coachName?.firstName} {coachName?.middleName} {coachName?.lastName}
    </div>);



};

export default CoachName;
