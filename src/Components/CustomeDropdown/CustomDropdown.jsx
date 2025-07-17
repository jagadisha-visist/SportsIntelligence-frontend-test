import React from 'react';
import { FormControl, InputLabel, Select, MenuItem } from '@mui/material';
import styles from './CustomDropdown.module.scss';

const CustomDropdown = ({ options, selectedValue, onChange, label }) => {
  return (
    <FormControl
      fullWidth
      className={styles.dropdown}
      sx={{
        width: '120px',
        minWidth: '120px',
        maxWidth: '120px',
      }}
      size="small"
      variant="outlined"
    >
      {label && <InputLabel sx={{ width: '120px', minWidth: '120px', maxWidth: '120px' }}>{label}</InputLabel>}
      <Select
        value={selectedValue}
        onChange={(e) => onChange(e.target.value)}
        label={label}
        className={styles.dropdownSelect}
        SelectDisplayProps={{
          className: styles.selectDisplayEllipsis
        }}
        sx={{
          width: '120px',
          minWidth: '120px',
          maxWidth: '120px',
          '& .MuiSelect-select': {
            width: '120px',
            minWidth: '120px',
            maxWidth: '120px',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            display: 'block',
            padding: '0 10px',
            height: '44px',
            boxSizing: 'border-box',
            paddingRight: '32px',
          },
        }}
        MenuProps={{
          PaperProps: {
            sx: {
              minWidth: '120px',
              maxWidth: '300px',
            },
          },
        }}
        renderValue={(selected) => (
          <span style={{
            display: 'block',
            width: '120px',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}>
            {options.find(option => option.value === selected)?.label || ''}
          </span>
        )}
      >
        {options.map((option) => (
          <MenuItem
            key={option.value}
            value={option.value}
            sx={{
              whiteSpace: 'normal',
              overflow: 'visible',
              textOverflow: 'clip',
              width: 'auto',
              minWidth: '120px',
              maxWidth: '300px',
              display: 'block',
            }}
          >
            {option.label}
          </MenuItem>
        ))}
      </Select>
    </FormControl>
  );
};

export default CustomDropdown;
