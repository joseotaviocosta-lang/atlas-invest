import React from 'react';
import { Card, Badge } from '../../../components/ui';
import {
  colors,
  spacing,
  borderRadius,
  IMPORT_HUB_CARDS,
  importHubStatusVariant,
} from '@atlas/ui';

/**
 * APP-23A — honest source hub.
 *
 * Shows who holds the custody and which documents the Atlas can already read.
 * It never offers a "connect" action and never labels a source as supported
 * before a validated parser exists.
 */
export const InstitutionSourcesCard: React.FC = () => {
  return (
    <Card
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: `${spacing.md}px`,
        padding: `${spacing.lg}px`,
      }}
    >
      <div>
        <h3
          style={{
            margin: 0,
            fontSize: '1rem',
            fontWeight: 600,
            color: colors.textPrimary,
          }}
        >
          Fontes & Instituições
        </h3>
        <p style={{ margin: '2px 0 0 0', fontSize: '0.8125rem', color: colors.textSecondary }}>
          O Atlas separa quem custodia o investimento do documento que comprova o dado. A mesma
          corretora pode aparecer em mais de um arquivo — e a B3 não é a corretora.
        </p>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
          gap: `${spacing.md}px`,
        }}
      >
        {IMPORT_HUB_CARDS.map((card) => (
          <div
            key={card.id}
            data-testid={`import-source-card-${card.id}`}
            style={{
              padding: `${spacing.md}px`,
              borderRadius: `${borderRadius.md}px`,
              backgroundColor: colors.surface,
              border: `1px solid ${colors.border}`,
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: `${spacing.sm}px`,
              }}
            >
              <span style={{ fontSize: '0.875rem', fontWeight: 600, color: colors.textPrimary }}>
                {card.title}
              </span>
              <Badge variant={importHubStatusVariant(card.status)} style={{ fontSize: '0.6875rem' }}>
                {card.statusLabel}
              </Badge>
            </div>
            <div style={{ fontSize: '0.75rem', color: colors.accent, fontWeight: 500 }}>
              {card.institution}
            </div>
            <div style={{ fontSize: '0.75rem', color: colors.textSecondary, lineHeight: 1.4 }}>
              {card.description}
            </div>
            <ul
              style={{
                margin: '4px 0 0 0',
                paddingLeft: '1rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '2px',
              }}
            >
              {card.notes.map((note) => (
                <li
                  key={note}
                  style={{ fontSize: '0.6875rem', color: colors.textSecondary, lineHeight: 1.35 }}
                >
                  {note}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <p style={{ margin: 0, fontSize: '0.6875rem', color: colors.textMuted }}>
        Nenhuma conexão automática com instituições. Importação sempre por arquivo, com prévia e
        confirmação.
      </p>
    </Card>
  );
};
