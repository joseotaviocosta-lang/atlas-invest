import React, { useState } from 'react';
import { Card, Badge, Button } from '../../../components/ui';
import { colors, spacing } from '@atlas/ui';
import { importsApi } from '../api';
import { downloadBlobAsFile } from '../../portfolio/export-utils';

/**
 * APP-23D — Atlas universal investment template.
 *
 * A manual transport for institutions without a specific importer. It is not a
 * broker export and not a backup, and it never promises foreign tax support.
 */
export const AtlasTemplateCard: React.FC = () => {
  const [busy, setBusy] = useState<'xlsx' | 'csv' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleDownload = async (format: 'xlsx' | 'csv') => {
    setBusy(format);
    setError(null);
    try {
      const blob = await importsApi.downloadTemplate(format);
      downloadBlobAsFile(
        blob,
        format === 'csv'
          ? 'Atlas_Importacao_Investimentos.csv'
          : 'Atlas_Importacao_Investimentos.xlsx',
      );
    } catch {
      setError('Não foi possível gerar o modelo agora. Tente novamente.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card
      data-testid="atlas-template-card"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: `${spacing.sm}px`,
        padding: `${spacing.lg}px`,
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: `${spacing.sm}px`,
          flexWrap: 'wrap',
        }}
      >
        <div>
          <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 600, color: colors.textPrimary }}>
            Modelo de importação do Atlas
          </h3>
          <p style={{ margin: '2px 0 0 0', fontSize: '0.8125rem', color: colors.textSecondary }}>
            Use este modelo para importar operações de instituições ainda sem integração
            específica. É um formato do Atlas — não é backup nem extrato da corretora.
          </p>
        </div>
        <Badge variant="positive" style={{ fontSize: '0.6875rem' }}>
          Disponível
        </Badge>
      </div>

      <div style={{ display: 'flex', gap: `${spacing.sm}px`, flexWrap: 'wrap' }}>
        <Button
          variant="primary"
          size="sm"
          onClick={() => void handleDownload('xlsx')}
          disabled={busy !== null}
        >
          {busy === 'xlsx' ? 'Gerando…' : 'Baixar XLSX'}
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void handleDownload('csv')}
          disabled={busy !== null}
        >
          {busy === 'csv' ? 'Gerando…' : 'Baixar CSV'}
        </Button>
      </div>

      <ul
        style={{
          margin: 0,
          paddingLeft: '1rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '2px',
        }}
      >
        <li style={{ fontSize: '0.6875rem', color: colors.textSecondary, lineHeight: 1.35 }}>
          Compras e vendas brasileiras e internacionais podem ser registradas; rendimentos
          estrangeiros são registrados com bruto, retenção no exterior e líquido.
        </li>
        <li style={{ fontSize: '0.6875rem', color: colors.textSecondary, lineHeight: 1.35 }}>
          Depósitos, retiradas e tarifas são movimentações de caixa. Câmbio permanece somente em
          prévia nesta fase.
        </li>
        <li style={{ fontSize: '0.6875rem', color: colors.textSecondary, lineHeight: 1.35 }}>
          Tributação internacional não suportada: ativos no exterior não entram na apuração
          brasileira, mesmo quando a posição é registrada.
        </li>
        <li style={{ fontSize: '0.6875rem', color: colors.textSecondary, lineHeight: 1.35 }}>
          A prévia mostra tudo antes de gravar: nada é importado automaticamente.
        </li>
      </ul>

      {error && (
        <div role="alert" style={{ fontSize: '0.75rem', color: colors.negative }}>
          {error}
        </div>
      )}
    </Card>
  );
};
