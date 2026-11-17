import React from 'react';
import { Link } from 'react-router-dom';
import { Button, Card } from '../../../components/ui';
import { ManualRefreshButton } from './ManualRefreshButton';
import { colors, spacing } from '@atlas/ui';

export const TodayQuickActions: React.FC = () => (
  <Card data-testid="today-quick-actions" style={{ marginBottom: `${spacing.lg}px` }}>
    <h3 style={{ margin: `0 0 ${spacing.sm}px 0`, fontSize: '1rem', fontWeight: 600, color: colors.textPrimary }}>
      Ações rápidas
    </h3>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: `${spacing.sm}px` }}>
      <ManualRefreshButton variant="primary" />
      <Link to="/import" style={{ textDecoration: 'none' }}>
        <Button variant="secondary" size="md" style={{ minHeight: '44px' }} data-testid="today-action-import">
          Importar movimentações
        </Button>
      </Link>
      <Link to="/portfolio" style={{ textDecoration: 'none' }}>
        <Button variant="secondary" size="md" style={{ minHeight: '44px' }} data-testid="today-action-export">
          Exportar Excel
        </Button>
      </Link>
      <Link to="/settings" style={{ textDecoration: 'none' }}>
        <Button variant="secondary" size="md" style={{ minHeight: '44px' }} data-testid="today-action-backup">
          Gerar backup
        </Button>
      </Link>
      <Link to="/tax" style={{ textDecoration: 'none' }}>
        <Button variant="outline" size="md" style={{ minHeight: '44px' }} data-testid="today-action-fiscal">
          Ver Fiscal
        </Button>
      </Link>
    </div>
  </Card>
);
