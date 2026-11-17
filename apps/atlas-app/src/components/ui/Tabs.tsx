import React, { useCallback, useRef } from 'react';
import { colors } from '@atlas/ui';

export interface TabItem {
  id: string;
  label: string;
  testId?: string;
}

interface TabsProps {
  items: TabItem[];
  activeId: string;
  onChange: (id: string) => void;
  testId?: string;
}

export const Tabs: React.FC<TabsProps> = ({ items, activeId, onChange, testId }) => {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const focusTab = useCallback((index: number) => {
    const total = items.length;
    const next = ((index % total) + total) % total;
    tabRefs.current[next]?.focus();
    onChange(items[next]!.id);
  }, [items, onChange]);

  const handleKeyDown = useCallback((event: React.KeyboardEvent, index: number) => {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      focusTab(index + 1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      focusTab(index - 1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      focusTab(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      focusTab(items.length - 1);
    }
  }, [focusTab, items.length]);

  return (
    <div
      role="tablist"
      aria-label="Seções da página"
      data-testid={testId}
      style={{
        display: 'flex',
        gap: '4px',
        borderBottom: `1px solid ${colors.border}`,
        marginBottom: '20px',
        overflowX: 'auto',
      }}
    >
      {items.map((item, index) => {
        const isActive = item.id === activeId;
        return (
          <button
            key={item.id}
            ref={(el) => {
              tabRefs.current[index] = el;
            }}
            role="tab"
            aria-selected={isActive}
            aria-controls={`tabpanel-${item.id}`}
            id={`tab-${item.id}`}
            tabIndex={isActive ? 0 : -1}
            data-testid={item.testId ?? `today-tab-${item.id}`}
            onClick={() => onChange(item.id)}
            onKeyDown={(e) => handleKeyDown(e, index)}
            style={{
              padding: '10px 16px',
              minHeight: '44px',
              fontSize: '0.875rem',
              fontWeight: isActive ? 600 : 500,
              color: isActive ? colors.textPrimary : colors.textSecondary,
              backgroundColor: 'transparent',
              border: 'none',
              borderBottom: isActive ? `2px solid ${colors.accent}` : '2px solid transparent',
              marginBottom: '-1px',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
};

export function TabPanel({
  id,
  activeId,
  forceMount = false,
  children,
}: {
  id: string;
  activeId: string;
  forceMount?: boolean;
  children: React.ReactNode;
}) {
  if (id !== activeId && !forceMount) return null;
  return (
    <div
      role="tabpanel"
      id={`tabpanel-${id}`}
      aria-labelledby={`tab-${id}`}
      data-testid={`today-panel-${id}`}
      hidden={id !== activeId}
    >
      {children}
    </div>
  );
}
