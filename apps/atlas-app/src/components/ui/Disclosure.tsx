import React, { useState } from 'react';
import { colors } from '@atlas/ui';

interface DisclosureProps {
  title: string;
  badge?: string;
  defaultOpen?: boolean;
  testId?: string;
  children: React.ReactNode;
}

export const Disclosure: React.FC<DisclosureProps> = ({
  title,
  badge,
  defaultOpen = false,
  testId,
  children,
}) => {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const panelId = testId ? `${testId}-panel` : undefined;

  return (
    <div
      data-testid={testId}
      style={{
        border: `1px solid ${colors.border}`,
        borderRadius: '12px',
        overflow: 'hidden',
      }}
    >
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={panelId}
        data-testid={testId ? `${testId}-toggle` : undefined}
        onClick={() => setIsOpen((prev) => !prev)}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          padding: '12px 16px',
          minHeight: '44px',
          backgroundColor: 'transparent',
          border: 'none',
          cursor: 'pointer',
          fontSize: '0.875rem',
          fontWeight: 600,
          color: colors.textPrimary,
          textAlign: 'left',
        }}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
          <span>{title}</span>
          {badge && (
            <span
              style={{
                fontSize: '0.6875rem',
                fontWeight: 600,
                padding: '2px 8px',
                borderRadius: '999px',
                backgroundColor: `${colors.warning}18`,
                color: colors.warning,
                whiteSpace: 'nowrap',
              }}
            >
              {badge}
            </span>
          )}
        </span>
        <span aria-hidden="true" style={{ color: colors.textSecondary, fontSize: '0.75rem' }}>
          {isOpen ? '▾' : '▸'}
        </span>
      </button>
      {isOpen && (
        <div
          id={panelId}
          role="region"
          style={{
            padding: '4px 16px 16px 16px',
            borderTop: `1px solid ${colors.border}`,
          }}
        >
          {children}
        </div>
      )}
    </div>
  );
}
