import React from 'react';
import { FormControl, InputLabel, Select, MenuItem } from '@mui/material';

const CustomDropdown = ({ options, selectedValue, onChange, label }) => {
  const selectedOption = options.find(option => option.value === selectedValue) || { value: '', label: 'Select an option' };

  return (
    <FormControl fullWidth>
      <InputLabel>{label}</InputLabel>
      <Select
        value={selectedValue}
        onChange={(e) => onChange(e.target.value)}
        label={label}
      >
        {options.map((option) => (
          <MenuItem key={option.value} value={option.value}>
            {option.label}
          </MenuItem>
        ))}
      </Select>
    </FormControl>
  );
};

export default CustomDropdown;
