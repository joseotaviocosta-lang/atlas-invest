import React, { useEffect, useState } from 'react';
import { colors, borderRadius } from '@atlas/ui';
import { Button, Card } from '../../components/ui';
import {
  useAttentionPreferences,
  useUpdateAttentionPreferences,
  type AttentionPreferencesDto,
} from './api';

/**
 * APP-24D-R1 — attention preferences (delivery only; history is preserved).
 */

type ToggleKey = 'scoreChangeEnabled' | 'highlightEnabled' | 'importantNewsEnabled' | 'externalDiscoveryEnabled' | 'watchlistPriorityEnabled';
const TOGGLES: Array<{ key: ToggleKey; label: string }> = [
  { key: 'scoreChangeEnabled', label: 'Mudanças no score de mercado' },
  { key: 'highlightEnabled', label: 'Entrada/saída de destaque' },
  { key: 'importantNewsEnabled', label: 'Notícias importantes' },
  { key: 'externalDiscoveryEnabled', label: 'Novos ativos externos' },
  { key: 'watchlistPriorityEnabled', label: 'Priorizar ativos acompanhados' },
];

const DEFAULTS: Omit<AttentionPreferencesDto, 'mutedAssetIds'> = {
  scoreChangeEnabled: true,
  highlightEnabled: true,
  importantNewsEnabled: true,
  externalDiscoveryEnabled: true,
  watchlistPriorityEnabled: true,
  scoreSensitivity: 'STANDARD',
};

export const AttentionPreferencesCard: React.FC = () => {
  const { data, isLoading } = useAttentionPreferences();
  const update = useUpdateAttentionPreferences();
  const [form, setForm] = useState(DEFAULTS);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (data?.data) {
      setForm({
        scoreChangeEnabled: data.data.scoreChangeEnabled,
        highlightEnabled: data.data.highlightEnabled,
        importantNewsEnabled: data.data.importantNewsEnabled,
        externalDiscoveryEnabled: data.data.externalDiscoveryEnabled,
        watchlistPriorityEnabled: data.data.watchlistPriorityEnabled,
        scoreSensitivity: data.data.scoreSensitivity,
      });
    }
  }, [data]);

  const save = async (): Promise<void> => {
    setSaved(false);
    await update.mutateAsync(form);
    setSaved(true);
  };

  return (
    <Card data-testid="attention-preferences-card" style={{ marginBottom: '24px' }}>
      <h3 style={{ margin: '0 0 4px', fontSize: '1rem', fontWeight: 700, color: colors.textPrimary }}>
        Alertas de atenção
      </h3>
      <p style={{ margin: '0 0 12px', fontSize: '0.8125rem', color: colors.textSecondary }}>
        Escolha sobre o que quer ser avisado. Ajustar preferências não apaga o histórico de sinais.
      </p>
      {isLoading ? (
        <div style={{ fontSize: '0.8125rem', color: colors.textMuted }}>Carregando preferências…</div>
      ) : (
        <>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {TOGGLES.map((toggle) => (
              <label key={toggle.key} style={{ fontSize: '0.8125rem', color: colors.textSecondary }}>
                <input
                  type="checkbox"
                  checked={Boolean(form[toggle.key])}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, [toggle.key]: event.target.checked }))
                  }
                />{' '}
                {toggle.label}
              </label>
            ))}
          </div>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', marginTop: '12px', flexWrap: 'wrap' }}>
            <label style={{ fontSize: '0.8125rem', color: colors.textSecondary }}>
              Sensibilidade do Radar:{' '}
              <select
                value={form.scoreSensitivity}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    scoreSensitivity: event.target.value as AttentionPreferencesDto['scoreSensitivity'],
                  }))
                }
                style={{ minHeight: '34px', borderRadius: `${borderRadius.sm}px` }}
              >
                <option value="CONSERVATIVE">Menos alertas (Δ ≥ 10)</option>
                <option value="STANDARD">Padrão (Δ ≥ 5)</option>
                <option value="SENSITIVE">Mais sensível (Δ ≥ 3)</option>
              </select>
            </label>
            <Button variant="outline" size="sm" onClick={() => void save()} disabled={update.isPending}>
              {update.isPending ? 'Salvando…' : 'Salvar preferências'}
            </Button>
            {saved && <span style={{ fontSize: '0.75rem', color: colors.positive }}>Preferências salvas.</span>}
          </div>
        </>
      )}
    </Card>
  );
};
