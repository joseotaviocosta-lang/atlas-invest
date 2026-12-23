'use client';

import React from 'react';
import { Badge } from '@/components/ui';
import {
  formatDataQualityLabel,
  formatDataQualityTooltip,
  type IncomeDataQualityStatus,
} from '@/api/income';

export interface DataQualityBadgeProps {
  quality: IncomeDataQualityStatus;
  style?: React.CSSProperties;
}

/**
 * Reusable DataQuality visual contract for Proventos (APP-26C).
 *
 * - COMPLETE -> positive subtle badge ("Completo")
 * - PARTIAL -> warning/amber badge ("Parcial", never red error!)
 * - INSUFFICIENT_DATA -> neutral/muted badge ("Dados insuficientes")
 */
export function DataQualityBadge({ quality, style }: DataQualityBadgeProps) {
  const variant =
    quality === 'COMPLETE' ? 'positive' : quality === 'PARTIAL' ? 'warning' : 'neutral';
  const label = formatDataQualityLabel(quality);
  const tooltip = formatDataQualityTooltip(quality);

  return (
    <span title={tooltip} aria-label={tooltip} style={{ display: 'inline-flex', ...style }}>
      <Badge variant={variant}>{label}</Badge>
    </span>
  );
}
