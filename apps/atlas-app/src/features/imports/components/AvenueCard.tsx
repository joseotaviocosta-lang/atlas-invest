import React, { useRef, useState } from 'react';
import { Card, Badge, Button } from '../../../components/ui';
import { colors, spacing, borderRadius } from '@atlas/ui';
import { formatBytes } from '../helpers';
import type { SelectedFilePayload } from './FileDropzone';

export interface AvenueCardProps {
  onFileSelect?: (payload: SelectedFilePayload) => void;
  isLoading?: boolean;
}

/**
 * APP-23C-R1 — Avenue honest capability card.
 *
 * Displays partial file-based import support for Avenue documents:
 * 1. Monthly Investment Statement (.pdf)
 * 2. Apex / Avenue Trade Confirmation (.pdf)
 *
 * It reinforces safety invariants:
 * - Preview only; no automated confirmation into owner portfolio.
 * - Missing exchange requires manual review.
 * - Foreign tax is strictly out of Brazilian scope.
 * - No automatic connection / API.
 */
export const AvenueCard: React.FC<AvenueCardProps> = ({ onFileSelect, isLoading = false }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMessage(null);
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const file = files[0];
    if (!file) return;

    const nameLower = file.name.toLowerCase();
    if (!nameLower.endsWith('.pdf')) {
      setErrorMessage('Selecione um arquivo PDF oficial da Avenue (.pdf).');
      return;
    }

    const MAX_PDF_SIZE = 10 * 1024 * 1024; // 10 MB
    if (file.size > MAX_PDF_SIZE) {
      setErrorMessage(`Arquivo excede o limite máximo de 10 MB (${formatBytes(file.size)}).`);
      return;
    }

    try {
      const arrayBuffer = await file.arrayBuffer();
      const bytes = new Uint8Array(arrayBuffer);
      let binary = '';
      const len = bytes.byteLength;
      for (let i = 0; i < len; i++) {
        binary += String.fromCharCode(bytes[i]!);
      }
      const content = btoa(binary);

      onFileSelect?.({
        name: file.name,
        size: file.size,
        content,
        isXlsx: false,
        isPdf: true,
        hint: {
          sourceType: 'AVENUE_PDF',
          formatName: 'Documento Avenue (PDF)',
        },
      });
    } catch {
      setErrorMessage('Falha ao ler o arquivo PDF selecionado. Tente novamente.');
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };
  return (
    <Card
      data-testid="avenue-card"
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
            Avenue Securities
          </h3>
          <p style={{ margin: '2px 0 0 0', fontSize: '0.8125rem', color: colors.textSecondary }}>
            Suporte parcial por arquivo: Statement mensal e Confirmação de operação
          </p>
        </div>
        <Badge variant="neutral" style={{ fontSize: '0.6875rem' }}>
          Suporte parcial por arquivo
        </Badge>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          gap: `${spacing.sm}px`,
          marginTop: `${spacing.xs}px`,
        }}
      >
        <div
          style={{
            padding: `${spacing.sm}px`,
            borderRadius: `${borderRadius.sm}px`,
            backgroundColor: colors.surface,
            border: `1px solid ${colors.border}`,
          }}
        >
          <div style={{ fontSize: '0.75rem', fontWeight: 600, color: colors.textPrimary }}>
            📄 Extrato Mensal (Statement)
          </div>
          <div style={{ fontSize: '0.6875rem', color: colors.textSecondary, marginTop: '2px' }}>
            Posições em custódia e saldo em caixa (snapshot para conciliação) + histórico de dividendos e
            retenções no exterior agrupados deterministicamente.
          </div>
        </div>

        <div
          style={{
            padding: `${spacing.sm}px`,
            borderRadius: `${borderRadius.sm}px`,
            backgroundColor: colors.surface,
            border: `1px solid ${colors.border}`,
          }}
        >
          <div style={{ fontSize: '0.75rem', fontWeight: 600, color: colors.textPrimary }}>
            📑 Confirmação de Operação (Trade Confirmation)
          </div>
          <div style={{ fontSize: '0.6875rem', color: colors.textSecondary, marginTop: '2px' }}>
            Compras e vendas em USD pela Apex Clearing, frações de ações, CUSIP, taxas e número de negócio
            (Trade#).
          </div>
        </div>
      </div>

      <ul
        style={{
          margin: `${spacing.xs}px 0 0 0`,
          paddingLeft: '1rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '2px',
        }}
      >
        <li style={{ fontSize: '0.6875rem', color: colors.textSecondary, lineHeight: 1.35 }}>
          Visualização preliminar (preview): como o documento não declara a bolsa do ativo (exchange), as
          linhas exigem revisão e não são gravadas automaticamente na carteira.
        </li>
        <li style={{ fontSize: '0.6875rem', color: colors.textSecondary, lineHeight: 1.35 }}>
          Isolamento tributário: retenções nos EUA são registradas como FOREIGN_WITHHOLDING e não
          alimentam DARF 6015 nem motores de IRPF brasileiro.
        </li>
        <li style={{ fontSize: '0.6875rem', color: colors.textSecondary, lineHeight: 1.35 }}>
          Nenhuma conexão automática ou API pessoal: importação exclusivamente manual de arquivos PDF oficiais.
        </li>
      </ul>

      {onFileSelect && (
        <div
          style={{
            marginTop: `${spacing.sm}px`,
            paddingTop: `${spacing.sm}px`,
            borderTop: `1px solid ${colors.border}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: `${spacing.sm}px`,
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,application/pdf"
            style={{ display: 'none' }}
            onChange={handleFileChange}
            aria-label="Selecionar arquivo Avenue em PDF"
            data-testid="avenue-file-input"
          />
          <div style={{ fontSize: '0.8125rem', color: colors.textSecondary }}>
            Selecione seu Statement mensal ou Confirmação de Operação (.pdf) para visualizar a prévia:
          </div>
          <Button
            variant="secondary"
            onClick={() => fileInputRef.current?.click()}
            disabled={isLoading}
            data-testid="avenue-select-file-button"
            style={{ fontWeight: 600 }}
          >
            Selecionar arquivo (.pdf)
          </Button>
        </div>
      )}

      {errorMessage && (
        <div
          data-testid="avenue-error-message"
          style={{
            marginTop: `${spacing.xs}px`,
            padding: `${spacing.sm}px`,
            backgroundColor: `${colors.negative}15`,
            border: `1px solid ${colors.negative}40`,
            borderRadius: `${borderRadius.sm}px`,
            color: colors.negative,
            fontSize: '0.75rem',
          }}
        >
          ⚠️ {errorMessage}
        </div>
      )}
    </Card>
  );
};
