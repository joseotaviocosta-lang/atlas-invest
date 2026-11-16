import React, { useState } from 'react';
import { colors, borderRadius } from '@atlas/ui';

export interface CopyTickerButtonProps {
  ticker: string;
  size?: 'sm' | 'md';
  className?: string;
  style?: React.CSSProperties;
}

export const CopyTickerButton: React.FC<CopyTickerButtonProps> = ({
  ticker,
  size = 'sm',
  className,
  style,
}) => {
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();

    let success = false;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(ticker);
        success = true;
      } else {
        // Graceful fallback for non-secure contexts or older webviews
        const textArea = document.createElement('textarea');
        textArea.value = ticker;
        textArea.style.position = 'fixed';
        textArea.style.left = '-999999px';
        textArea.style.top = '-999999px';
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        success = document.execCommand('copy');
        document.body.removeChild(textArea);
      }
    } catch {
      success = false;
    }

    if (success) {
      setCopied(true);
      setCopyFailed(false);
      setTimeout(() => setCopied(false), 2000);
    } else {
      setCopyFailed(true);
      setTimeout(() => setCopyFailed(false), 2500);
    }
  };

  const isSmall = size === 'sm';
  const buttonSize = isSmall ? '24px' : '30px';
  const iconSize = isSmall ? 13 : 16;

  return (
    <button
      type="button"
      onClick={handleCopy}
      data-testid={`copy-ticker-${ticker}`}
      aria-label={copied ? `Ticker ${ticker} copiado` : `Copiar ticker ${ticker}`}
      title={copied ? 'Ticker copiado!' : copyFailed ? 'Não foi possível copiar' : `Copiar ${ticker}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: buttonSize,
        height: buttonSize,
        minWidth: buttonSize,
        minHeight: buttonSize,
        padding: 0,
        backgroundColor: copied ? `${colors.positive}20` : 'transparent',
        border: `1px solid ${copied ? colors.positive : 'transparent'}`,
        borderRadius: `${borderRadius.sm}px`,
        color: copied ? colors.positive : colors.textSecondary,
        cursor: 'pointer',
        transition: 'all 0.15s ease',
        marginLeft: '6px',
        verticalAlign: 'middle',
        outline: 'none',
        ...style,
      }}
      className={className}
    >
      {copied ? (
        <svg
          width={iconSize}
          height={iconSize}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          data-testid="copy-ticker-success-icon"
        >
          <polyline points="20 6 9 17 4 12" />
        </svg>
      ) : (
        <svg
          width={iconSize}
          height={iconSize}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          data-testid="copy-ticker-icon"
        >
          <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
        </svg>
      )}
    </button>
  );
};
