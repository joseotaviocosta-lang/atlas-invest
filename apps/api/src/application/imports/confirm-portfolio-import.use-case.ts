import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { LocalDate, Money } from '@atlas/domain';
import { DuplicateExternalTransactionError, type IFxEventRepository } from '@atlas/database';
import type { ClassifiedCandidate } from '@atlas/import-engine';
import {
  verifyUnsettledTradeResolution,
  validateUnsettledResolutionMetadata,
} from '@atlas/import-engine';
import { CreateTransactionUseCase, type CreateTransactionCommand } from '../transactions';
import { ImportValidationError } from './import-validation.error';
import {
  PreviewPortfolioImportUseCase,
  type ImportRowOverride,
  type PreviewPortfolioImportCommand,
} from './preview-portfolio-import.use-case';
import { IntegrationRunService } from './integration-run.service';
import { FX_EVENT_REPOSITORY } from '../../database/tokens';

export interface ConfirmRowDecision {
  rowNumber: number;
  action: 'import' | 'skip';
  assetId?: string;
  accountId?: string;
  /**
   * Typed review resolution for the pre-baseline unsettled-trade exception.
   * Request-scoped (never persisted as config): the backend re-verifies
   * eligibility against the server-computed candidate and records the
   * outcome in ledger notes. A forged resolution on an ineligible row is
   * rejected — it can never promote a row to READY by itself.
   */
  resolution?: {
    type: 'PRE_BASELINE_NOT_COVERED_BY_SNAPSHOT';
    reason: string;
    declaredSettlementDate?: string;
  };
}

export interface ConfirmPortfolioImportCommand extends PreviewPortfolioImportCommand {
  decisions: ConfirmRowDecision[];
  /**
   * Phase 5P-PRE: operational run opened by preview. When present, confirmed
   * rows are stamped with the run id and the run records the outcome.
   * Absent preserves the legacy unlink behavior.
   */
  runId?: string;
  /** APP-23C-R2A: single-event confirmation target row */
  selectedRowNumber?: number;
}

export type ImportRowFailureKind = 'pending-review' | 'unsupported' | 'error';

export interface ImportRowFailure {
  rowNumber: number;
  message: string;
  /**
   * Selective-confirmation semantics: only 'error' means an unexpected
   * processing/persistence failure. 'pending-review' rows stay re-previewable
   * (never user-ignored); 'unsupported' rows were deliberately not persisted.
   * Neither ever counts as a technical error.
   */
  kind: ImportRowFailureKind;
}

export interface PortfolioImportReceipt {
  receiptId: string;
  portfolioId: string;
  provider: string;
  fileName: string;
  totalRows: number;
  created: number;
  skippedDuplicates: number;
  skippedByUser: number;
  failed: ImportRowFailure[];
  /** Server-derived outcome breakdown (single source of truth for receipt UI). */
  pendingReviewCount: number;
  unsupportedCount: number;
  errorCount: number;
  transactionIds: string[];
  /** APP-23G-R1 — FX events persisted by this confirmation (not transactions). */
  fxEventIds?: string[];
  /** APP-23C-R2A — Single-event confirmation provenance */
  source?: string;
  sourceRowNumber?: number;
  sourceEventIdentity?: string;
  confirmedAt: string;
}

@Injectable()
export class ConfirmPortfolioImportUseCase {
  /**
   * Portfolio-scoped confirm serialization (Phase 5K-R1).
   *
   * The duplicate pre-check reads committed ledger state, so two concurrent
   * confirms for the same portfolio must not interleave check-then-write.
   * This in-process mutex serializes confirms per portfolioId; the
   * (portfolioId, provider, externalId) unique constraint remains the
   * backstop for external-id collisions across processes, and unique
   * violations are recovered into idempotent receipts below.
   */
  private readonly confirmLocks = new Map<string, Promise<void>>();

  constructor(
    @Inject(PreviewPortfolioImportUseCase)
    private readonly preview: PreviewPortfolioImportUseCase,
    @Inject(CreateTransactionUseCase)
    private readonly createTransactionUseCase: CreateTransactionUseCase,
    @Inject(IntegrationRunService)
    private readonly runService: IntegrationRunService,
    @Inject(FX_EVENT_REPOSITORY)
    private readonly fxEventRepository: IFxEventRepository,
  ) {}

  async execute(command: ConfirmPortfolioImportCommand): Promise<PortfolioImportReceipt> {
    return this.withPortfolioLock(command.portfolioId, () => this.executeLocked(command));
  }

  private async withPortfolioLock<T>(portfolioId: string, fn: () => Promise<T>): Promise<T> {
    const tail = this.confirmLocks.get(portfolioId) ?? Promise.resolve();
    let release: () => void = () => {};
    const head = new Promise<void>((resolve) => {
      release = resolve;
    });
    const chained = tail.then(() => head);
    this.confirmLocks.set(portfolioId, chained);
    await tail;
    try {
      return await fn();
    } finally {
      release();
      if (this.confirmLocks.get(portfolioId) === chained) {
        this.confirmLocks.delete(portfolioId);
      }
    }
  }

  private async executeLocked(
    command: ConfirmPortfolioImportCommand,
  ): Promise<PortfolioImportReceipt> {
    // Fail fast on spent or foreign runs: only AWAITING_REVIEW runs accept
    // confirmation. Unknown/forged ids resolve to 404 via ownership check.
    if (command.runId) {
      const run = await this.runService.getRun(command.portfolioId, command.runId, command.userId);
      if (run.status !== 'AWAITING_REVIEW') {
        throw new ImportValidationError(
          'Esta execução já foi concluída e não aceita nova confirmação',
        );
      }
    }
    const overrides = new Map<number, ImportRowOverride>();
    for (const decision of command.decisions) {
      if (decision.assetId || decision.accountId) {
        overrides.set(decision.rowNumber, {
          assetId: decision.assetId,
          accountId: decision.accountId,
        });
      }
    }
    const preview = await this.preview.executeWithOverrides(command, overrides);
    const decisions = new Map(command.decisions.map((decision) => [decision.rowNumber, decision]));

    let targetCandidate: (typeof preview.candidates)[0] | undefined;
    if (command.sourceType === 'AVENUE_PDF') {
      if (
        preview.detectedLayout !== 'AVENUE_TRADE_CONFIRMATION' &&
        preview.detectedLayout !== 'AVENUE_INVESTMENT_STATEMENT'
      ) {
        throw new ImportValidationError(
          'Tipo de documento Avenue não suportado para confirmação no livro-razão.',
        );
      }

      if (!command.selectedRowNumber) {
        throw new ImportValidationError(
          preview.detectedLayout === 'AVENUE_INVESTMENT_STATEMENT'
            ? 'A importação de extratos Avenue exige a seleção unitária de um único evento de provento (single-event confirmation). A importação do extrato inteiro está desabilitada por segurança.'
            : 'A importação de confirmações Avenue exige a seleção unitária de um único evento (single-event confirmation). A importação em lote está desabilitada por segurança.',
        );
      }

      targetCandidate = preview.candidates.find((c) => c.rowNumber === command.selectedRowNumber);
      if (!targetCandidate) {
        throw new ImportValidationError(
          `Operação de linha #${command.selectedRowNumber} não encontrada no documento Avenue.`,
        );
      }

      if (preview.detectedLayout === 'AVENUE_INVESTMENT_STATEMENT') {
        if (targetCandidate.operation !== 'DIVIDEND') {
          throw new ImportValidationError(
            `Operação ${targetCandidate.operation} não é suportada para confirmação em extratos Avenue. Apenas eventos de DIVIDEND prontos são suportados nesta fase.`,
          );
        }

        if (
          !targetCandidate.amount ||
          Money.from(targetCandidate.amount, targetCandidate.currency || 'USD').isZero() ||
          Money.from(targetCandidate.amount, targetCandidate.currency || 'USD').isNegative()
        ) {
          throw new ImportValidationError(
            'O valor bruto do provento deve ser positivo para confirmação.',
          );
        }

        if (targetCandidate.currency !== 'USD') {
          throw new ImportValidationError(
            `Moeda ${targetCandidate.currency} não suportada para proventos Avenue.`,
          );
        }
      } else {
        if (targetCandidate.operation !== 'BUY' && targetCandidate.operation !== 'SELL') {
          throw new ImportValidationError(
            `Operação ${targetCandidate.operation} não é suportada para confirmação em notas de corretagem Avenue.`,
          );
        }
      }

      if (!targetCandidate.accountId || targetCandidate.accountResolution !== 'RESOLVED') {
        throw new ImportValidationError(
          'A conta de custódia Avenue não foi resolvida. Verifique se a conta em USD está cadastrada e mapeada.',
        );
      }

      if (!targetCandidate.assetId || targetCandidate.assetResolution !== 'RESOLVED') {
        throw new ImportValidationError(
          'O ativo estrangeiro não foi resolvido no catálogo. Cadastre o ativo com a bolsa comprovada antes de confirmar.',
        );
      }

      const hasUnknownExchange = targetCandidate.issues.some((i) => i.code === 'UNKNOWN_EXCHANGE');
      if (
        hasUnknownExchange ||
        !targetCandidate.exchange ||
        targetCandidate.exchange.toUpperCase() === 'UNKNOWN' ||
        targetCandidate.exchange.toUpperCase() === 'UNKNOWN_EXCHANGE'
      ) {
        throw new ImportValidationError(
          'A bolsa do ativo não foi comprovada (UNKNOWN_EXCHANGE). A confirmação permanece bloqueada.',
        );
      }

      if (targetCandidate.duplicate !== 'NEW') {
        throw new ImportValidationError(
          `Operação identificada como ${targetCandidate.duplicate}. A importação de duplicatas ou conflitos é rejeitada.`,
        );
      }

      if (targetCandidate.status !== 'READY') {
        throw new ImportValidationError(
          `A operação não está pronta para gravação (status: ${targetCandidate.status}).`,
        );
      }

      if (targetCandidate.issues.length > 0) {
        throw new ImportValidationError(
          `A operação possui pendências não resolvidas: ${targetCandidate.issues.map((i) => i.message).join('; ')}`,
        );
      }
    }

    const commands: CreateTransactionCommand[] = [];
    const failed: ImportRowFailure[] = [];
    const fxEventIds: string[] = [];
    let skippedDuplicates = 0;
    let skippedByUser = 0;

    for (const candidate of preview.candidates) {
      if (
        command.selectedRowNumber !== undefined &&
        candidate.rowNumber !== command.selectedRowNumber
      ) {
        skippedByUser += 1;
        continue;
      }

      const decision = decisions.get(candidate.rowNumber);
      if (decision?.action === 'skip') {
        skippedByUser += 1;
        continue;
      }

      if (candidate.fx) {
        const outcome = await this.persistFxCandidate(command, candidate);
        if (outcome.status === 'created') {
          fxEventIds.push(outcome.id);
        } else if (outcome.status === 'duplicate') {
          skippedDuplicates += 1;
        } else {
          failed.push({
            rowNumber: candidate.rowNumber,
            message: 'Câmbio com identificador externo já existente e valores diferentes',
            kind: 'error',
          });
        }
        continue;
      }

      if (candidate.status === 'DUPLICATE') {
        skippedDuplicates += 1;
        continue;
      }

      if (candidate.status === 'READY') {
        const built = this.buildCommand(command, candidate);
        if (built) {
          commands.push(built);
        } else {
          failed.push({
            rowNumber: candidate.rowNumber,
            message: 'Conta ou ativo não resolvido',
            kind: 'error',
          });
        }
        continue;
      }

      if (candidate.status === 'INVALID' || candidate.status === 'UNSUPPORTED') {
        failed.push({
          rowNumber: candidate.rowNumber,
          message: candidate.issues[0]?.message ?? 'Linha inválida para importação',
          kind: candidate.status === 'UNSUPPORTED' ? 'unsupported' : 'error',
        });
        continue;
      }

      if (candidate.duplicate === 'CONFLICT') {
        failed.push({
          rowNumber: candidate.rowNumber,
          message:
            'Mesmo identificador externo com valores diferentes: ajuste o arquivo ou vincule ao lançamento existente',
          kind: 'error',
        });
        continue;
      }

      if (candidate.duplicate === 'PROBABLE_DUPLICATE' && decision?.action === 'import') {
        const built = this.buildCommand(command, candidate);
        if (built) {
          commands.push(built);
        } else {
          failed.push({
            rowNumber: candidate.rowNumber,
            message: 'Conta ou ativo não resolvido',
            kind: 'error',
          });
        }
        continue;
      }

      // Typed unsettled-trade resolution (PART M): NEEDS_REVIEW rows gated
      // solely by pre-baseline coverage may be released by an explicit,
      // evidence-backed owner decision. Eligibility AND metadata are verified
      // server-side against the recomputed preview — a manipulated client
      // cannot force import.
      if (candidate.status === 'NEEDS_REVIEW' && decision?.resolution) {
        const release = this.tryReleaseUnsettledTrade(command, candidate, decision);
        if (release) {
          commands.push(release);
        } else {
          failed.push({
            rowNumber: candidate.rowNumber,
            message:
              'Resolução inválida para esta linha: ela não é elegível à exceção de trade pré-baseline não liquidado',
            kind: 'error',
          });
        }
        continue;
      }

      // NEEDS_REVIEW (and any other non-importable state): left pending, never
      // persisted, never marked as user-ignored. Re-preview reproduces the set.
      failed.push({
        rowNumber: candidate.rowNumber,
        message: candidate.issues[0]?.message ?? 'Linha precisa de revisão antes da importação',
        kind: candidate.status === 'NEEDS_REVIEW' ? 'pending-review' : 'error',
      });
    }

    if (preview.detectedLayout === 'AVENUE_INVESTMENT_STATEMENT' && commands.length > 1) {
      throw new ImportValidationError(
        'Mais de uma operação de extrato foi selecionada para gravação. Apenas a confirmação unitária é permitida nesta fase.',
      );
    }

    let created: { id: string }[];
    try {
      created =
        commands.length > 0 ? await this.createTransactionUseCase.executeMany(commands) : [];
    } catch (error) {
      if (error instanceof DuplicateExternalTransactionError) {
        return this.recoverIdempotentReceipt(command);
      }
      await this.recordConfirmFailure(command, error);
      throw error;
    }

    const pendingReviewCount = failed.filter((entry) => entry.kind === 'pending-review').length;
    const unsupportedCount = failed.filter((entry) => entry.kind === 'unsupported').length;
    const errorCount = failed.filter((entry) => entry.kind === 'error').length;
    const receipt: PortfolioImportReceipt = {
      receiptId: randomUUID(),
      portfolioId: command.portfolioId,
      provider: preview.provider,
      fileName: command.fileName,
      totalRows: preview.summary.totalRows,
      created: created.length + fxEventIds.length,
      skippedDuplicates,
      skippedByUser,
      failed,
      pendingReviewCount,
      unsupportedCount,
      errorCount,
      transactionIds: created.map((transaction) => transaction.id),
      ...(fxEventIds.length > 0 ? { fxEventIds } : {}),
      source: command.sourceType,
      sourceRowNumber: command.selectedRowNumber,
      sourceEventIdentity:
        targetCandidate?.externalId ??
        (targetCandidate ? `${targetCandidate.ticker}-${targetCandidate.tradeDate}` : undefined),
      confirmedAt: new Date().toISOString(),
    };
    // Phase 5P-PRE: the run records what the ledger actually received —
    // never what was merely previewed. CSV has no source snapshot, so no
    // reconciliation summary is stored here.
    if (command.runId) {
      await this.runService.linkTransactions(
        command.runId,
        command.portfolioId,
        command.userId,
        created.map((transaction) => transaction.id),
      );
      // Selective confirmation: rows left pending review keep the run PARTIAL
      // instead of marking everything resolved. Skipped-by-user rows are NOT
      // pending (explicit ignore); NEEDS_REVIEW leftovers are.
      // PARTIAL != ERROR: actual errors surface via receipt.errorCount.
      const runPendingReviewCount = failed.filter(
        (entry) => entry.kind === 'pending-review',
      ).length;
      await this.runService.recordConfirmation({
        runId: command.runId,
        portfolioId: command.portfolioId,
        userId: command.userId,
        status: runPendingReviewCount > 0 ? 'PARTIAL' : 'COMPLETED',
        confirmed: created.length + fxEventIds.length,
        // Rejected rows (invalid, unsupported, undecided) count as ignored:
        // confirmed + ignored always reconciles to the previewed total.
        ignored: skippedDuplicates + skippedByUser + failed.length,
        partial: runPendingReviewCount > 0,
      });
    }
    return receipt;
  }

  /**
   * Records an operational failure on the run (safe code + message only)
   * before surfacing the original error. No raw payloads, no stacks.
   */
  private async recordConfirmFailure(
    command: ConfirmPortfolioImportCommand,
    error: unknown,
  ): Promise<void> {
    if (!command.runId) return;
    const message = error instanceof Error ? error.message : 'Falha ao confirmar a importação';
    try {
      await this.runService.recordFailure({
        runId: command.runId,
        portfolioId: command.portfolioId,
        userId: command.userId,
        errorCode: 'IMPORT.CONFIRM_FAILED',
        errorMessage: message.slice(0, 500),
      });
    } catch {
      // Run bookkeeping must never mask the original confirm failure.
    }
  }

  /**
   * Cross-process backstop: if a concurrent confirm committed the same
   * external id first, the unique constraint rejects this batch. Re-run
   * the reconciliation against committed state and return the idempotent
   * receipt instead of surfacing a conflict to the investor.
   */
  private async recoverIdempotentReceipt(
    command: ConfirmPortfolioImportCommand,
  ): Promise<PortfolioImportReceipt> {
    const overrides = new Map<number, ImportRowOverride>();
    for (const decision of command.decisions) {
      if (decision.assetId || decision.accountId) {
        overrides.set(decision.rowNumber, {
          assetId: decision.assetId,
          accountId: decision.accountId,
        });
      }
    }
    const preview = await this.preview.executeWithOverrides(command, overrides);
    const decisions = new Map(command.decisions.map((decision) => [decision.rowNumber, decision]));
    let skippedDuplicates = 0;
    let skippedByUser = 0;
    const failed: ImportRowFailure[] = [];
    for (const candidate of preview.candidates) {
      const decision = decisions.get(candidate.rowNumber);
      if (decision?.action === 'skip') {
        skippedByUser += 1;
      } else if (candidate.status === 'DUPLICATE') {
        skippedDuplicates += 1;
      } else {
        failed.push({
          rowNumber: candidate.rowNumber,
          message:
            candidate.issues[0]?.message ??
            'Linha não importada: outra confirmação simultânea escreveu o lançamento',
          kind: 'error',
        });
      }
    }
    const receipt: PortfolioImportReceipt = {
      receiptId: randomUUID(),
      portfolioId: command.portfolioId,
      provider: preview.provider,
      fileName: command.fileName,
      totalRows: preview.summary.totalRows,
      created: 0,
      skippedDuplicates,
      skippedByUser,
      failed,
      pendingReviewCount: failed.filter((entry) => entry.kind === 'pending-review').length,
      unsupportedCount: failed.filter((entry) => entry.kind === 'unsupported').length,
      errorCount: failed.filter((entry) => entry.kind === 'error').length,
      transactionIds: [],
      confirmedAt: new Date().toISOString(),
    };
    if (command.runId) {
      await this.runService.recordConfirmation({
        runId: command.runId,
        portfolioId: command.portfolioId,
        userId: command.userId,
        status: 'COMPLETED',
        confirmed: 0,
        ignored: skippedDuplicates + skippedByUser + failed.length,
        partial: false,
      });
    }
    return receipt;
  }

  /**
   * Releases a pre-baseline-gated row under the owner-reviewed unsettled-trade
   * exception. Returns the persistable command, or null when the row or the
   * metadata is ineligible (fail closed — the row stays pending/review).
   */
  private tryReleaseUnsettledTrade(
    command: ConfirmPortfolioImportCommand,
    candidate: ClassifiedCandidate,
    decision: ConfirmRowDecision,
  ): CreateTransactionCommand | null {
    const resolution = decision.resolution;
    if (!resolution) return null;
    const meta = validateUnsettledResolutionMetadata(resolution);
    if (!meta.valid) return null;
    // Declared settlement is provenance metadata only: validate civil shape,
    // never use it for ordering (canonical tradeDate rules).
    if (resolution.declaredSettlementDate !== undefined) {
      try {
        LocalDate.from(resolution.declaredSettlementDate);
      } catch {
        return null;
      }
    }
    const check = verifyUnsettledTradeResolution(candidate);
    if (!check.eligible) return null;
    const built = this.buildCommand(command, candidate);
    if (!built) return null;
    const reason = resolution.reason.trim().slice(0, 500);
    const settlement =
      resolution.declaredSettlementDate !== undefined
        ? `; liquidação declarada ${resolution.declaredSettlementDate}`
        : '';
    return {
      ...built,
      notes: `${built.notes ?? ''} | Resolução PRE_BASELINE_NOT_COVERED_BY_SNAPSHOT: ${reason} (snapshot ${check.baselineDate}${settlement})`,
    };
  }

  /**
   * APP-23G-R1 — persists a validated FX row as a two-sided FxEvent.
   * Idempotency: provider+externalId when present, otherwise the economic
   * identity (account, date, both currencies and amounts). Never merges and
   * never rewrites an existing event.
   */
  private async persistFxCandidate(
    command: ConfirmPortfolioImportCommand,
    candidate: ClassifiedCandidate & {
      fx?: {
        fromCurrency: string;
        fromAmount: string;
        toCurrency: string;
        toAmount: string;
        rate: string | null;
        feeAmount: string | null;
        feeCurrency: string | null;
      } | null;
    },
  ): Promise<{ status: 'created'; id: string } | { status: 'duplicate' } | { status: 'conflict' }> {
    const fx = candidate.fx;
    if (!fx || !candidate.accountId) return { status: 'conflict' };

    const sameEconomic = (row: {
      accountId: string;
      eventDate: string;
      fromCurrency: string;
      fromAmount: string;
      toCurrency: string;
      toAmount: string;
    }): boolean =>
      row.accountId === candidate.accountId &&
      row.eventDate === candidate.tradeDate &&
      row.fromCurrency === fx.fromCurrency &&
      row.toCurrency === fx.toCurrency &&
      Money.from(row.fromAmount, fx.fromCurrency).equals(
        Money.from(fx.fromAmount, fx.fromCurrency),
      ) &&
      Money.from(row.toAmount, fx.toCurrency).equals(Money.from(fx.toAmount, fx.toCurrency));

    if (candidate.externalId) {
      const existing = await this.fxEventRepository.findByProviderExternalId(
        command.portfolioId,
        candidate.provider,
        candidate.externalId,
      );
      if (existing) {
        return sameEconomic(existing) ? { status: 'duplicate' } : { status: 'conflict' };
      }
    }

    const events = await this.fxEventRepository.findByPortfolioId(command.portfolioId);
    if (events.some(sameEconomic)) return { status: 'duplicate' };

    const created = await this.fxEventRepository.create({
      portfolioId: command.portfolioId,
      accountId: candidate.accountId,
      eventDate: candidate.tradeDate,
      fromCurrency: fx.fromCurrency,
      fromAmount: fx.fromAmount,
      toCurrency: fx.toCurrency,
      toAmount: fx.toAmount,
      ...(fx.feeAmount ? { feeAmount: fx.feeAmount } : {}),
      ...(fx.feeCurrency ? { feeCurrency: fx.feeCurrency } : {}),
      ...(fx.rate ? { rate: fx.rate } : {}),
      source: 'CSV',
      provider: candidate.provider,
      ...(candidate.externalId ? { externalId: candidate.externalId } : {}),
      ...(candidate.notes ? { sourceReference: candidate.notes.slice(0, 255) } : {}),
    });
    return { status: 'created', id: created.id };
  }
  private buildCommand(
    command: ConfirmPortfolioImportCommand,
    candidate: ClassifiedCandidate,
  ): CreateTransactionCommand | null {
    // APP-23G — cash events have no asset; they still require an account.
    const isCashEvent =
      candidate.operation === 'DEPOSIT' ||
      candidate.operation === 'WITHDRAWAL' ||
      candidate.operation === 'FEE';
    if ((!candidate.assetId && !isCashEvent) || !candidate.accountId) {
      return null;
    }
    const base = {
      portfolioId: command.portfolioId,
      accountId: candidate.accountId,
      currency: candidate.currency,
      tradeDate: candidate.tradeDate,
      settlementDate: candidate.settlementDate,
      // Phase 5M: the ledger source mirrors the originating provider.
      // CSV flows keep 'CSV'; B3 flows record 'B3'.
      source: (candidate.provider.includes('B3') ||
      command.sourceType === 'B3_NEGOTIATION_XLSX' ||
      command.sourceType === 'B3_ANNUAL_REPORT_XLSX' ||
      command.sourceType === 'B3_MOVEMENT_XLSX'
        ? 'B3'
        : 'CSV') as CreateTransactionCommand['source'],
      provider: candidate.provider,
      externalId: candidate.externalId,
      notes: this.buildNotes(command.fileName, candidate),
      ...(candidate.assetId ? { assetId: candidate.assetId } : {}),
    };
    // APP-23G — cash movements and operational fees are value-only events in
    // their native currency. They never touch positions or cost basis.
    if (
      candidate.operation === 'DEPOSIT' ||
      candidate.operation === 'WITHDRAWAL' ||
      candidate.operation === 'FEE'
    ) {
      if (!candidate.amount) return null;
      return {
        ...base,
        ...(candidate.assetId ? { assetId: candidate.assetId } : {}),
        type: candidate.operation,
        amount: candidate.amount,
        userId: command.userId,
      };
    }
    // Phase 5O-A: income events persist through the canonical income path
    // (value-only: amount, never quantity/price/fees). No withholding is
    // ever inferred: the ledger carries the known credited value as-is.
    if (
      candidate.operation === 'DIVIDEND' ||
      candidate.operation === 'JCP' ||
      candidate.operation === 'FII_INCOME'
    ) {
      if (!candidate.amount) {
        return null;
      }
      return {
        ...base,
        type: candidate.operation,
        amount: candidate.amount,
        // APP-23F — foreign withholding is the gross-vs-net difference and is
        // persisted in the generic `taxes` field (never IRRF).
        ...(candidate.taxes ? { taxes: candidate.taxes } : {}),
        userId: command.userId,
      };
    }
    // Phase 5M: mirrored custody-transfer legs persist with their shared
    // transferGroupId (never as economic acquisitions).
    if (candidate.operation === 'TRANSFER_IN' || candidate.operation === 'TRANSFER_OUT') {
      return {
        ...base,
        type: candidate.operation,
        quantity: candidate.quantity,
        ...(candidate.transferGroupId ? { transferGroupId: candidate.transferGroupId } : {}),
        userId: command.userId,
      };
    }
    // Phase R1: bonus corporate actions persist quantity-only. No unitPrice,
    // no fees, no assignedCost: the credited shares have unknown acquisition
    // cost and the engine keeps costBasisStatus INCOMPLETE (never zero).
    if (candidate.operation === 'BONUS') {
      return {
        ...base,
        type: candidate.operation,
        quantity: candidate.quantity,
        userId: command.userId,
      };
    }
    // Subscription exercises persist quantity + factual exercise price.
    // The router guarantees unitPrice > 0 from source evidence (never
    // inferred, never zero); the engine folds the acquisition cost into the
    // position and keeps INCOMPLETE positions INCOMPLETE (never a gain,
    // never a disposal — tax projection treats it as INFORMATIONAL).
    if (candidate.operation === 'SUBSCRIPTION') {
      return {
        ...base,
        type: candidate.operation,
        quantity: candidate.quantity,
        unitPrice: candidate.unitPrice,
        fees: candidate.fees !== '0' ? candidate.fees : undefined,
        userId: command.userId,
      };
    }
    // Receipt conversions persist the dual-asset reference with the exact
    // ratio (never a price, never proceeds). Only EXACT-dated READY rows
    // reach this path — confirm only builds effective READY candidates.
    if (candidate.operation === 'RECEIPT_CONVERSION') {
      if (
        !candidate.targetAssetId ||
        !candidate.targetQuantity ||
        !candidate.conversionRatio ||
        !candidate.conversionType
      ) {
        return null;
      }
      return {
        ...base,
        type: candidate.operation,
        quantity: candidate.quantity,
        targetAssetId: candidate.targetAssetId,
        targetQuantity: candidate.targetQuantity,
        conversionRatio: candidate.conversionRatio,
        conversionType: candidate.conversionType,
        userId: command.userId,
      };
    }
    return {
      ...base,
      type: candidate.operation,
      quantity: candidate.quantity,
      unitPrice: candidate.unitPrice,
      fees: candidate.fees !== '0' ? candidate.fees : undefined,
      ...(candidate.transferGroupId ? { transferGroupId: candidate.transferGroupId } : {}),
      userId: command.userId,
    };
  }

  private buildNotes(fileName: string, candidate: ClassifiedCandidate): string {
    const userNotes = candidate.notes ? ` — ${candidate.notes}` : '';
    return `Importado de ${fileName} (linha ${candidate.rowNumber})${userNotes}`;
  }
}
