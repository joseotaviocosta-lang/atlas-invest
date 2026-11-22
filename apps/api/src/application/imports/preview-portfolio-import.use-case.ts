import { Inject, Injectable } from '@nestjs/common';
import { EntityNotFoundError, CrossPortfolioIntegrityError } from '@atlas/database';
import { LocalDate, serializeTransaction, Asset, Money, type Transaction } from '@atlas/domain';
import { replayPortfolio } from '@atlas/portfolio-engine';
import type {
  IAccountRepository,
  IAssetRepository,
  IInstitutionRepository,
  IPortfolioRepository,
  ITransactionRepository,
} from '@atlas/database';
import {
  ACCOUNT_REPOSITORY,
  ASSET_REPOSITORY,
  INSTITUTION_REPOSITORY,
  PORTFOLIO_REPOSITORY,
  TRANSACTION_REPOSITORY,
} from '../../database/tokens';
import { FISCAL_CLOCK } from '../fiscal/tokens';
import type { FiscalClock } from '../fiscal/fiscal-clock';
import {
  MAX_IMPORT_BYTES,
  MAX_IMPORT_ROWS,
  SUPPORTED_IMPORT_SOURCES,
  canonicalCashFingerprint,
  canonicalConversionFingerprint,
  canonicalFingerprint,
  classifyOne,
  mapHeaders,
  normalizeRow,
  normalizeProvider,
  parseCsv,
  detectB3XlsxLayout,
  parseB3NegotiationXlsx,
  parseB3AnnualReportXlsx,
  parseB3MovementXlsx,
  applyMovementLedgerGates,
  applyPreBaselineSnapshotGate,
  B3XlsxParseError,
  resolveAccount,
  resolveAsset,
  inferB3Asset,
  normalizeB3InstitutionName,
  matchAccountForB3Institution,
  resolveDocumentCustody,
  parseUniversalTemplateMatrix,
  detectUniversalTemplate,
  readUniversalTemplateXlsx,
  SUPPORTED_TEMPLATE_VERSIONS,
  detectAvenueLayout,
  parseAvenueStatement,
  parseAvenueTradeConfirmation,
  reconcileAvenueStatement,
  type AvenueStatementMetadata,
  type AvenueStatementReconciliationResult,
  summarize,
  CsvParseError,
  type AccountRef,
  type AssetMatch,
  type AssetRef,
  type CanonicalInstitutionCode,
  type CanonicalInvestmentImportRow,
  type ClassifiedCandidate,
  type ExistingLedgerRow,
  type ImportPreviewWarning,
  type ImportSummary,
  type MovementNotice,
  type NormalizedCandidate,
  type RawImportRow,
  type UniqueAssetSummary,
  type UniqueInstitutionSummary,
} from '@atlas/import-engine';
import { ImportValidationError } from './import-validation.error';
import { IntegrationRunService } from './integration-run.service';

export interface PreviewPortfolioImportCommand {
  portfolioId: string;
  userId: string;
  sourceType: string;
  provider?: string;
  fileName: string;
  content: string;
  defaultAccountId?: string;
}

export interface ImportRowOverride {
  assetId?: string;
  accountId?: string;
}

/** APP-23B — custody identity found in the document, grouped for the header. */
export interface ImportCustodySummary {
  /** Canonical custody code, null when the document did not identify one. */
  institutionCode: CanonicalInstitutionCode | null;
  /** Label preserved verbatim from the document. */
  label: string | null;
  rowCount: number;
  matchedInstitutionId: string | null;
  matchedAccountId: string | null;
  /**
   * RESOLVED — canonical custodian identified;
   * UNRESOLVED — a label exists but maps to no canonical institution;
   * NOT_INFORMED — the document carried no custody identity (e.g. B3 export
   * without the institution column, whose fallback label is "B3").
   */
  status: 'RESOLVED' | 'UNRESOLVED' | 'NOT_INFORMED';
}

/** A preview row plus the custody identity resolved from its document label. */
export type PreviewCandidate = ClassifiedCandidate & {
  readonly custodyInstitutionCode?: CanonicalInstitutionCode | null;
  readonly custodyLabel?: string | null;
  readonly custodyStatus?: ImportCustodySummary['status'];
  /** APP-23F — income with foreign withholding (display + persistence). */
  readonly withholding?: string | null;
  readonly netAmount?: string | null;
  /** APP-23C-R2A — exchange resolved for the asset */
  readonly exchange?: string;
  /** APP-23G-R1 — two-sided FX payload (only for event_type FX). */
  readonly fx?: {
    readonly fromCurrency: string;
    readonly fromAmount: string;
    readonly toCurrency: string;
    readonly toAmount: string;
    readonly rate: string | null;
    readonly feeAmount: string | null;
    readonly feeCurrency: string | null;
  } | null;
};

export interface PortfolioImportPreview {
  sourceType: string;
  provider: string;
  fileName: string;
  /**
   * APP-23B — canonical document source (issuer), independent of custody.
   * B3 exports are `B3_INVESTOR_EXPORT`; the custody still comes from the file.
   */
  sourceId: string;
  /** APP-23B — issuing institution: market infrastructure for B3 exports. */
  sourceIssuerInstitutionCode: CanonicalInstitutionCode | null;
  /** APP-23B — custody identity per group, never fabricated. */
  custodySummary: ImportCustodySummary[];
  /** APP-23B — custody-level warnings (e.g. UNKNOWN_INSTITUTION). */
  custodyWarnings: ImportPreviewWarning[];
  /** Operational run tracking this preview. Null on internal re-previews. */
  runId: string | null;
  candidates: PreviewCandidate[];
  /**
   * Phase R1 — non-ledger movement notices (cash-only, informational,
   * review-required). Display-only: confirm ignores notices structurally,
   * so they can never reach the ledger (PART P: no mass import).
   */
  notices: MovementNotice[];
  /**
   * Hotfix B1 — the layout the server actually detected by inspecting the
   * file bytes (source of truth for parsing AND safety gates). The declared
   * client sourceType is only a hint and must never disable gates.
   * Null for CSV flows (no layout inspection).
   */
  detectedLayout: string | null;
  /** Human-readable detected format name for honest UI labeling. */
  detectedName: string | null;
  summary: ImportSummary;
  assetSummary?: UniqueAssetSummary[];
  institutionSummary?: UniqueInstitutionSummary[];
  /** APP-23C-R1C — Avenue investment statement snapshots (portfolio summary & cash). */
  avenueStatement?: AvenueStatementMetadata;
  /** APP-23C-R3B — Avenue statement read-only position and cash reconciliation diagnostics. */
  avenueReconciliation?: AvenueStatementReconciliationResult;
}

interface PipelineContext {
  provider: string;
  normalized: NormalizedCandidate[];
  /**
   * APP-23D — rows parsed from the Atlas universal template that must appear in
   * the preview but are explicitly not confirmable (foreign, cash, withholding,
   * unsupported events). They never reach the ledger.
   */
  nonConfirmableRows?: CanonicalInvestmentImportRow[];
  /** APP-23F — all rows of the universal template (display fields). */
  universalRows?: CanonicalInvestmentImportRow[];
  /** APP-23G-R1 — valid FX rows (persisted as FxEvent, not transactions). */
  fxRows?: CanonicalInvestmentImportRow[];
  /** APP-23C-R1C — Avenue statement snapshots (positions & cash). */
  avenueStatement?: AvenueStatementMetadata;
  /** APP-23C-R3B — Avenue statement read-only position & cash reconciliation. */
  avenueReconciliation?: AvenueStatementReconciliationResult;
  notices: MovementNotice[];
  detectedLayout: string | null;
  detectedName: string | null;
  assets: AssetRef[];
  accounts: AccountRef[];
  institutions: Array<{ id: string; name: string }>;
  defaultAccountId: string | null;
  existing: ExistingLedgerRow[];
}

const TEXT_ENCODER = new TextEncoder();

/** APP-23D — friendly text for preview-only warnings. */
function previewWarningMessage(warning: ImportPreviewWarning): string {
  switch (warning) {
    case 'FOREIGN_TAX_UNSUPPORTED':
      return 'Tributação internacional não suportada: esta linha aparece na prévia, mas não pode ser confirmada.';
    case 'UNKNOWN_INSTITUTION':
      return 'Instituição não identificada no modelo.';
    case 'UNKNOWN_EXCHANGE':
      return 'Exchange ausente para ativo estrangeiro.';
    case 'UNKNOWN_ACCOUNT':
      return 'Conta não identificada.';
    case 'MISSING_CURRENCY':
      return 'Moeda ausente.';
    case 'UNKNOWN_SECURITY':
      return 'Ativo não identificado com segurança.';
    default:
      return warning;
  }
}

/**
 * Direct ticker-to-asset resolution for receipt-conversion targets.
 * Successor fallback is deliberately NOT consulted: the target is a distinct
 * instrument receiving carried cost, never a renamed symbol (PART AD).
 */
function resolveConversionTarget(ticker: string, assets: AssetRef[]): AssetMatch {
  const normalized = ticker.trim().toUpperCase();
  const matches = assets.filter((asset) => asset.ticker.trim().toUpperCase() === normalized);
  if (matches.length === 0) {
    return { resolution: 'NOT_FOUND', asset: null, candidates: [], viaSuccessor: false };
  }
  const active = matches.filter((asset) => asset.status === 'ACTIVE');
  const pool = active.length > 0 ? active : matches;
  if (pool.length === 1) {
    return { resolution: 'RESOLVED', asset: pool[0]!, candidates: [], viaSuccessor: false };
  }
  return { resolution: 'AMBIGUOUS', asset: null, candidates: [...pool], viaSuccessor: false };
}

@Injectable()
export class PreviewPortfolioImportUseCase {
  constructor(
    @Inject(PORTFOLIO_REPOSITORY)
    private readonly portfolioRepository: IPortfolioRepository,
    @Inject(ACCOUNT_REPOSITORY)
    private readonly accountRepository: IAccountRepository,
    @Inject(ASSET_REPOSITORY)
    private readonly assetRepository: IAssetRepository,
    @Inject(TRANSACTION_REPOSITORY)
    private readonly transactionRepository: ITransactionRepository,
    @Inject(INSTITUTION_REPOSITORY)
    private readonly institutionRepository: IInstitutionRepository,
    @Inject(FISCAL_CLOCK)
    private readonly clock: FiscalClock,
    @Inject(IntegrationRunService)
    private readonly runService: IntegrationRunService,
  ) {}

  async execute(command: PreviewPortfolioImportCommand): Promise<PortfolioImportPreview> {
    const context = await this.runPipeline(command);
    const preview = this.toPreview(command, context, new Map());
    // Phase 5P-PRE: every user-facing preview opens an operational run.
    // Run metadata only — the canonical Transaction ledger is untouched here.
    const probable = preview.candidates.filter(
      (candidate) => candidate.duplicate === 'PROBABLE_DUPLICATE',
    ).length;
    const conflicts = preview.candidates.filter(
      (candidate) => candidate.duplicate === 'CONFLICT',
    ).length;
    const isB3 =
      command.sourceType === 'B3_NEGOTIATION_XLSX' ||
      command.sourceType === 'B3_ANNUAL_REPORT_XLSX' ||
      command.sourceType === 'B3_MOVEMENT_XLSX' ||
      context.provider.includes('B3');
    const run = await this.runService.startRun({
      portfolioId: command.portfolioId,
      userId: command.userId,
      source: isB3 ? 'B3' : 'CSV',
      provider: context.provider,
      fileName: command.fileName,
      trigger: 'MANUAL',
    });
    await this.runService.recordPreview({
      runId: run.id,
      portfolioId: command.portfolioId,
      userId: command.userId,
      recordsFetched: context.normalized.length,
      recordsNormalized: preview.summary.totalRows,
      newCandidates: preview.summary.ready,
      exactDuplicates: preview.summary.duplicates,
      probableDuplicates: probable,
      conflicts,
      unsupported: preview.summary.unsupported,
      invalid: preview.summary.invalid,
    });
    return { ...preview, runId: run.id };
  }

  async executeWithOverrides(
    command: PreviewPortfolioImportCommand,
    overrides: Map<number, ImportRowOverride>,
  ): Promise<PortfolioImportPreview> {
    const context = await this.runPipeline(command);
    const preview = this.toPreview(command, context, overrides);
    // Internal re-preview (confirm path): no new run, no ledger writes.
    return { ...preview, runId: null };
  }

  private async runPipeline(command: PreviewPortfolioImportCommand): Promise<PipelineContext> {
    if (
      !SUPPORTED_IMPORT_SOURCES.includes(
        command.sourceType as (typeof SUPPORTED_IMPORT_SOURCES)[number],
      )
    ) {
      throw new ImportValidationError(
        `Fonte "${command.sourceType}" ainda não suportada. Envie um arquivo CSV no modelo Atlas ou XLSX da B3.`,
      );
    }

    const portfolio = await this.portfolioRepository.findById(command.portfolioId);
    if (!portfolio || (command.userId && portfolio.userId !== command.userId)) {
      throw new EntityNotFoundError('Portfolio', command.portfolioId);
    }

    let normalized: NormalizedCandidate[];
    let movementNotices: MovementNotice[] = [];
    let nonConfirmableRows: CanonicalInvestmentImportRow[] = [];
    let universalRows: CanonicalInvestmentImportRow[] = [];
    let fxRows: CanonicalInvestmentImportRow[] = [];
    let avenueStatementMeta: AvenueStatementMetadata | undefined;
    let defaultProviderName = 'CSV';
    // Hotfix B1 — detected layout is the source of truth for parsing AND
    // safety gates. Declared sourceType is only a client hint.
    let detectedLayout: string | null = null;
    let detectedName: string | null = null;

    if (
      command.sourceType === 'B3_NEGOTIATION_XLSX' ||
      command.sourceType === 'B3_ANNUAL_REPORT_XLSX' ||
      command.sourceType === 'B3_MOVEMENT_XLSX'
    ) {
      const buffer = Buffer.from(command.content, 'base64');
      if (buffer.length > MAX_IMPORT_BYTES) {
        throw new ImportValidationError(
          `Arquivo excede o limite de ${MAX_IMPORT_BYTES / 1024 / 1024} MB por importação.`,
        );
      }

      const detection = await detectB3XlsxLayout(buffer);
      if (!detection.isB3 || !detection.isSupported) {
        throw new ImportValidationError(
          detection.reason ?? 'Arquivo Excel não reconhecido como formato oficial da B3.',
        );
      }
      detectedLayout = detection.layout;
      detectedName = detection.detectedName;

      try {
        if (detection.layout === 'B3_NEGOTIATION') {
          normalized = await parseB3NegotiationXlsx(buffer, {
            today: this.clock.today(),
            maxRows: MAX_IMPORT_ROWS,
          });
        } else if (detection.layout === 'B3_ANNUAL_REPORT') {
          normalized = await parseB3AnnualReportXlsx(buffer, {
            fileName: command.fileName,
            maxRows: MAX_IMPORT_ROWS,
          });
        } else if (detection.layout === 'B3_MOVEMENT') {
          const mapped = await parseB3MovementXlsx(buffer, {
            fileName: command.fileName,
            today: this.clock.today(),
            maxRows: MAX_IMPORT_ROWS,
          });
          normalized = [...mapped.candidates];
          movementNotices = [...mapped.notices];
        } else {
          throw new ImportValidationError(
            `Layout B3 "${detection.detectedName}" ainda não é suportado para importação.`,
          );
        }
      } catch (error: unknown) {
        if (error instanceof B3XlsxParseError) {
          throw new ImportValidationError(error.message);
        }
        throw error;
      }
      defaultProviderName = 'B3';
    } else if (command.sourceType === 'ATLAS_UNIVERSAL_TEMPLATE') {
      // APP-23D — Atlas universal template: XLSX (Operacoes sheet) or CSV.
      const isXlsx =
        /\.xlsx$/i.test(command.fileName) || command.content.trimStart().startsWith('UEsDB');

      let matrix: string[][];
      if (isXlsx) {
        const buffer = Buffer.from(command.content, 'base64');
        if (buffer.length > MAX_IMPORT_BYTES) {
          throw new ImportValidationError(
            `Arquivo excede o limite de ${MAX_IMPORT_BYTES / 1024 / 1024} MB por importação.`,
          );
        }
        const read = await readUniversalTemplateXlsx(buffer);
        if (!read.sheetFound) {
          throw new ImportValidationError(
            'Aba Operacoes não encontrada. Baixe novamente o Modelo de Importação do Atlas.',
          );
        }
        matrix = read.matrix;
      } else {
        if (TEXT_ENCODER.encode(command.content).length > MAX_IMPORT_BYTES) {
          throw new ImportValidationError(
            `Arquivo excede o limite de ${MAX_IMPORT_BYTES / 1024 / 1024} MB por importação.`,
          );
        }
        try {
          const parsedCsv = parseCsv(command.content, MAX_IMPORT_ROWS);
          matrix = [parsedCsv.headers, ...parsedCsv.rows];
        } catch (error: unknown) {
          if (error instanceof CsvParseError) {
            throw new ImportValidationError(error.message);
          }
          throw error;
        }
      }

      const detection = detectUniversalTemplate({ headerRow: matrix[0] ?? [] });
      if (!detection.isAtlasTemplate) {
        throw new ImportValidationError(
          'Arquivo não corresponde ao Modelo de Importação do Atlas. Baixe o modelo atualizado em Importar.',
        );
      }

      const parsedTemplate = parseUniversalTemplateMatrix(matrix, { maxRows: MAX_IMPORT_ROWS });
      if (parsedTemplate.headerIssues.length > 0) {
        throw new ImportValidationError(
          parsedTemplate.headerIssues.map((issue) => issue.message).join(' '),
        );
      }
      if (!(SUPPORTED_TEMPLATE_VERSIONS as readonly string[]).includes(parsedTemplate.version ?? '')) {
        throw new ImportValidationError(
          `Versão do modelo não suportada (${parsedTemplate.version ?? 'ausente'}). Suportadas: ${SUPPORTED_TEMPLATE_VERSIONS.join(', ')}.`,
        );
      }
      if (parsedTemplate.empty) {
        throw new ImportValidationError('O modelo não contém linhas para importar.');
      }

      universalRows = [...parsedTemplate.rows];
      fxRows = parsedTemplate.rows.filter(
        (row) => row.eventType === 'FX' && row.confirmCapable,
      );
      nonConfirmableRows = parsedTemplate.rows.filter((row) => !row.confirmCapable);
      normalized = parsedTemplate.rows
        .filter((row) => row.confirmCapable && row.eventType !== 'FX')
        .map((row) => ({
          rowNumber: row.rowNumber,
          tradeDate: row.date,
          ...(row.settlementDate ? { settlementDate: row.settlementDate } : {}),
          ticker: row.asset ?? '',
          operation: row.eventType as 'BUY' | 'SELL' | 'DIVIDEND',
          rawOperation: row.eventType,
          quantity: row.quantity ?? '0',
          unitPrice: row.unitPrice ?? '0',
          fees: row.fees ?? '0',
          ...((row.eventType === 'DIVIDEND' ||
            row.eventType === 'DEPOSIT' ||
            row.eventType === 'WITHDRAWAL' ||
            row.eventType === 'FEE') &&
          row.grossAmount
            ? { amount: row.grossAmount }
            : {}),
          ...(row.eventType === 'DIVIDEND' && row.withholding
            ? { taxes: row.withholding }
            : {}),
          currency: row.currency,
          ...(row.institutionRaw ? { brokerLabel: row.institutionRaw } : {}),
          ...(row.accountLabel ? { accountLabel: row.accountLabel } : {}),
          ...(row.institutionRaw
            ? { normalizedInstitution: normalizeB3InstitutionName(row.institutionRaw) }
            : {}),
          ...(row.externalId ? { externalId: row.externalId } : {}),
          ...(row.notes || row.description || row.sourceReference
            ? { notes: [row.notes, row.description, row.sourceReference].filter(Boolean).join(' | ') }
            : {}),
          status: 'READY',
          issues: [],
        }));
      defaultProviderName = 'Atlas';
    } else if (command.sourceType === 'AVENUE_PDF') {
      const buffer = Buffer.from(command.content, 'base64');
      if (buffer.length > MAX_IMPORT_BYTES) {
        throw new ImportValidationError(
          `Arquivo excede o limite de ${MAX_IMPORT_BYTES / 1024 / 1024} MB por importação.`,
        );
      }

      const detection = detectAvenueLayout(buffer, command.fileName);
      if (!detection.isAvenue || !detection.isSupported) {
        throw new ImportValidationError(
          detection.reason ??
            'Este documento não corresponde a um formato Avenue atualmente suportado (Extrato Mensal ou Confirmação de Operação).',
        );
      }

      detectedLayout = detection.layout;
      detectedName = detection.detectedName;
      defaultProviderName = 'Avenue';

      if (detection.layout === 'AVENUE_INVESTMENT_STATEMENT') {
        const statement = parseAvenueStatement(buffer);
        normalized = [...statement.candidates];
        avenueStatementMeta = {
          accountNumber: statement.accountNumber,
          statementPeriod: statement.statementPeriod,
          summaryTotals: statement.summaryTotals,
          positions: statement.positions,
          cashSnapshots: statement.cashSnapshots,
        };
      } else if (detection.layout === 'AVENUE_TRADE_CONFIRMATION') {
        const confirmation = parseAvenueTradeConfirmation(buffer);
        normalized = [...confirmation.candidates];
      } else {
        throw new ImportValidationError(
          `Layout Avenue "${detection.detectedName}" não é suportado para importação.`,
        );
      }
    } else {
      if (TEXT_ENCODER.encode(command.content).length > MAX_IMPORT_BYTES) {
        throw new ImportValidationError(
          `Arquivo excede o limite de ${MAX_IMPORT_BYTES / 1024 / 1024} MB por importação.`,
        );
      }

      let headers: string[];
      let rawRows: string[][];
      try {
        const parsed = parseCsv(command.content, MAX_IMPORT_ROWS);
        headers = parsed.headers;
        rawRows = parsed.rows;
      } catch (error: unknown) {
        if (error instanceof CsvParseError) {
          throw new ImportValidationError(error.message);
        }
        throw error;
      }

      const { mapping, missing } = mapHeaders(headers);
      if (missing.length > 0) {
        throw new ImportValidationError(
          `Colunas obrigatórias ausentes: ${missing.join(', ')}. Use o modelo Atlas (data, ativo, operação, quantidade).`,
        );
      }

      const today = this.clock.today();
      const rows: RawImportRow[] = rawRows.map((cells, index) => ({
        rowNumber: index + 2,
        cells: Object.fromEntries(cells.map((value, cellIndex) => [String(cellIndex), value])),
      }));
      normalized = rows.map((row) => normalizeRow(row, mapping, { today }));
    }

    const provider = normalizeProvider(
      !command.provider || command.provider.trim() === '' ? defaultProviderName : command.provider,
    );

    const [assets, accounts, institutions] = await Promise.all([
      this.assetRepository.list(),
      this.accountRepository.findByPortfolioId(command.portfolioId),
      this.institutionRepository.list(),
    ]);

    // Phase 5K Auto-Resolution: auto-provision known / unambiguous B3 assets into AssetRepository
    // Metadata-only persistence: ledger delta remains strictly 0 (no financial transactions).
    const uniqueTickers = Array.from(
      new Set(normalized.map((c) => c.ticker.trim().toUpperCase())),
    ).filter(Boolean);

    const existingByTicker = new Map(
      assets.map((a) => [a.ticker.trim().toUpperCase(), a]),
    );

    for (const ticker of uniqueTickers) {
      if (!existingByTicker.has(ticker)) {
        const ref = inferB3Asset(ticker);
        if (ref) {
          try {
            const newAsset = Asset.create({
              ticker: ref.ticker,
              name: ref.name,
              type: ref.type,
              currency: ref.currency,
              exchange: ref.exchange,
            });
            const created = await this.assetRepository.create(newAsset);
            assets.push(created);
            existingByTicker.set(ticker, created);
          } catch {
            // Concurrency or already existing fallback
          }
        }
      }
    }

    if (command.sourceType === 'ATLAS_UNIVERSAL_TEMPLATE') {
      // APP-23E — explicit identity only: create a foreign asset when the
      // template provides ticker + exchange + currency + asset_type. No type
      // means no creation; the row stays in review.
      for (const row of universalRows) {
        if (!row.confirmCapable || !row.asset || !row.exchange || !row.currency) continue;
        if (!row.assetType || !['STOCK', 'ETF'].includes(row.assetType)) continue;
        const ticker = row.asset.trim().toUpperCase();
        const exchange = row.exchange.trim().toUpperCase();
        const currency = row.currency.trim().toUpperCase();
        const exists = assets.some(
          (asset) =>
            asset.ticker.trim().toUpperCase() === ticker &&
            asset.exchange.trim().toUpperCase() === exchange &&
            (asset.currency ?? '').trim().toUpperCase() === currency,
        );
        if (exists) continue;
        try {
          const created = await this.assetRepository.create(
            Asset.create({
              ticker,
              name: row.description ?? ticker,
              type: row.assetType as 'STOCK' | 'ETF',
              currency,
              exchange,
            }),
          );
          assets.push(created);
        } catch {
          // Concurrency: the asset may have been created by another request.
        }
      }
    }

    if (command.defaultAccountId) {
      const fallback = accounts.find((account) => account.id === command.defaultAccountId);
      if (!fallback) {
        const existingAccount = await this.accountRepository.findById(command.defaultAccountId);
        if (existingAccount) {
          throw new CrossPortfolioIntegrityError(
            `Account '${command.defaultAccountId}' belongs to portfolio '${existingAccount.portfolioId}', not '${command.portfolioId}'`,
          );
        }
        throw new EntityNotFoundError('Account', command.defaultAccountId);
      }
    }

    const dated = normalized.filter(
      (candidate) => candidate.status !== 'INVALID' && candidate.tradeDate !== '',
    );
    const tradeDates = dated.map((candidate) => candidate.tradeDate).sort();
    // Phase R1 — movement ledger gates (settlement shadows, pre-baseline
    // snapshot cover) need the FULL ledger history, including 2024 opening
    // legs that fall outside the file's own date window. Keyed on DETECTED
    // layout (hotfix B1): a misdeclared client sourceType must never shrink
    // the history window nor skip gates. Negotiation previews need the same
    // full history for the shared pre-baseline gate (a narrow dated file
    // must not blind the snapshot-coverage check). Other sources keep the
    // bounded query.
    const isAvenueStatement = detectedLayout === 'AVENUE_INVESTMENT_STATEMENT';
    let fullTransactions: Transaction[] | null = null;
    if (isAvenueStatement || detectedLayout === 'B3_MOVEMENT' || detectedLayout === 'B3_NEGOTIATION') {
      fullTransactions = await this.transactionRepository.findByPortfolioId(command.portfolioId);
    }

    const existing = fullTransactions
      ? fullTransactions.map((tx) => this.toExistingRow(tx))
      : await this.loadExistingLedger(
          command.portfolioId,
          tradeDates[0],
          tradeDates[tradeDates.length - 1],
        );

    let avenueReconciliation: AvenueStatementReconciliationResult | undefined;
    if (isAvenueStatement && avenueStatementMeta && fullTransactions) {
      const asOfDate =
        typeof avenueStatementMeta.statementPeriod === 'object' &&
        avenueStatementMeta.statementPeriod !== null
          ? avenueStatementMeta.statementPeriod.endDate
          : '2026-10-31';

      const avenueAccount =
        (command.defaultAccountId ? accounts.find((a) => a.id === command.defaultAccountId) : null) ??
        accounts.find((a) => {
          const inst = institutions.find((i) => i.id === a.institutionId);
          return (
            a.currency === 'USD' &&
            (inst?.name.toLowerCase().includes('avenue') || a.name.toLowerCase().includes('avenue'))
          );
        }) ??
        accounts.find((a) => a.currency === 'USD') ??
        accounts.find((a) => {
          const inst = institutions.find((i) => i.id === a.institutionId);
          return inst?.name.toLowerCase().includes('avenue') || a.name.toLowerCase().includes('avenue');
        }) ??
        null;

      const ledgerPositionsByAssetId = new Map<string, { quantity: string; averageCost?: string }>();
      try {
        const replayResult = replayPortfolio({
          portfolioId: command.portfolioId,
          transactions: fullTransactions,
          asOfDate: LocalDate.from(asOfDate),
        });
        if (avenueAccount) {
          const accountState = replayResult.state.accounts.get(avenueAccount.id);
          if (accountState) {
            for (const [assetId, assetState] of accountState.assets.entries()) {
              ledgerPositionsByAssetId.set(assetId, {
                quantity: assetState.quantity.toString(),
                averageCost: assetState.averageCost?.amount.toString(),
              });
            }
          }
        }
      } catch {
        // Safe fallback: empty ledger positions if replay encounters error
      }

      avenueReconciliation = reconcileAvenueStatement({
        statementMetadata: avenueStatementMeta,
        accountRef: avenueAccount
          ? {
              id: avenueAccount.id,
              name: avenueAccount.name,
              currency: avenueAccount.currency,
            }
          : null,
        catalogAssets: assets.map((a) => ({
          id: a.id,
          ticker: a.ticker,
          name: a.name,
          exchange: a.exchange,
          currency: a.currency,
        })),
        ledgerPositionsByAssetId,
        asOfDate,
      });
    }

    return {
      provider,
      normalized,
      ...(nonConfirmableRows.length > 0 ? { nonConfirmableRows } : {}),
      ...(universalRows.length > 0 ? { universalRows: [...universalRows] } : {}),
      ...(fxRows.length > 0 ? { fxRows: [...fxRows] } : {}),
      ...(avenueStatementMeta ? { avenueStatement: avenueStatementMeta } : {}),
      ...(avenueReconciliation ? { avenueReconciliation } : {}),
      notices: movementNotices,
      detectedLayout,
      detectedName,
      assets: assets.map((asset) => ({
        id: asset.id,
        ticker: asset.ticker,
        exchange: asset.exchange,
        status: asset.status,
      })),
      accounts: accounts.map((account) => {
        const inst = institutions.find((i) => i.id === account.institutionId);
        return {
          id: account.id,
          name: account.name,
          institutionId: account.institutionId,
          institutionName: inst?.name,
        };
      }),
      institutions: institutions.map((i) => ({ id: i.id, name: i.name })),
      defaultAccountId: command.defaultAccountId ?? null,
      existing,
    };
  }

  private toPreview(
    command: PreviewPortfolioImportCommand,
    context: PipelineContext,
    overrides: Map<number, ImportRowOverride>,
  ): PortfolioImportPreview {
    const assetsById = new Map(context.assets.map((asset) => [asset.id, asset]));
    const accountsById = new Map(context.accounts.map((account) => [account.id, account]));

    const universalByRowNumber = new Map(
      (context.universalRows ?? []).map((row) => [row.rowNumber, row]),
    );
    const candidates = context.normalized.map((candidate) => {
      const override = overrides.get(candidate.rowNumber);
      const overridable = candidate.status !== 'INVALID' && candidate.status !== 'UNSUPPORTED';
      const explicitAsset =
        override?.assetId && overridable ? (assetsById.get(override.assetId) ?? null) : null;
      const explicitAccount =
        override?.accountId && overridable ? (accountsById.get(override.accountId) ?? null) : null;

      if (override?.assetId && explicitAsset === null && overridable) {
        throw new EntityNotFoundError('Asset', override.assetId);
      }
      if (override?.accountId && explicitAccount === null && overridable) {
        throw new EntityNotFoundError('Account', override.accountId);
      }

      const assetMatch =
        explicitAsset !== null
          ? { resolution: 'RESOLVED' as const, asset: explicitAsset, candidates: [] as AssetRef[], viaSuccessor: false }
          : resolveAsset(candidate.ticker, context.assets);

      // Receipt-conversion targets resolve by DIRECT ticker match only.
      // Successor fallback is deliberately bypassed: a conversion is a
      // corporate event between two distinct instruments, never a rename
      // (PART AD). An unresolvable target stays NEEDS_REVIEW.
      const targetAssetMatch =
        candidate.operation === 'RECEIPT_CONVERSION' && candidate.targetTicker
          ? resolveConversionTarget(candidate.targetTicker, context.assets)
          : undefined;

      let accountMatch: {
        resolution: 'RESOLVED' | 'AMBIGUOUS' | 'NOT_FOUND' | 'UNSPECIFIED';
        account: AccountRef | null;
        candidates: AccountRef[];
      };

      if (explicitAccount !== null) {
        accountMatch = {
          resolution: 'RESOLVED',
          account: explicitAccount,
          candidates: [],
        };
      } else if (
        candidate.accountLabel &&
        command.sourceType === 'ATLAS_UNIVERSAL_TEMPLATE'
      ) {
        // APP-23D: an explicit account label is matched by name first (exact,
        // case-insensitive). Ambiguity is never resolved by picking the first.
        const label = candidate.accountLabel.trim().toLowerCase();
        const byLabel = context.accounts.filter(
          (account) => account.name.trim().toLowerCase() === label,
        );
        accountMatch =
          byLabel.length === 1
            ? { resolution: 'RESOLVED', account: byLabel[0]!, candidates: [] }
            : byLabel.length > 1
              ? { resolution: 'AMBIGUOUS', account: null, candidates: byLabel }
              : {
                  resolution: 'NOT_FOUND',
                  account: null,
                  candidates: [],
                };
      } else if (
        command.sourceType === 'B3_NEGOTIATION_XLSX' ||
        command.sourceType === 'B3_ANNUAL_REPORT_XLSX' ||
        command.sourceType === 'B3_MOVEMENT_XLSX' ||
        candidate.accountLabel ||
        candidate.brokerLabel
      ) {
        // Deterministic B3 Institution to Account resolution
        const instLabel =
          candidate.normalizedInstitution?.trim() ||
          candidate.brokerLabel?.trim() ||
          candidate.accountLabel?.trim();
        const matched = matchAccountForB3Institution(
          instLabel,
          context.accounts,
          context.institutions,
        );
        accountMatch = {
          resolution: matched.resolution,
          account: matched.account,
          candidates: matched.candidates,
        };
      } else {
        accountMatch = resolveAccount(candidate.accountLabel, context.accounts);
      }

      const classified = classifyOne({
        portfolioId: command.portfolioId,
        provider: context.provider,
        candidate,
        assetMatch,
        targetAssetMatch,
        accountMatch,
        defaultAccountId: context.defaultAccountId,
        existing: context.existing,
      });

      const instLabel = candidate.brokerLabel?.trim() || candidate.accountLabel?.trim();
      const normalizedInstitution =
        candidate.normalizedInstitution ??
        (instLabel ? normalizeB3InstitutionName(instLabel) : undefined);

      const universalRow = universalByRowNumber.get(candidate.rowNumber);

      // APP-23F / APP-23C-R1E — income display fields (gross is `amount`, withholding is
      // persisted in `taxes`, net is the exact document value).
      const withholding =
        universalRow?.withholding ??
        candidate.withholding ??
        (candidate.operation === 'DIVIDEND' && candidate.taxes ? candidate.taxes : undefined);
      const netAmount =
        universalRow?.netAmount ??
        candidate.netAmount ??
        (candidate.operation === 'DIVIDEND' && candidate.amount && candidate.taxes
          ? Money.from(candidate.amount, candidate.currency || 'USD')
              .subtract(Money.from(candidate.taxes, candidate.currency || 'USD'))
              .amount
          : undefined);

      return {
        ...classified,
        normalizedInstitution,
        exchange: assetMatch.asset?.exchange ?? undefined,
        ...(candidate.operation === 'DIVIDEND'
          ? {
              withholding: withholding ?? null,
              netAmount: netAmount ?? (candidate.amount ?? null),
            }
          : {}),
      };
    });

    // Phase R1 — movement ledger gates run post-classification (they need
    // resolved assetId/accountId plus full existing history). Downgrades only:
    // shadows and loan-state become UNSUPPORTED, pre-baseline trades become
    // NEEDS_REVIEW. Nothing here can promote a row to READY.
    // Hotfix B1: keyed on DETECTED layout, never on declared sourceType.
    // Negotiation flows run the shared pre-baseline snapshot gate so
    // pre-opening trades (KCRE11-shaped) cannot slip in silently; eligible
    // rows are flagged for the owner-reviewed unsettled-trade exception.
    const gated =
      context.detectedLayout === 'B3_MOVEMENT'
        ? applyMovementLedgerGates({ candidates, existing: context.existing })
        : context.detectedLayout === 'B3_NEGOTIATION'
          ? applyPreBaselineSnapshotGate({ candidates, existing: context.existing })
          : candidates;

    // APP-23D — universal-template rows that may preview but never confirm.
    // They are appended AFTER classification/gating (there is no canonical
    // operation to classify) and keep status UNSUPPORTED/INVALID, so the
    // confirm use case reports them as not importable and never writes them.
    const previewOnlyCandidates: PreviewCandidate[] = (context.nonConfirmableRows ?? []).map(
      (row) => {
        const assetMatch = row.asset
          ? resolveAsset(row.asset, context.assets)
          : ({ resolution: 'NOT_FOUND', asset: null, candidates: [], viaSuccessor: false } as const);
        const accountMatches = row.accountLabel
          ? context.accounts.filter(
              (account) => account.name.trim().toLowerCase() === row.accountLabel!.trim().toLowerCase(),
            )
          : [];
        const accountResolution =
          accountMatches.length === 1
            ? 'RESOLVED'
            : accountMatches.length > 1
              ? 'AMBIGUOUS'
              : row.accountLabel
                ? 'NOT_FOUND'
                : 'UNSPECIFIED';

        return {
          rowNumber: row.rowNumber,
          tradeDate: row.date,
          ...(row.settlementDate ? { settlementDate: row.settlementDate } : {}),
          ticker: row.asset ?? '',
          // Display-only: the real label stays in rawOperation and the row is
          // never confirmable, so no event is coerced into BUY/SELL.
          operation: row.eventType as unknown as ClassifiedCandidate['operation'],
          rawOperation: row.eventType,
          quantity: row.quantity ?? '0',
          unitPrice: row.unitPrice ?? '0',
          fees: row.fees ?? '0',
          ...(row.grossAmount ? { amount: row.grossAmount } : {}),
          currency: row.currency,
          ...(row.institutionRaw ? { brokerLabel: row.institutionRaw } : {}),
          ...(row.accountLabel ? { accountLabel: row.accountLabel } : {}),
          ...(row.institutionRaw
            ? { normalizedInstitution: normalizeB3InstitutionName(row.institutionRaw) }
            : {}),
          ...(row.externalId ? { externalId: row.externalId } : {}),
          ...(row.notes || row.description || row.sourceReference
            ? { notes: [row.notes, row.description, row.sourceReference].filter(Boolean).join(' | ') }
            : {}),
          status:
            row.status === 'INVALID'
              ? 'INVALID'
              : row.status === 'NEEDS_REVIEW'
                ? 'NEEDS_REVIEW'
                : 'UNSUPPORTED',
          withholding: row.withholding,
          netAmount: row.netAmount,
          issues: [
            ...row.issues.map((issue) => ({
              code: issue.code,
              ...(issue.field ? { field: issue.field } : {}),
              message: issue.message,
            })),
            ...row.warnings.map((warning) => ({
              code: warning,
              message: previewWarningMessage(warning),
            })),
          ],
          assetId: assetMatch.resolution === 'RESOLVED' ? (assetMatch.asset?.id ?? null) : null,
          assetResolution: assetMatch.resolution,
          targetAssetId: null,
          targetAssetResolution: 'NOT_FOUND' as const,
          accountId: accountMatches.length === 1 ? accountMatches[0]!.id : null,
          accountResolution,
          fingerprint: null,
          duplicate: 'NEW' as const,
          provider: context.provider,
        };
      },
    );

    // APP-23G-R1 — FX rows preview as their own event (two currencies).
    const fxCandidates: PreviewCandidate[] = (context.fxRows ?? []).map((row) => {
      const accountMatches = row.accountLabel
        ? context.accounts.filter(
            (account) =>
              account.name.trim().toLowerCase() === row.accountLabel!.trim().toLowerCase(),
          )
        : [];
      const account = accountMatches.length === 1 ? accountMatches[0] : null;
      return {
        rowNumber: row.rowNumber,
        tradeDate: row.date,
        ticker: '',
        operation: 'FX' as unknown as ClassifiedCandidate['operation'],
        rawOperation: 'FX',
        quantity: '0',
        unitPrice: '0',
        fees: row.fees ?? '0',
        currency: row.fromCurrency ?? row.currency,
        ...(row.institutionRaw ? { brokerLabel: row.institutionRaw } : {}),
        ...(row.accountLabel ? { accountLabel: row.accountLabel } : {}),
        ...(row.institutionRaw
          ? { normalizedInstitution: normalizeB3InstitutionName(row.institutionRaw) }
          : {}),
        ...(row.externalId ? { externalId: row.externalId } : {}),
        ...(row.notes || row.description || row.sourceReference
          ? {
              notes: [row.notes, row.description, row.sourceReference]
                .filter(Boolean)
                .join(' | '),
            }
          : {}),
        status: account ? ('READY' as const) : ('NEEDS_REVIEW' as const),
        issues: account
          ? []
          : [{ code: 'UNKNOWN_ACCOUNT', message: 'Conta não identificada.' }],
        assetId: null,
        assetResolution: 'NOT_FOUND' as const,
        targetAssetId: null,
        targetAssetResolution: 'NOT_FOUND' as const,
        accountId: account?.id ?? null,
        accountResolution: account ? ('RESOLVED' as const) : ('NOT_FOUND' as const),
        fingerprint: null,
        duplicate: 'NEW' as const,
        provider: context.provider,
        fx: {
          fromCurrency: String(row.fromCurrency),
          fromAmount: String(row.fromAmount),
          toCurrency: String(row.toCurrency),
          toAmount: String(row.toAmount),
          rate: row.fxRate,
          feeAmount: row.fees,
          feeCurrency: row.feeCurrency,
        },
      };
    });
    const allCandidates: PreviewCandidate[] = [...gated, ...previewOnlyCandidates, ...fxCandidates];

    // Unique Asset Summary
    const assetSummaryMap = new Map<string, UniqueAssetSummary>();
    for (const candidate of allCandidates) {
      const ticker = candidate.ticker.trim().toUpperCase();
      const existing = assetSummaryMap.get(ticker);
      if (existing) {
        existing.rowCount += 1;
      } else {
        const asset = context.assets.find((a) => a.ticker.toUpperCase() === ticker);
        assetSummaryMap.set(ticker, {
          ticker,
          rowCount: 1,
          assetId: candidate.assetId,
          status:
            candidate.assetResolution === 'RESOLVED'
              ? 'RESOLVED'
              : candidate.assetResolution === 'AMBIGUOUS'
                ? 'AMBIGUOUS'
                : 'NEEDS_MAPPING',
          name: asset ? (asset as { name?: string }).name : undefined,
          type: asset ? (asset as { type?: string }).type : undefined,
        });
      }
    }
    const assetSummary = Array.from(assetSummaryMap.values()).sort((a, b) =>
      a.ticker.localeCompare(b.ticker),
    );

    // Unique Institution Summary (grouped by normalized institution name)
    const institutionSummaryMap = new Map<
      string,
      {
        summary: UniqueInstitutionSummary;
        tickers: Set<string>;
        rawNames: Set<string>;
      }
    >();

    for (const candidate of allCandidates) {
      const rawName =
        candidate.brokerLabel?.trim() ||
        candidate.normalizedInstitution ||
        candidate.accountLabel?.trim() ||
        'Não identificada';
      const normalizedName = candidate.normalizedInstitution || normalizeB3InstitutionName(rawName);
      const ticker = candidate.ticker?.trim().toUpperCase();

      const existing = institutionSummaryMap.get(normalizedName);
      if (existing) {
        existing.summary.rowCount += 1;
        existing.summary.operationCount += 1;
        if (ticker) existing.tickers.add(ticker);
        existing.rawNames.add(rawName.toLowerCase());
        if (!existing.summary.matchedAccountId && candidate.accountId) {
          const matchedAccount = context.accounts.find((a) => a.id === candidate.accountId);
          existing.summary.matchedAccountId = candidate.accountId;
          existing.summary.matchedAccountName = matchedAccount?.name ?? null;
          existing.summary.status = 'RESOLVED';
        }
      } else {
        const instCatalog = context.institutions.find(
          (i) =>
            i.name.toLowerCase() === normalizedName.toLowerCase() ||
            normalizeB3InstitutionName(i.name).toLowerCase() === normalizedName.toLowerCase(),
        );
        const matchedAccount = candidate.accountId
          ? context.accounts.find((a) => a.id === candidate.accountId)
          : null;
        const tickers = new Set<string>();
        if (ticker) tickers.add(ticker);
        const rawNames = new Set<string>();
        rawNames.add(rawName.toLowerCase());

        institutionSummaryMap.set(normalizedName, {
          summary: {
            rawName,
            normalizedName,
            institutionId: instCatalog?.id ?? null,
            matchedAccountId: candidate.accountId ?? null,
            matchedAccountName: matchedAccount?.name ?? null,
            rowCount: 1,
            operationCount: 1,
            uniqueAssetCount: 1,
            status: candidate.accountId ? 'RESOLVED' : 'NEEDS_ACCOUNT',
          },
          tickers,
          rawNames,
        });
      }
    }

    const institutionSummary = Array.from(institutionSummaryMap.values())
      .map((entry) => {
        entry.summary.uniqueAssetCount = entry.tickers.size;
        entry.summary.rawNames = Array.from(entry.rawNames);
        return entry.summary;
      })
      .sort((a, b) => b.operationCount - a.operationCount);

    // APP-23B — custody identity is resolved from the DOCUMENT label, never
    // from the source: an export issued by B3 may hold positions at Nubank.
    const custodyGroups = new Map<string, ImportCustodySummary>();
    const custodyByRow = new Map<
      number,
      { code: CanonicalInstitutionCode | null; label: string | null; status: ImportCustodySummary['status'] }
    >();
    const custodyWarnings = new Set<ImportPreviewWarning>();

    for (const candidate of allCandidates) {
      const identity = resolveDocumentCustody(
        candidate.brokerLabel ?? candidate.normalizedInstitution ?? candidate.accountLabel ?? null,
      );
      const status: ImportCustodySummary['status'] = identity.institutionCode
        ? 'RESOLVED'
        : identity.label && !identity.marketInfrastructureOnly
          ? 'UNRESOLVED'
          : 'NOT_INFORMED';

      if (status === 'NOT_INFORMED') custodyWarnings.add('UNKNOWN_INSTITUTION');

      custodyByRow.set(candidate.rowNumber, {
        code: identity.institutionCode,
        label: identity.label,
        status,
      });

      const groupKey = `${identity.institutionCode ?? 'NONE'}|${status}|${
        status === 'RESOLVED' ? '' : (identity.label ?? '').toLowerCase()
      }`;
      const group = custodyGroups.get(groupKey);
      const accountOfRow = candidate.accountId
        ? context.accounts.find((account) => account.id === candidate.accountId)
        : undefined;
      if (group) {
        group.rowCount += 1;
        if (!group.matchedAccountId && candidate.accountId) {
          group.matchedAccountId = candidate.accountId;
          group.matchedInstitutionId = accountOfRow?.institutionId ?? group.matchedInstitutionId;
        }
      } else {
        custodyGroups.set(groupKey, {
          institutionCode: identity.institutionCode,
          label: identity.label,
          rowCount: 1,
          matchedInstitutionId: accountOfRow?.institutionId ?? null,
          matchedAccountId: candidate.accountId ?? null,
          status,
        });
      }
    }

    const custodySummary = Array.from(custodyGroups.values()).sort(
      (a, b) =>
        (a.institutionCode ?? 'ZZZ').localeCompare(b.institutionCode ?? 'ZZZ') ||
        (a.label ?? '').localeCompare(b.label ?? ''),
    );

    const previewCandidates: PreviewCandidate[] = allCandidates.map((candidate) => {
      const custody = custodyByRow.get(candidate.rowNumber);
      return {
        ...candidate,
        ...(custody
          ? {
              custodyInstitutionCode: custody.code,
              custodyLabel: custody.label,
              custodyStatus: custody.status,
            }
          : {}),
      };
    });

    const isB3Document =
      context.detectedLayout === 'B3_NEGOTIATION' ||
      context.detectedLayout === 'B3_MOVEMENT' ||
      context.detectedLayout === 'B3_ANNUAL_REPORT' ||
      command.sourceType.startsWith('B3_');

    const isAvenueDocument =
      command.sourceType === 'AVENUE_PDF' ||
      context.detectedLayout === 'AVENUE_INVESTMENT_STATEMENT' ||
      context.detectedLayout === 'AVENUE_TRADE_CONFIRMATION';

    return {
      sourceType: command.sourceType,
      provider: context.provider,
      fileName: command.fileName,
      // APP-23B — source (issuer) and custody are distinct facts.
      sourceId: isB3Document
        ? 'B3_INVESTOR_EXPORT'
        : isAvenueDocument
          ? (context.detectedLayout ?? 'AVENUE_DOCUMENT')
          : 'GENERIC_CSV',
      sourceIssuerInstitutionCode: isB3Document ? 'B3' : isAvenueDocument ? 'AVENUE' : null,
      custodySummary,
      custodyWarnings: Array.from(custodyWarnings).sort(),
      // Run linkage is set by execute() (user-facing preview); internal
      // re-previews resolve it to null.
      runId: null,
      candidates: previewCandidates,
      notices: context.notices,
      detectedLayout: context.detectedLayout,
      detectedName: context.detectedName,
      summary: summarize(allCandidates),
      assetSummary,
      institutionSummary,
      ...(context.avenueStatement ? { avenueStatement: context.avenueStatement } : {}),
      ...(context.avenueReconciliation ? { avenueReconciliation: context.avenueReconciliation } : {}),
    };
  }

  private toExistingRow(transaction: Transaction): ExistingLedgerRow {
    const json = serializeTransaction(transaction);
    const isConversion = json.type === 'RECEIPT_CONVERSION';
    return {
      provider: json.provider ?? null,
      externalId: json.externalId ?? null,
      assetId: json.assetId ?? '',
      targetAssetId: json.targetAssetId ?? null,
      accountId: json.accountId,
      type: json.type,
      tradeDate: json.tradeDate,
      quantity: json.quantity ?? '',
      targetQuantity: json.targetQuantity ?? null,
      conversionRatio: json.conversionRatio ?? null,
      conversionType: json.conversionType ?? null,
      unitPrice: json.unitPrice?.amount ?? null,
      fees: json.fees?.amount ?? null,
      // Phase 5O-A: income rows carry the credited value; trades carry null.
      amount: json.amount?.amount ?? null,
      currency: json.currency,
      fingerprint:
        !json.assetId &&
        (json.type === 'DEPOSIT' || json.type === 'WITHDRAWAL' || json.type === 'FEE')
          ? canonicalCashFingerprint({
              portfolioId: json.portfolioId,
              accountId: json.accountId,
              type: json.type,
              tradeDate: json.tradeDate,
              amount: json.amount?.amount ?? null,
              currency: json.currency,
            })
          : isConversion
        ? canonicalConversionFingerprint({
            portfolioId: json.portfolioId,
            accountId: json.accountId,
            assetId: json.assetId ?? '',
            targetAssetId: json.targetAssetId ?? '',
            type: json.type,
            tradeDate: json.tradeDate,
            quantity: json.quantity ?? '',
            targetQuantity: json.targetQuantity ?? '',
            conversionRatio: json.conversionRatio ?? '',
            conversionType: json.conversionType ?? '',
            currency: json.currency,
          })
        : canonicalFingerprint({
            portfolioId: json.portfolioId,
            accountId: json.accountId,
            assetId: json.assetId ?? '',
            type: json.type,
            tradeDate: json.tradeDate,
            quantity: json.quantity ?? '',
            unitPrice: json.unitPrice?.amount ?? null,
            fees: json.fees?.amount ?? null,
            currency: json.currency,
          }),
    };
  }

  private async loadExistingLedger(
    portfolioId: string,
    startDate: string | undefined,
    endDate: string | undefined,
  ): Promise<ExistingLedgerRow[]> {
    if (!startDate || !endDate) return [];
    const transactions = await this.transactionRepository.findByPortfolioId(portfolioId, {
      startDate: LocalDate.from(startDate),
      endDate: LocalDate.from(endDate),
    });
    return transactions.map((transaction) => this.toExistingRow(transaction));
  }
}
