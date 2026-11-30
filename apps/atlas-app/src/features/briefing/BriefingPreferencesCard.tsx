import React, { useEffect, useState } from 'react';
import { colors, borderRadius } from '@atlas/ui';
import { Badge, Button, Card } from '../../components/ui';
import { useBriefingPreferences, useSaveBriefingPreferences } from './hooks';
import {
  DEFAULT_BRIEFING_PREFERENCES,
  type BriefingDensity,
  type BriefingFocus,
  type BriefingNewsPriority,
  type BriefingPreferencesDto,
} from './types';

type EditablePreferences = Omit<BriefingPreferencesDto, 'userId' | 'updatedAt'>;

const DEFAULTS: EditablePreferences = {
  density: DEFAULT_BRIEFING_PREFERENCES.density,
  focus: DEFAULT_BRIEFING_PREFERENCES.focus,
  watchlistPriorityEnabled: DEFAULT_BRIEFING_PREFERENCES.watchlistPriorityEnabled,
  newsPriority: DEFAULT_BRIEFING_PREFERENCES.newsPriority,
  showExternalDiscoveries: DEFAULT_BRIEFING_PREFERENCES.showExternalDiscoveries,
  showImportantNews: DEFAULT_BRIEFING_PREFERENCES.showImportantNews,
  showWatching: DEFAULT_BRIEFING_PREFERENCES.showWatching,
};

const controlStyle: React.CSSProperties = {
  height: '36px',
  padding: '0 10px',
  borderRadius: `${borderRadius.md}px`,
  border: `1px solid ${colors.border}`,
  backgroundColor: colors.surface,
  color: colors.textPrimary,
  colorScheme: 'dark',
  fontSize: '0.8125rem',
  outline: 'none',
};

const labelStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '4px',
  fontSize: '0.6875rem',
  color: colors.textMuted,
};

function toEditable(prefs: BriefingPreferencesDto): EditablePreferences {
  return {
    density: prefs.density,
    focus: prefs.focus,
    watchlistPriorityEnabled: prefs.watchlistPriorityEnabled,
    newsPriority: prefs.newsPriority,
    showExternalDiscoveries: prefs.showExternalDiscoveries,
    showImportantNews: prefs.showImportantNews,
    showWatching: prefs.showWatching,
  };
}

/**
 * APP-24E-R2 — settings for the daily briefing presentation.
 * Changes only what the Today screen shows, never the underlying facts.
 */
export const BriefingPreferencesCard: React.FC = () => {
  const { data, isError } = useBriefingPreferences();
  const save = useSaveBriefingPreferences();
  const [form, setForm] = useState<EditablePreferences>(DEFAULTS);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (data?.data) setForm(toEditable(data.data));
  }, [data?.data]);

  const update = <K extends keyof EditablePreferences>(
    key: K,
    value: EditablePreferences[K],
  ): void => {
    setStatus(null);
    setError(null);
    setForm((current) => ({ ...current, [key]: value }));
  };

  const handleSave = async (next: EditablePreferences = form): Promise<void> => {
    setStatus(null);
    setError(null);
    try {
      const response = await save.mutateAsync(next);
      setForm(toEditable(response.data));
      setStatus('Preferências do briefing salvas.');
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : 'Não foi possível salvar as preferências do briefing.',
      );
    }
  };

  return (
    <Card data-testid="briefing-preferences-card">
      <div
        style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}
      >
        <div>
          <h3
            style={{ margin: 0, fontSize: '0.9375rem', fontWeight: 700, color: colors.textPrimary }}
          >
            Briefing diário
          </h3>
          <p style={{ margin: '2px 0 0', fontSize: '0.75rem', color: colors.textSecondary }}>
            Escolha como o Hoje organiza a informação. Não altera scores, sinais, posições ou dados
            financeiros.
          </p>
        </div>
        <Badge variant="neutral">Somente apresentação</Badge>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
          gap: '10px',
          marginTop: '12px',
        }}
      >
        <label style={labelStyle}>
          Densidade
          <select
            value={form.density}
            onChange={(event) => update('density', event.target.value as BriefingDensity)}
            style={controlStyle}
            data-testid="briefing-density"
          >
            <option value="COMPACT">Compacto</option>
            <option value="STANDARD">Padrão</option>
            <option value="DETAILED">Detalhado</option>
          </select>
        </label>

        <label style={labelStyle}>
          Foco
          <select
            value={form.focus}
            onChange={(event) => update('focus', event.target.value as BriefingFocus)}
            style={controlStyle}
            data-testid="briefing-focus"
          >
            <option value="BALANCED">Equilibrado</option>
            <option value="OWNED">Minha carteira</option>
            <option value="DISCOVERY">Descobertas</option>
          </select>
        </label>

        <label style={labelStyle}>
          Notícias
          <select
            value={form.newsPriority}
            onChange={(event) => update('newsPriority', event.target.value as BriefingNewsPriority)}
            style={controlStyle}
            data-testid="briefing-news-priority"
          >
            <option value="BALANCED">Equilibrado</option>
            <option value="OWNED">Priorizar carteira</option>
            <option value="WATCHLIST">Priorizar acompanhados</option>
          </select>
        </label>

        <label style={{ ...labelStyle, justifyContent: 'flex-end' }}>
          &nbsp;
          <span style={{ display: 'flex', alignItems: 'center', gap: '8px', minHeight: '36px' }}>
            <input
              type="checkbox"
              checked={form.watchlistPriorityEnabled}
              onChange={(event) => update('watchlistPriorityEnabled', event.target.checked)}
              data-testid="briefing-watchlist-priority"
            />
            <span style={{ fontSize: '0.75rem', color: colors.textSecondary }}>
              Priorizar acompanhados
            </span>
          </span>
        </label>
      </div>

      <div style={{ marginTop: '10px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
        <span style={{ fontSize: '0.6875rem', color: colors.textMuted }}>
          Blocos opcionais no Hoje
        </span>
        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '0.75rem',
            color: colors.textSecondary,
          }}
        >
          <input
            type="checkbox"
            checked={form.showExternalDiscoveries}
            onChange={(event) => update('showExternalDiscoveries', event.target.checked)}
            data-testid="briefing-show-external"
          />
          Descobertas externas
        </label>
        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '0.75rem',
            color: colors.textSecondary,
          }}
        >
          <input
            type="checkbox"
            checked={form.showImportantNews}
            onChange={(event) => update('showImportantNews', event.target.checked)}
            data-testid="briefing-show-news"
          />
          Notícias importantes
        </label>
        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '0.75rem',
            color: colors.textSecondary,
          }}
        >
          <input
            type="checkbox"
            checked={form.showWatching}
            onChange={(event) => update('showWatching', event.target.checked)}
            data-testid="briefing-show-watching"
          />
          Acompanhando
        </label>
        <span style={{ fontSize: '0.6875rem', color: colors.textMuted }}>
          O que mudou, os destaques do Radar e a qualidade dos dados permanecem sempre visíveis.
        </span>
      </div>

      <div
        style={{
          marginTop: '12px',
          display: 'flex',
          gap: '8px',
          flexWrap: 'wrap',
          alignItems: 'center',
        }}
      >
        <Button
          variant="primary"
          size="sm"
          onClick={() => void handleSave()}
          disabled={save.isPending}
          data-testid="briefing-save"
        >
          {save.isPending ? 'Salvando…' : 'Salvar preferências'}
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void handleSave(DEFAULTS)}
          disabled={save.isPending}
          data-testid="briefing-reset-defaults"
        >
          Restaurar padrão
        </Button>
        {status && (
          <span
            style={{ fontSize: '0.75rem', color: colors.positive }}
            data-testid="briefing-save-status"
          >
            {status}
          </span>
        )}
        {(error || isError) && (
          <span
            style={{ fontSize: '0.75rem', color: colors.negative }}
            data-testid="briefing-save-error"
          >
            {error ?? 'Não foi possível carregar as preferências.'}
          </span>
        )}
      </div>
    </Card>
  );
};
