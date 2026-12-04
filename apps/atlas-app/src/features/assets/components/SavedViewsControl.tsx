import React, { useMemo, useState } from 'react';
import { ApiError } from '@atlas/api-client';
import { colors, borderRadius, spacing } from '@atlas/ui';
import { Button, Input, Modal } from '../../../components/ui';
import type { SavedRadarViewDto } from '../api';
import {
  useCreateSavedRadarView,
  useDeleteSavedRadarView,
  useSavedRadarViews,
  useUpdateSavedRadarView,
} from '../hooks';
import {
  canonicalScreenerState,
  isSavedViewDirty,
  savedViewStateToScreenerState,
  screenerStatesEquivalent,
  screenerStateToSavedViewState,
  type ScreenerState,
} from '../screener-model';

/**
 * APP-24B-R4 — saved screener shortcut ("Views salvas").
 *
 * This control only saves/reapplies criteria and writes the canonical URL
 * query state through onApply. It never refreshes the Radar, calls a provider,
 * creates positions or mutates financial data.
 */

const NAME_MAX_LENGTH = 60;
const MAX_VIEWS = 20;

type DialogMode = 'create' | 'rename' | 'delete' | null;

interface Feedback {
  kind: 'positive' | 'negative';
  message: string;
}

export interface SavedViewsControlProps {
  state: ScreenerState;
  onApply: (state: ScreenerState) => void;
}

function messageForError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'RADAR.SAVED_VIEW_NAME_CONFLICT') {
      return 'Já existe uma view salva com este nome.';
    }
    if (error.code === 'RADAR.SAVED_VIEW_LIMIT_REACHED') {
      return `Limite de ${MAX_VIEWS} views salvas por usuário atingido.`;
    }
    return error.message;
  }
  return 'Não foi possível concluir a operação. Tente novamente.';
}

export const SavedViewsControl: React.FC<SavedViewsControlProps> = ({ state, onApply }) => {
  const { data, isLoading } = useSavedRadarViews();
  const createView = useCreateSavedRadarView();
  const updateView = useUpdateSavedRadarView();
  const deleteView = useDeleteSavedRadarView();

  const views = useMemo(() => data?.data ?? [], [data]);
  const [lastAppliedId, setLastAppliedId] = useState<string | null>(null);
  const [mode, setMode] = useState<DialogMode>(null);
  const [nameInput, setNameInput] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const activeView = useMemo(
    () => views.find((view) => screenerStatesEquivalent(view.state, state)) ?? null,
    [views, state],
  );
  const lastAppliedView = useMemo(
    () => views.find((view) => view.id === lastAppliedId) ?? null,
    [views, lastAppliedId],
  );
  const selectedView: SavedRadarViewDto | null = activeView ?? lastAppliedView;
  const dirty = selectedView !== null && isSavedViewDirty(selectedView, state);
  const busy = createView.isPending || updateView.isPending || deleteView.isPending;
  const limitReached = views.length >= MAX_VIEWS;

  const openCreate = (): void => {
    setNameInput('');
    setNameError(null);
    setFeedback(null);
    setMode('create');
  };

  const openRename = (): void => {
    if (!selectedView) return;
    setNameInput(selectedView.name);
    setNameError(null);
    setFeedback(null);
    setMode('rename');
  };

  const openDelete = (): void => {
    if (!selectedView) return;
    setFeedback(null);
    setMode('delete');
  };

  const validateName = (value: string): string | null => {
    const trimmed = value.trim();
    if (trimmed.length === 0) return 'Informe um nome para a view.';
    if (trimmed.length > NAME_MAX_LENGTH) {
      return `O nome deve ter no máximo ${NAME_MAX_LENGTH} caracteres.`;
    }
    return null;
  };

  const submitCreate = async (): Promise<void> => {
    const error = validateName(nameInput);
    if (error) {
      setNameError(error);
      return;
    }
    try {
      const response = await createView.mutateAsync({
        name: nameInput.trim(),
        state: screenerStateToSavedViewState(state),
      });
      setLastAppliedId(response.data.id);
      setMode(null);
      setFeedback({ kind: 'positive', message: `View "${response.data.name}" salva.` });
    } catch (err) {
      setNameError(messageForError(err));
    }
  };

  const submitRename = async (): Promise<void> => {
    if (!selectedView) return;
    const error = validateName(nameInput);
    if (error) {
      setNameError(error);
      return;
    }
    try {
      const response = await updateView.mutateAsync({
        id: selectedView.id,
        name: nameInput.trim(),
      });
      setLastAppliedId(response.data.id);
      setMode(null);
      setFeedback({ kind: 'positive', message: 'View renomeada.' });
    } catch (err) {
      setNameError(messageForError(err));
    }
  };

  const submitUpdate = async (): Promise<void> => {
    if (!selectedView) return;
    try {
      const response = await updateView.mutateAsync({
        id: selectedView.id,
        state: canonicalScreenerState(state),
      });
      setLastAppliedId(response.data.id);
      setFeedback({ kind: 'positive', message: 'View atualizada com os filtros atuais.' });
    } catch (err) {
      setFeedback({ kind: 'negative', message: messageForError(err) });
    }
  };

  const submitDelete = async (): Promise<void> => {
    if (!selectedView) return;
    try {
      await deleteView.mutateAsync(selectedView.id);
      if (lastAppliedId === selectedView.id) setLastAppliedId(null);
      setMode(null);
      setFeedback({ kind: 'positive', message: 'View excluída. O Radar não foi alterado.' });
    } catch (err) {
      setMode(null);
      setFeedback({ kind: 'negative', message: messageForError(err) });
    }
  };

  const applySelected = (id: string): void => {
    const view = views.find((entry) => entry.id === id);
    if (!view) return;
    onApply(savedViewStateToScreenerState(view.state));
    setLastAppliedId(view.id);
    setFeedback(null);
  };

  return (
    <div
      data-testid="radar-saved-views"
      style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}
    >
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
        <span style={{ fontSize: '0.75rem', color: colors.textSecondary, fontWeight: 600 }}>
          Views salvas
        </span>
        <select
          aria-label="Aplicar view salva"
          data-testid="radar-saved-views-select"
          value={selectedView?.id ?? ''}
          onChange={(event) => applySelected(event.target.value)}
          disabled={isLoading || views.length === 0}
          style={{
            height: '34px',
            minWidth: '210px',
            padding: '0 8px',
            borderRadius: `${borderRadius.md}px`,
            border: `1px solid ${colors.border}`,
            backgroundColor: colors.surface,
            color: colors.textPrimary,
            colorScheme: 'dark',
            fontSize: '0.8125rem',
          }}
        >
          <option value="">
            {isLoading
              ? 'Carregando…'
              : views.length === 0
                ? 'Nenhuma view salva.'
                : 'Selecionar view…'}
          </option>
          {views.map((view) => (
            <option key={view.id} value={view.id}>
              {view.name}
              {activeView?.id === view.id ? ' · ativa' : ''}
              {dirty && selectedView?.id === view.id ? ' · modificado' : ''}
            </option>
          ))}
        </select>

        <Button
          variant="outline"
          size="sm"
          onClick={openCreate}
          disabled={busy || limitReached}
          title={limitReached ? `Limite de ${MAX_VIEWS} views atingido.` : undefined}
          data-testid="radar-saved-views-save"
        >
          {views.length === 0 ? 'Salvar filtros atuais' : 'Salvar view atual'}
        </Button>

        {selectedView && (
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void submitUpdate()}
              disabled={busy || !dirty}
              title={
                dirty
                  ? 'Substituir os critérios salvos pelos filtros atuais'
                  : 'A view já reflete os filtros atuais'
              }
              data-testid="radar-saved-views-update"
            >
              {updateView.isPending ? 'Atualizando…' : 'Atualizar view'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={openRename}
              disabled={busy}
              data-testid="radar-saved-views-rename"
            >
              Renomear
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={openDelete}
              disabled={busy}
              data-testid="radar-saved-views-delete"
            >
              Excluir
            </Button>
          </>
        )}

        <span style={{ fontSize: '0.6875rem', color: colors.textMuted }}>
          {views.length}/{MAX_VIEWS}
        </span>
        {dirty && (
          <span
            data-testid="radar-saved-views-dirty"
            style={{ fontSize: '0.6875rem', color: colors.warning }}
          >
            {selectedView?.name} · modificado (não salvo)
          </span>
        )}
      </div>

      {feedback && (
        <span
          role="status"
          style={{
            fontSize: '0.75rem',
            color: feedback.kind === 'positive' ? colors.positive : colors.negative,
          }}
        >
          {feedback.message}
        </span>
      )}

      <span style={{ fontSize: '0.6875rem', color: colors.textMuted }}>
        Uma view salva guarda apenas critérios. Aplicar não atualiza o Radar, não chama o provedor e
        não altera a carteira.
      </span>

      <Modal
        isOpen={mode === 'create'}
        onClose={() => setMode(null)}
        title="Salvar view"
        maxWidth="440px"
      >
        <div style={{ padding: `${spacing.lg}px` }}>
          <p style={{ margin: 0, fontSize: '0.8125rem', color: colors.textSecondary }}>
            Salve os filtros e a ordenação atuais com um nome.
          </p>
          <div style={{ marginTop: `${spacing.md}px` }}>
            <Input
              label="Nome da view"
              value={nameInput}
              onChange={(event) => {
                setNameInput(event.target.value);
                setNameError(null);
              }}
              maxLength={NAME_MAX_LENGTH}
              error={nameError ?? undefined}
              autoFocus
              placeholder="Ex.: Finance >=80"
              onKeyDown={(event) => {
                if (event.key === 'Enter') void submitCreate();
              }}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <Button variant="outline" size="sm" onClick={() => setMode(null)}>
              Cancelar
            </Button>
            <Button size="sm" onClick={() => void submitCreate()} disabled={createView.isPending}>
              {createView.isPending ? 'Salvando…' : 'Salvar view'}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={mode === 'rename'}
        onClose={() => setMode(null)}
        title="Renomear view"
        maxWidth="440px"
      >
        <div style={{ padding: `${spacing.lg}px` }}>
          <Input
            label="Novo nome"
            value={nameInput}
            onChange={(event) => {
              setNameInput(event.target.value);
              setNameError(null);
            }}
            maxLength={NAME_MAX_LENGTH}
            error={nameError ?? undefined}
            autoFocus
            onKeyDown={(event) => {
              if (event.key === 'Enter') void submitRename();
            }}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <Button variant="outline" size="sm" onClick={() => setMode(null)}>
              Cancelar
            </Button>
            <Button size="sm" onClick={() => void submitRename()} disabled={updateView.isPending}>
              {updateView.isPending ? 'Renomeando…' : 'Renomear'}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={mode === 'delete'}
        onClose={() => setMode(null)}
        title="Excluir view"
        maxWidth="440px"
      >
        <div style={{ padding: `${spacing.lg}px` }}>
          <p style={{ margin: 0, fontSize: '0.875rem', color: colors.textPrimary }}>
            Excluir a view &quot;{selectedView?.name}&quot;?
          </p>
          <p style={{ margin: '6px 0 0', fontSize: '0.8125rem', color: colors.textSecondary }}>
            Apenas este atalho será removido. Radar, watchlist, sinais e carteira não são alterados.
          </p>
          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: '8px',
              marginTop: `${spacing.md}px`,
            }}
          >
            <Button variant="outline" size="sm" onClick={() => setMode(null)}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => void submitDelete()}
              disabled={deleteView.isPending}
            >
              {deleteView.isPending ? 'Excluindo…' : 'Excluir view'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
