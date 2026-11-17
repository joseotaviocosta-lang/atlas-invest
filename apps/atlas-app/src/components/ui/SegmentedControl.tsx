import React from 'react';
import { colors } from '@atlas/ui';

export interface SegmentedOption {
  id: string;
  label: string;
  testId?: string;
}

interface SegmentedControlProps {
  options: SegmentedOption[];
  activeId: string;
  onChange: (id: string) => void;
  testId?: string;
  ariaLabel?: string;
}

export const SegmentedControl: React.FC<SegmentedControlProps> = ({
  options,
  activeId,
  onChange,
  testId,
  ariaLabel,
}) => (
  <div
    role="group"
    aria-label={ariaLabel}
    data-testid={testId}
    style={{
      display: 'inline-flex',
      padding: '3px',
      gap: '2px',
      borderRadius: '10px',
      backgroundColor: colors.surfaceElevated,
      border: `1px solid ${colors.border}`,
    }}
  >
    {options.map((option) => {
      const isActive = option.id === activeId;
      return (
        <button
          key={option.id}
          type="button"
          aria-pressed={isActive}
          data-testid={option.testId}
          onClick={() => onChange(option.id)}
          style={{
            minHeight: '44px',
            padding: '6px 14px',
            fontSize: '0.8125rem',
            fontWeight: isActive ? 600 : 500,
            color: isActive ? colors.textPrimary : colors.textSecondary,
            backgroundColor: isActive ? colors.surface : 'transparent',
            border: 'none',
            borderRadius: '7px',
            cursor: 'pointer',
            whiteSpace: 'nowrap',
          }}
        >
          {option.label}
        </button>
      );
    })}
  </div>
);
