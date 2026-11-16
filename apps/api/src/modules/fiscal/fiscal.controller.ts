import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  Param,
  Query,
  Inject,
  HttpCode,
  HttpStatus,
  ConflictException,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { exportAnnualTaxReportingToCsv, type HighIncomeReviewPackage } from '@atlas/tax-engine';
import { ApiTags, ApiOperation, ApiResponse, ApiParam, ApiBearerAuth } from '@nestjs/swagger';
import { GetMonthlyTaxStateUseCase } from '../../application/fiscal/get-monthly-tax-state.use-case';
import { GetMonthlyTaxLiabilityUseCase } from '../../application/fiscal/get-monthly-tax-liability.use-case';
import {
  GetTaxCompensationElectionUseCase,
  PutTaxCompensationElectionUseCase,
} from '../../application/fiscal/tax-compensation-election.use-case';
import { GetTaxInputReadinessUseCase } from '../../application/fiscal/get-tax-input-readiness.use-case';
import {
  RecordFiiTaxEligibilityFactsUseCase,
  RecordTradeClassificationUseCase,
  RecordWithholdingInputUseCase,
} from '../../application/fiscal/record-tax-inputs.use-case';
import { ListTaxInputsUseCase } from '../../application/fiscal/list-tax-inputs.use-case';
import {
  ResolveTaxInputConflictUseCase,
  type TaxInputEntity,
} from '../../application/fiscal/resolve-tax-input-conflict.use-case';
import { MaterializeTaxObligationUseCase } from '../../application/fiscal/materialize-tax-obligation.use-case';
import {
  GetTaxObligationUseCase,
  ListTaxObligationsUseCase,
} from '../../application/fiscal/tax-obligation-query.use-case';
import { RecordTaxPaymentUseCase } from '../../application/fiscal/record-tax-payment.use-case';
import { GetTaxPaymentAdjustmentUseCase } from '../../application/fiscal/get-tax-payment-adjustment.use-case';
import { GetTaxPaymentSummaryUseCase } from '../../application/fiscal/get-tax-payment-summary.use-case';
import { SettleTaxPaymentAggregationUseCase } from '../../application/fiscal/settle-tax-payment-aggregation.use-case';
import { GetDarfReadinessUseCase } from '../../application/fiscal/get-darf-readiness.use-case';
import { CreateDarfHandoffUseCase } from '../../application/fiscal/create-darf-handoff.use-case';
import {
  GetDarfGenerationUseCase,
  ListDarfGenerationsUseCase,
} from '../../application/fiscal/darf-generation-query.use-case';
import {
  GetTaxpayerIdentityUseCase,
  RecordTaxpayerIdentityUseCase,
} from '../../application/fiscal/taxpayer-identity.use-case';
import { GetAnnualPositionReportUseCase } from '../../application/fiscal/get-annual-position-report.use-case';
import { GetAnnualCapitalMarketSummaryUseCase } from '../../application/fiscal/get-annual-capital-market-summary.use-case';
import { GetAnnualInvestmentIncomeSummaryUseCase } from '../../application/fiscal/get-annual-investment-income-summary.use-case';
import { RecordAnnualOpeningPositionUseCase } from '../../application/fiscal/record-annual-opening-position.use-case';
import { ListAnnualOpeningPositionsUseCase } from '../../application/fiscal/list-annual-opening-positions.use-case';
import { ConfirmAnnualOpeningPositionUseCase } from '../../application/fiscal/confirm-annual-opening-position.use-case';
import { GetAnnualTaxReadinessUseCase } from '../../application/fiscal/get-annual-tax-readiness.use-case';
import { GetAnnualTaxReportingPackageUseCase } from '../../application/fiscal/get-annual-tax-reporting-package.use-case';
import { RecordTaxpayerConfirmationUseCase } from '../../application/fiscal/record-taxpayer-confirmation.use-case';
import { GetAnnualHighIncomeAssessmentUseCase } from '../../application/fiscal/get-annual-high-income-assessment.use-case';
import { RecordHighIncomeEvidenceUseCase } from '../../application/fiscal/record-high-income-evidence.use-case';
import { ResolveHighIncomeEvidenceUseCase } from '../../application/fiscal/resolve-high-income-evidence.use-case';
import { HighIncomeAnnualReviewPackageService } from '../../application/fiscal/get-high-income-annual-review-package.use-case';
import { UnifiedAnnualIrpfService } from '../../application/fiscal/get-unified-annual-irpf.use-case';
import { UnifiedAnnualReviewPackageService } from '../../application/fiscal/get-unified-annual-review-package.use-case';
import { GetTaxComplianceTimelineUseCase } from '../../application/fiscal/get-tax-compliance-timeline.use-case';
import { RecordTaxComplianceActionUseCase } from '../../application/fiscal/record-tax-compliance-action.use-case';
import { GetTaxPaymentSupportUseCase } from '../../application/fiscal/get-tax-payment-support.use-case';
import { RecordTaxPaymentEvidenceUseCase } from '../../application/fiscal/record-tax-payment-evidence.use-case';
import { ListTaxPaymentEvidenceUseCase } from '../../application/fiscal/list-tax-payment-evidence.use-case';
import { GetTaxComplianceRemindersUseCase } from '../../application/fiscal/get-tax-compliance-reminders.use-case';
import { RecordTaxReminderActionUseCase } from '../../application/fiscal/record-tax-reminder-action.use-case';
import { TaxReminderPreferencesUseCase } from '../../application/fiscal/tax-reminder-preferences.use-case';
import { RecordTaxNotificationDeliveryUseCase } from '../../application/fiscal/record-tax-notification-delivery.use-case';
import { GetTaxComplianceActionCenterUseCase } from '../../application/fiscal/get-tax-compliance-action-center.use-case';
import { GetTaxComplianceCalendarUseCase } from '../../application/fiscal/get-tax-compliance-calendar.use-case';
import { GetPeriodCloseReadinessUseCase } from '../../application/fiscal/get-period-close-readiness.use-case';
import { CloseCompliancePeriodUseCase } from '../../application/fiscal/close-compliance-period.use-case';
import { ReopenCompliancePeriodUseCase } from '../../application/fiscal/reopen-compliance-period.use-case';
import { ExportPeriodCloseBinderUseCase } from '../../application/fiscal/export-period-close-binder.use-case';
import { ListPeriodCloseHistoryUseCase } from '../../application/fiscal/list-period-close-history.use-case';
import { ZodValidationPipe } from '../../common/pipes';

import {
  SaveAssetFiscalOverrideBody,
  SaveAssetFiscalOverrideBodySchema,
  FiscalEntityRoleParam,
  FiscalEntityRoleParamSchema,
} from './dto/asset-fiscal-override.dto';
import { ManageAssetFiscalOverrideUseCase } from '../../application/fiscal/manage-asset-fiscal-override.use-case';
import { UUIDParamPipe } from '../../common/pipes';
import {
  AnnualPositionsQuery,
  AnnualPositionsQuerySchema,
  ListAnnualOpeningPositionsQuery,
  ListAnnualOpeningPositionsQuerySchema,
  RecordAnnualOpeningPositionBody,
  RecordAnnualOpeningPositionBodySchema,
} from './dto/annual-position.dto';
import {
  AnnualCapitalMarketParam,
  AnnualCapitalMarketParamSchema,
} from './dto/annual-capital-market.dto';
import {
  AnnualInvestmentIncomeParam,
  AnnualInvestmentIncomeParamSchema,
} from './dto/annual-investment-income.dto';
import {
  AnnualTaxReadinessParam,
  AnnualTaxReadinessParamSchema,
  RecordTaxpayerConfirmationBody,
  RecordTaxpayerConfirmationBodySchema,
} from './dto/annual-tax-readiness.dto';
import {
  AnnualTaxReportingParam,
  AnnualTaxReportingParamSchema,
} from './dto/annual-tax-reporting.dto';
import {
  AnnualHighIncomeParam,
  AnnualHighIncomeParamSchema,
  RecordHighIncomeEvidenceBody,
  RecordHighIncomeEvidenceBodySchema,
  ResolveHighIncomeEvidenceBody,
  ResolveHighIncomeEvidenceBodySchema,
} from './dto/annual-high-income.dto';
import { HighIncomeExportQuerySchema } from './dto/high-income-export.dto';
import { UnifiedAnnualParam, UnifiedAnnualParamSchema } from './dto/unified-annual.dto';
import {
  UnifiedAnnualReviewPackageExportQuery,
  UnifiedAnnualReviewPackageExportQuerySchema,
  UnifiedAnnualReviewPackageParam,
  UnifiedAnnualReviewPackageParamSchema,
} from './dto/unified-annual-review-package.dto';
import type {
  UnifiedAnnualIrpfState,
  UnifiedAnnualStatus,
  UnifiedAnnualSummary,
  UnifiedAnnualReviewPackage,
  UnifiedConsistencyIssue,
  UnifiedModuleSummary,
  UnifiedRequirement,
  TaxComplianceTimeline,
  TaxPaymentSupport,
  TaxPaymentEvidenceRecord,
} from '@atlas/tax-engine';
import { exportTaxPaymentSupportToCsv, serializeTaxPaymentSupportToJson } from '@atlas/tax-engine';
import {
  TaxComplianceTimelineQueryDto,
  TaxComplianceTimelineQuerySchema,
  TaxComplianceActionParamDto,
  TaxComplianceActionParamSchema,
  RecordTaxComplianceActionBodyDto,
  RecordTaxComplianceActionBodySchema,
  RecordTaxPaymentEvidenceBodyDto,
  RecordTaxPaymentEvidenceBodySchema,
  PaymentSupportExportQueryDto,
  PaymentSupportExportQuerySchema,
} from './dto/tax-compliance.dto';
import {
  TaxComplianceRemindersQueryDto,
  TaxComplianceRemindersQuerySchema,
  TaxComplianceReminderParamDto,
  TaxComplianceReminderParamSchema,
  RecordTaxReminderActionBodyDto,
  RecordTaxReminderActionBodySchema,
  RecordTaxNotificationDeliveryBodyDto,
  RecordTaxNotificationDeliveryBodySchema,
  TaxReminderPreferencesBodyDto,
  TaxReminderPreferencesBodySchema,
} from './dto/tax-compliance-reminders.dto';
import {
  TaxComplianceActionCenterQueryDto,
  TaxComplianceActionCenterQuerySchema,
  TaxComplianceCalendarQueryDto,
  TaxComplianceCalendarQuerySchema,
} from './dto/tax-compliance-action-center.dto';
import {
  PeriodCloseBodyDto,
  PeriodCloseBodySchema,
  PeriodCloseExportQueryDto,
  PeriodCloseExportQuerySchema,
  PeriodCloseHistoryQueryDto,
  PeriodCloseHistoryQuerySchema,
  PeriodCloseReadinessQueryDto,
  PeriodCloseReadinessQuerySchema,
  PeriodCloseReopenBodyDto,
  PeriodCloseReopenBodySchema,
} from './dto/tax-compliance-period-close.dto';

import {
  AdjustmentQuery,
  AdjustmentQuerySchema,
  DarfHandoffBody,
  DarfHandoffBodySchema,
  DarfReadinessQuery,
  DarfReadinessQuerySchema,
  ListDarfGenerationsQuery,
  ListDarfGenerationsQuerySchema,
  ListTaxObligationsQuery,
  ListTaxObligationsQuerySchema,
  RecordTaxPaymentBody,
  RecordTaxPaymentBodySchema,
  RecordTaxpayerIdentityBody,
  RecordTaxpayerIdentityBodySchema,
  SettleTaxPaymentAggregationBody,
  SettleTaxPaymentAggregationBodySchema,
} from './dto/tax-obligation.dto';
import {
  RecordFiiMetadataBody,
  RecordFiiMetadataBodySchema,
  RecordTradeClassificationBody,
  RecordTradeClassificationBodySchema,
  RecordWithholdingBody,
  RecordWithholdingBodySchema,
  ResolveTaxInputConflictBody,
  ResolveTaxInputConflictBodySchema,
  PutEquityExemptLossElectionBody,
  PutEquityExemptLossElectionBodySchema,
} from './dto/tax-input.dto';
import { CurrentPrincipal, AuthenticatedPrincipal } from '../../auth';

function conflict(): never {
  throw new ConflictException({
    message: 'A canonical tax input already exists for this identity with a different value.',
    code: 'TAX_INPUT.CONFLICT',
  });
}

/**
 * Phase 4J.1 — the flattened wire view of `UnifiedAnnualIrpfState`.
 * `calendarYear/declarationExercise/status/sourceFingerprint/annualFingerprint`
 * are lifted from `identity`; `modules/requirements/consistencyIssues/summary`
 * pass through. Deliberately DROPPED from the body: `identity.taxSubjectId`
 * (internal only), `identity.generatedAt` (non-deterministic; excluded from the
 * fingerprint) and `identity.ruleVersions` (internal provenance input).
 */
interface UnifiedAnnualResponse {
  readonly calendarYear: number;
  readonly declarationExercise: number;
  readonly status: UnifiedAnnualStatus;
  readonly summary: UnifiedAnnualSummary;
  readonly modules: readonly UnifiedModuleSummary[];
  readonly requirements: readonly UnifiedRequirement[];
  readonly consistencyIssues: readonly UnifiedConsistencyIssue[];
  readonly sourceFingerprint: string;
  readonly annualFingerprint: string;
}

function toUnifiedAnnualResponse(state: UnifiedAnnualIrpfState): UnifiedAnnualResponse {
  return {
    calendarYear: state.identity.calendarYear,
    declarationExercise: state.identity.declarationExercise,
    status: state.identity.status,
    summary: state.summary,
    modules: state.modules,
    requirements: state.requirements,
    consistencyIssues: state.consistencyIssues,
    sourceFingerprint: state.identity.sourceFingerprint,
    annualFingerprint: state.identity.annualFingerprint,
  };
}

@ApiTags('Fiscal')
@ApiBearerAuth()
@Controller('api/v1/fiscal')
export class FiscalController {
  constructor(
    @Inject(GetMonthlyTaxStateUseCase)
    private readonly getMonthlyTaxStateUseCase: GetMonthlyTaxStateUseCase,
    @Inject(GetMonthlyTaxLiabilityUseCase)
    private readonly getMonthlyTaxLiabilityUseCase: GetMonthlyTaxLiabilityUseCase,
    @Inject(GetTaxCompensationElectionUseCase)
    private readonly getTaxCompensationElectionUseCase: GetTaxCompensationElectionUseCase,
    @Inject(PutTaxCompensationElectionUseCase)
    private readonly putTaxCompensationElectionUseCase: PutTaxCompensationElectionUseCase,
    @Inject(GetTaxInputReadinessUseCase)
    private readonly getTaxInputReadinessUseCase: GetTaxInputReadinessUseCase,
    @Inject(RecordTradeClassificationUseCase)
    private readonly recordTradeClassificationUseCase: RecordTradeClassificationUseCase,
    @Inject(RecordWithholdingInputUseCase)
    private readonly recordWithholdingInputUseCase: RecordWithholdingInputUseCase,
    @Inject(RecordFiiTaxEligibilityFactsUseCase)
    private readonly recordFiiTaxEligibilityFactsUseCase: RecordFiiTaxEligibilityFactsUseCase,
    @Inject(ListTaxInputsUseCase)
    private readonly listTaxInputsUseCase: ListTaxInputsUseCase,
    @Inject(ResolveTaxInputConflictUseCase)
    private readonly resolveTaxInputConflictUseCase: ResolveTaxInputConflictUseCase,
    @Inject(MaterializeTaxObligationUseCase)
    private readonly materializeTaxObligationUseCase: MaterializeTaxObligationUseCase,
    @Inject(GetTaxObligationUseCase)
    private readonly getTaxObligationUseCase: GetTaxObligationUseCase,
    @Inject(ListTaxObligationsUseCase)
    private readonly listTaxObligationsUseCase: ListTaxObligationsUseCase,
    @Inject(RecordTaxPaymentUseCase)
    private readonly recordTaxPaymentUseCase: RecordTaxPaymentUseCase,
    @Inject(GetTaxPaymentAdjustmentUseCase)
    private readonly getTaxPaymentAdjustmentUseCase: GetTaxPaymentAdjustmentUseCase,
    @Inject(GetTaxPaymentSummaryUseCase)
    private readonly getTaxPaymentSummaryUseCase: GetTaxPaymentSummaryUseCase,
    @Inject(SettleTaxPaymentAggregationUseCase)
    private readonly settleTaxPaymentAggregationUseCase: SettleTaxPaymentAggregationUseCase,
    @Inject(GetDarfReadinessUseCase)
    private readonly getDarfReadinessUseCase: GetDarfReadinessUseCase,
    @Inject(CreateDarfHandoffUseCase)
    private readonly createDarfHandoffUseCase: CreateDarfHandoffUseCase,
    @Inject(GetDarfGenerationUseCase)
    private readonly getDarfGenerationUseCase: GetDarfGenerationUseCase,
    @Inject(ListDarfGenerationsUseCase)
    private readonly listDarfGenerationsUseCase: ListDarfGenerationsUseCase,
    @Inject(GetTaxpayerIdentityUseCase)
    private readonly getTaxpayerIdentityUseCase: GetTaxpayerIdentityUseCase,
    @Inject(RecordTaxpayerIdentityUseCase)
    private readonly recordTaxpayerIdentityUseCase: RecordTaxpayerIdentityUseCase,
    @Inject(GetAnnualPositionReportUseCase)
    private readonly getAnnualPositionReportUseCase: GetAnnualPositionReportUseCase,
    @Inject(GetAnnualCapitalMarketSummaryUseCase)
    private readonly getAnnualCapitalMarketSummaryUseCase: GetAnnualCapitalMarketSummaryUseCase,
    @Inject(GetAnnualInvestmentIncomeSummaryUseCase)
    private readonly getAnnualInvestmentIncomeSummaryUseCase: GetAnnualInvestmentIncomeSummaryUseCase,
    @Inject(RecordAnnualOpeningPositionUseCase)
    private readonly recordAnnualOpeningPositionUseCase: RecordAnnualOpeningPositionUseCase,
    @Inject(ListAnnualOpeningPositionsUseCase)
    private readonly listAnnualOpeningPositionsUseCase: ListAnnualOpeningPositionsUseCase,
    @Inject(ConfirmAnnualOpeningPositionUseCase)
    private readonly confirmAnnualOpeningPositionUseCase: ConfirmAnnualOpeningPositionUseCase,
    @Inject(GetAnnualTaxReadinessUseCase)
    private readonly getAnnualTaxReadinessUseCase: GetAnnualTaxReadinessUseCase,
    @Inject(GetAnnualTaxReportingPackageUseCase)
    private readonly getAnnualTaxReportingPackageUseCase: GetAnnualTaxReportingPackageUseCase,
    @Inject(RecordTaxpayerConfirmationUseCase)
    private readonly recordTaxpayerConfirmationUseCase: RecordTaxpayerConfirmationUseCase,
    @Inject(GetAnnualHighIncomeAssessmentUseCase)
    private readonly getAnnualHighIncomeAssessmentUseCase: GetAnnualHighIncomeAssessmentUseCase,
    @Inject(RecordHighIncomeEvidenceUseCase)
    private readonly recordHighIncomeEvidenceUseCase: RecordHighIncomeEvidenceUseCase,
    @Inject(ResolveHighIncomeEvidenceUseCase)
    private readonly resolveHighIncomeEvidenceUseCase: ResolveHighIncomeEvidenceUseCase,
    @Inject(HighIncomeAnnualReviewPackageService)
    private readonly highIncomeReviewPackageService: HighIncomeAnnualReviewPackageService,
    @Inject(UnifiedAnnualIrpfService)
    private readonly unifiedAnnualIrpfService: UnifiedAnnualIrpfService,
    @Inject(UnifiedAnnualReviewPackageService)
    private readonly unifiedAnnualReviewPackageService: UnifiedAnnualReviewPackageService,
    @Inject(GetTaxComplianceTimelineUseCase)
    private readonly getTaxComplianceTimelineUseCase: GetTaxComplianceTimelineUseCase,
    @Inject(RecordTaxComplianceActionUseCase)
    private readonly recordTaxComplianceActionUseCase: RecordTaxComplianceActionUseCase,
    @Inject(GetTaxPaymentSupportUseCase)
    private readonly getTaxPaymentSupportUseCase: GetTaxPaymentSupportUseCase,
    @Inject(RecordTaxPaymentEvidenceUseCase)
    private readonly recordTaxPaymentEvidenceUseCase: RecordTaxPaymentEvidenceUseCase,
    @Inject(ListTaxPaymentEvidenceUseCase)
    private readonly listTaxPaymentEvidenceUseCase: ListTaxPaymentEvidenceUseCase,
    @Inject(GetTaxComplianceRemindersUseCase)
    private readonly getTaxComplianceRemindersUseCase: GetTaxComplianceRemindersUseCase,
    @Inject(RecordTaxReminderActionUseCase)
    private readonly recordTaxReminderActionUseCase: RecordTaxReminderActionUseCase,
    @Inject(TaxReminderPreferencesUseCase)
    private readonly taxReminderPreferencesUseCase: TaxReminderPreferencesUseCase,
    @Inject(RecordTaxNotificationDeliveryUseCase)
    private readonly recordTaxNotificationDeliveryUseCase: RecordTaxNotificationDeliveryUseCase,
    @Inject(GetTaxComplianceActionCenterUseCase)
    private readonly getTaxComplianceActionCenterUseCase: GetTaxComplianceActionCenterUseCase,
    @Inject(GetTaxComplianceCalendarUseCase)
    private readonly getTaxComplianceCalendarUseCase: GetTaxComplianceCalendarUseCase,
    @Inject(GetPeriodCloseReadinessUseCase)
    private readonly getPeriodCloseReadinessUseCase: GetPeriodCloseReadinessUseCase,
    @Inject(CloseCompliancePeriodUseCase)
    private readonly closeCompliancePeriodUseCase: CloseCompliancePeriodUseCase,
    @Inject(ReopenCompliancePeriodUseCase)
    private readonly reopenCompliancePeriodUseCase: ReopenCompliancePeriodUseCase,
    @Inject(ExportPeriodCloseBinderUseCase)
    private readonly exportPeriodCloseBinderUseCase: ExportPeriodCloseBinderUseCase,
    @Inject(ListPeriodCloseHistoryUseCase)
    private readonly listPeriodCloseHistoryUseCase: ListPeriodCloseHistoryUseCase,
    @Inject(ManageAssetFiscalOverrideUseCase)
    private readonly manageAssetFiscalOverrideUseCase: ManageAssetFiscalOverrideUseCase,
  ) {}

  @Get('monthly/:competence')
  @ApiOperation({
    summary:
      'Get the deterministic Monthly Tax State (fiscal events, per-category facts and data quality) for a civil competence. Foundation only — no tax liability is computed.',
  })
  @ApiParam({ name: 'competence', description: 'Civil competence in canonical YYYY-MM format' })
  @ApiResponse({ status: 200, description: 'Monthly fiscal state (may be EMPTY/PARTIAL/BLOCKED)' })
  @ApiResponse({ status: 400, description: 'Invalid competence' })
  @ApiResponse({ status: 401, description: 'Unauthenticated' })
  async getMonthlyTaxState(
    @Param('competence') competence: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    const data = await this.getMonthlyTaxStateUseCase.execute({
      userId: principal.userId,
      competence,
    });
    return { data };
  }

  @Get('monthly/:competence/liability')
  @ApiOperation({
    summary:
      'Get the deterministic Monthly Tax Liability and loss compensation for a civil competence. Production tax due is emitted only under an effective VERIFIED rule; otherwise it fails closed.',
  })
  @ApiParam({ name: 'competence', description: 'Civil competence in canonical YYYY-MM format' })
  @ApiResponse({
    status: 200,
    description: 'Monthly tax liability (may be COMPLETE/PARTIAL/BLOCKED/NO_ACTIVITY)',
  })
  @ApiResponse({ status: 400, description: 'Invalid competence' })
  @ApiResponse({ status: 401, description: 'Unauthenticated' })
  async getMonthlyTaxLiability(
    @Param('competence') competence: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    const data = await this.getMonthlyTaxLiabilityUseCase.execute({
      userId: principal.userId,
      competence,
    });
    return { data };
  }

  @Get('monthly/:competence/elections/equity-exempt-loss')
  @ApiOperation({
    summary:
      'Get the current persisted compensation election for exempt-month normal equity loss recognition. The tax subject is derived from the authenticated principal; no client-supplied subject is accepted.',
  })
  @ApiParam({ name: 'competence', description: 'Civil competence in canonical YYYY-MM format' })
  @ApiResponse({ status: 200, description: 'Election (MISSING/DECLARED/NOT_DECLARED)' })
  @ApiResponse({ status: 400, description: 'Invalid competence' })
  @ApiResponse({ status: 401, description: 'Unauthenticated' })
  async getEquityExemptLossElection(
    @Param('competence') competence: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    const data = await this.getTaxCompensationElectionUseCase.execute({
      userId: principal.userId,
      competence,
    });
    return { data };
  }

  @Put('monthly/:competence/elections/equity-exempt-loss')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Persist a compensation-election revision for exempt-month normal equity loss recognition. Same value is idempotent; a changed value creates a new immutable revision.',
  })
  @ApiParam({ name: 'competence', description: 'Civil competence in canonical YYYY-MM format' })
  @ApiResponse({ status: 200, description: 'Current effective revision (created: true/false)' })
  @ApiResponse({ status: 400, description: 'Invalid competence or election value' })
  @ApiResponse({ status: 401, description: 'Unauthenticated' })
  async putEquityExemptLossElection(
    @Param('competence') competence: string,
    @Body(new ZodValidationPipe(PutEquityExemptLossElectionBodySchema))
    body: PutEquityExemptLossElectionBody,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    const result = await this.putTaxCompensationElectionUseCase.execute({
      userId: principal.userId,
      competence,
      value: body.value,
    });
    return { data: { ...result.election, created: result.created } };
  }

  @Get('monthly/:competence/obligation')
  @ApiOperation({
    summary:
      'Materialize (idempotent) and return the operational TaxObligation for a competence using the official direct deadline registry. Never recalculates tax; fails closed when no official deadline entry exists.',
  })
  @ApiParam({ name: 'competence', description: 'Civil competence in canonical YYYY-MM format' })
  @ApiResponse({
    status: 200,
    description: 'Tax obligation (may be BLOCKED/PROVISIONAL/OPEN/NO_PAYMENT_DUE)',
  })
  @ApiResponse({ status: 400, description: 'Invalid competence' })
  @ApiResponse({ status: 401, description: 'Unauthenticated' })
  async getMonthlyTaxObligation(
    @Param('competence') competence: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    const data = await this.materializeTaxObligationUseCase.execute({
      userId: principal.userId,
      competence,
    });
    return { data };
  }

  @Get('monthly/:competence/payment-summary')
  @ApiOperation({
    summary:
      'Minimum-DARF payment eligibility and aggregation for a competence: current amount, carry-forward amount, total payable, minimum threshold, source breakdown and due date. Below-minimum amounts are deferred to the same revenue code (never discarded). No official DARF is generated.',
  })
  @ApiParam({ name: 'competence', description: 'Civil competence in canonical YYYY-MM format' })
  @ApiResponse({ status: 200, description: 'Payment eligibility summary' })
  @ApiResponse({ status: 400, description: 'Invalid competence' })
  @ApiResponse({ status: 401, description: 'Unauthenticated' })
  async getTaxPaymentSummary(
    @Param('competence') competence: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    const data = await this.getTaxPaymentSummaryUseCase.forCompetence({
      userId: principal.userId,
      competence,
    });
    return { data };
  }

  @Get('obligations')
  @ApiOperation({
    summary: 'List persisted tax obligations for the authenticated tax subject.',
  })
  @ApiResponse({ status: 200, description: 'Tax obligations' })
  async listTaxObligations(
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Query(new ZodValidationPipe(ListTaxObligationsQuerySchema)) query: ListTaxObligationsQuery,
  ) {
    return {
      data: await this.listTaxObligationsUseCase.execute({ userId: principal.userId, ...query }),
    };
  }

  @Get('obligations/:id')
  @ApiOperation({ summary: 'Get a persisted tax obligation and its manual payment evidence.' })
  @ApiResponse({ status: 200, description: 'Tax obligation' })
  @ApiResponse({ status: 404, description: 'Tax obligation not found' })
  async getTaxObligation(
    @Param('id') id: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    return { data: await this.getTaxObligationUseCase.execute({ userId: principal.userId, id }) };
  }

  @Get('obligations/:id/adjustment')
  @ApiOperation({
    summary:
      'Preview the overdue late fee and interest (updated payable amount) for an obligation at an explicit payment date. Non-mutating; fails closed without official authority/rates.',
  })
  @ApiResponse({ status: 200, description: 'Overdue adjustment preview' })
  @ApiResponse({ status: 400, description: 'Invalid paymentDate' })
  @ApiResponse({ status: 404, description: 'Tax obligation not found' })
  async getTaxPaymentAdjustment(
    @Param('id') id: string,
    @Query(new ZodValidationPipe(AdjustmentQuerySchema)) query: AdjustmentQuery,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    return {
      data: await this.getTaxPaymentAdjustmentUseCase.execute({
        userId: principal.userId,
        obligationId: id,
        paymentDate: query.paymentDate,
      }),
    };
  }

  @Get('obligations/:id/payment-eligibility')
  @ApiOperation({
    summary:
      'Minimum-DARF payment eligibility for a single obligation: current amount, carry-forward amount, total payable, minimum threshold and due date. Below-minimum amounts are deferred to the same revenue code.',
  })
  @ApiResponse({ status: 200, description: 'Payment eligibility' })
  @ApiResponse({ status: 404, description: 'Tax obligation not found' })
  async getTaxPaymentEligibility(
    @Param('id') id: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    return {
      data: await this.getTaxPaymentSummaryUseCase.forObligation({
        userId: principal.userId,
        obligationId: id,
      }),
    };
  }

  @Post('payment-aggregations/:id/payments')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Settle an aggregated payable amount (current + carry-forward) with exact MANUAL_CONFIRMED evidence. Consumes the source carry-forward entries exactly once. Never generates an official DARF or auto-pays.',
  })
  @ApiResponse({ status: 200, description: 'Settled (SETTLED/ALREADY_SETTLED)' })
  @ApiResponse({ status: 400, description: 'Invalid payment or not payable' })
  @ApiResponse({ status: 404, description: 'Aggregation not found' })
  @ApiResponse({ status: 409, description: 'Conflicting payment or carry-forward consumption' })
  async settleTaxPaymentAggregation(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(SettleTaxPaymentAggregationBodySchema))
    body: SettleTaxPaymentAggregationBody,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    const data = await this.settleTaxPaymentAggregationUseCase.execute({
      userId: principal.userId,
      aggregationId: id,
      paidAt: body.paidAt,
      amount: body.amount,
      currency: body.currency,
      sourceType: body.sourceType,
      sourceReference: body.sourceReference ?? null,
    });
    return { data };
  }

  @Post('obligations/:id/payments')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Record MANUAL_CONFIRMED payment evidence for a tax obligation. Exact decimal; full payment only. Never generates an official DARF or auto-pays.',
  })
  @ApiResponse({
    status: 200,
    description: 'Recorded (CREATED/DUPLICATE) and obligation marked PAID',
  })
  @ApiResponse({ status: 400, description: 'Invalid payment evidence or obligation not payable' })
  @ApiResponse({ status: 404, description: 'Tax obligation not found' })
  @ApiResponse({ status: 409, description: 'Conflicting payment evidence for the same source' })
  async recordTaxPayment(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(RecordTaxPaymentBodySchema)) body: RecordTaxPaymentBody,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    const data = await this.recordTaxPaymentUseCase.execute({
      userId: principal.userId,
      obligationId: id,
      paidAt: body.paidAt,
      amount: body.amount,
      currency: body.currency,
      sourceType: body.sourceType,
      sourceReference: body.sourceReference ?? null,
    });
    return { data };
  }

  // --- Canonical tax inputs (Phase 4B.3) ---
  // Specific routes are declared before `inputs/:competence` so they are not
  // captured by the competence param route.

  @Post('inputs/trade-classifications')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Record a canonical trade classification (manual or imported). Idempotent; conflicts are explicit.',
  })
  @ApiResponse({ status: 200, description: 'Recorded (CREATED/DUPLICATE)' })
  @ApiResponse({ status: 409, description: 'Conflict with an existing canonical input' })
  async recordTradeClassification(
    @Body(new ZodValidationPipe(RecordTradeClassificationBodySchema))
    body: RecordTradeClassificationBody,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    const result = await this.recordTradeClassificationUseCase.execute({
      userId: principal.userId,
      ...body,
    });
    if (result.outcome === 'CONFLICT') conflict();
    return {
      data: { outcome: result.outcome, id: result.record.id, status: result.record.status },
    };
  }

  @Get('inputs/trade-classifications')
  @ApiOperation({ summary: 'List persisted canonical trade classifications for the tax subject.' })
  async listTradeClassifications(@CurrentPrincipal() principal: AuthenticatedPrincipal) {
    return { data: await this.listTaxInputsUseCase.listTradeClassifications(principal.userId) };
  }

  @Post('inputs/withholdings')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Record a canonical withholding/IRRF input. Exact decimal; never estimated.',
  })
  @ApiResponse({ status: 200, description: 'Recorded (CREATED/DUPLICATE)' })
  @ApiResponse({ status: 409, description: 'Conflict with an existing canonical input' })
  async recordWithholding(
    @Body(new ZodValidationPipe(RecordWithholdingBodySchema)) body: RecordWithholdingBody,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    const result = await this.recordWithholdingInputUseCase.execute({
      userId: principal.userId,
      ...body,
      amount: body.amount ?? null,
    });
    if (result.outcome === 'CONFLICT') conflict();
    return {
      data: { outcome: result.outcome, id: result.record.id, status: result.record.status },
    };
  }

  @Get('inputs/withholdings')
  @ApiOperation({
    summary: 'List persisted canonical withholding/IRRF inputs for the tax subject.',
  })
  async listWithholdings(
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Query('competence') competence?: string,
  ) {
    return { data: await this.listTaxInputsUseCase.listWithholdings(principal.userId, competence) };
  }

  @Post('inputs/fii-metadata')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Record factual FII tax-condition metadata (not tax treatment).' })
  @ApiResponse({ status: 200, description: 'Recorded (CREATED/DUPLICATE)' })
  @ApiResponse({ status: 409, description: 'Conflict with an existing canonical input' })
  async recordFiiMetadata(
    @Body(new ZodValidationPipe(RecordFiiMetadataBodySchema)) body: RecordFiiMetadataBody,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    const result = await this.recordFiiTaxEligibilityFactsUseCase.execute({
      userId: principal.userId,
      ...body,
      holderCount: body.holderCount ?? null,
      investorOwnershipPercent: body.investorOwnershipPercent ?? null,
      isExchangeTraded: body.isExchangeTraded ?? null,
    });
    if (result.outcome === 'CONFLICT') conflict();
    return {
      data: { outcome: result.outcome, id: result.record.id, status: result.record.status },
    };
  }

  @Get('inputs/fii-metadata')
  @ApiOperation({
    summary: 'List persisted factual FII tax-condition metadata for an asset at an as-of date.',
  })
  @ApiResponse({ status: 400, description: 'Missing/invalid assetId or asOf' })
  async listFiiMetadata(
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Query('assetId') assetId: string,
    @Query('asOf') asOf: string,
  ) {
    return {
      data: await this.listTaxInputsUseCase.listFiiEligibility(principal.userId, assetId, asOf),
    };
  }

  @Post('inputs/:entity/:id/resolve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Resolve a tax-input conflict explicitly (KEEP_EXISTING or ACCEPT_NEW); original records are retained.',
  })
  @ApiResponse({ status: 200, description: 'Resolved' })
  @ApiResponse({ status: 404, description: 'Tax input not found' })
  async resolveTaxInputConflict(
    @Param('entity') entity: string,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(ResolveTaxInputConflictBodySchema))
    body: ResolveTaxInputConflictBody,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    const data = await this.resolveTaxInputConflictUseCase.execute({
      userId: principal.userId,
      entity: entity as TaxInputEntity,
      id,
      action: body.action,
      resolutionSource: body.resolutionSource ?? 'USER_RESOLUTION',
    });
    return { data };
  }

  @Get('inputs/:competence')
  @ApiOperation({
    summary:
      'Get canonical tax-input readiness for a competence (trade classification, withholding/IRRF, FII condition metadata). Read-only; no tax is calculated.',
  })
  @ApiParam({ name: 'competence', description: 'Civil competence in canonical YYYY-MM format' })
  @ApiResponse({ status: 200, description: 'Tax input readiness (may be MISSING/PARTIAL/UNKNOWN)' })
  @ApiResponse({ status: 400, description: 'Invalid competence' })
  @ApiResponse({ status: 401, description: 'Unauthenticated' })
  async getTaxInputReadiness(
    @Param('competence') competence: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    const data = await this.getTaxInputReadinessUseCase.execute({
      userId: principal.userId,
      competence,
    });
    return { data };
  }

  // --- Phase 4F: official DARF readiness, handoff & taxpayer identity ---

  @Get('obligations/:id/darf-readiness')
  @ApiOperation({
    summary:
      'Official DARF readiness for an obligation: prepared values (revenue code, PA, due date, principal, multa/juros, total) and the official Sicalc handoff. Atlas never generates the document.',
  })
  @ApiResponse({ status: 200, description: 'DARF readiness (may be USER_ACTION_REQUIRED/BLOCKED)' })
  @ApiResponse({ status: 404, description: 'Tax obligation not found' })
  async getDarfReadiness(
    @Param('id') id: string,
    @Query(new ZodValidationPipe(DarfReadinessQuerySchema)) query: DarfReadinessQuery,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    return {
      data: await this.getDarfReadinessUseCase.execute({
        userId: principal.userId,
        obligationId: id,
        paymentDate: query.paymentDate ?? null,
      }),
    };
  }

  @Post('obligations/:id/darf-handoff')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Materialize the official DARF interactive-handoff record (idempotent). Prepares exact values for the official Sicalc service; never generates a document, barcode, PIX or QR.',
  })
  @ApiResponse({ status: 200, description: 'Handoff record (USER_ACTION_REQUIRED or BLOCKED)' })
  @ApiResponse({ status: 404, description: 'Tax obligation not found' })
  async createDarfHandoff(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(DarfHandoffBodySchema)) body: DarfHandoffBody,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    return {
      data: await this.createDarfHandoffUseCase.execute({
        userId: principal.userId,
        obligationId: id,
        paymentDate: body.paymentDate ?? null,
      }),
    };
  }

  @Get('darfs')
  @ApiOperation({ summary: 'List persisted DARF generation/handoff records.' })
  async listDarfGenerations(
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Query(new ZodValidationPipe(ListDarfGenerationsQuerySchema))
    query: ListDarfGenerationsQuery,
  ) {
    return {
      data: await this.listDarfGenerationsUseCase.execute({
        userId: principal.userId,
        ...(query.status ? { status: query.status } : {}),
        ...(query.obligationId ? { obligationId: query.obligationId } : {}),
      }),
    };
  }

  @Get('darfs/:id')
  @ApiOperation({ summary: 'Get a persisted DARF generation/handoff record.' })
  @ApiResponse({ status: 404, description: 'DARF generation record not found' })
  async getDarfGeneration(
    @Param('id') id: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    return { data: await this.getDarfGenerationUseCase.execute({ userId: principal.userId, id }) };
  }

  @Get('taxpayer-identity')
  @ApiOperation({
    summary: 'Get the taxpayer identity boundary (masked identifier only; never the raw CPF/CNPJ).',
  })
  async getTaxpayerIdentity(@CurrentPrincipal() principal: AuthenticatedPrincipal) {
    return { data: await this.getTaxpayerIdentityUseCase.execute({ userId: principal.userId }) };
  }

  @Put('taxpayer-identity')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Record the taxpayer identity (validated and immediately masked; the raw CPF/CNPJ is never persisted or logged).',
  })
  @ApiResponse({ status: 200, description: 'Identity recorded (masked)' })
  @ApiResponse({ status: 400, description: 'Invalid identifier' })
  async recordTaxpayerIdentity(
    @Body(new ZodValidationPipe(RecordTaxpayerIdentityBodySchema))
    body: RecordTaxpayerIdentityBody,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    return {
      data: await this.recordTaxpayerIdentityUseCase.execute({
        userId: principal.userId,
        identityType: body.identityType,
        identifier: body.identifier,
      }),
    };
  }

  // --- Phase 4H.2: Annual IRPF Period & Year-End Position Foundation ---

  @Get('annual/:calendarYear/positions')
  @ApiOperation({
    summary:
      'Get authoritative annual positions at December 31st of the calendar year with historical acquisition cost (never market valuation). Fails closed on incomplete cost basis or overlaps.',
  })
  @ApiParam({ name: 'calendarYear', description: 'Economic calendar year (e.g. 2025)' })
  @ApiResponse({ status: 200, description: 'Annual position report' })
  @ApiResponse({ status: 400, description: 'Invalid calendar year or input' })
  @ApiResponse({ status: 404, description: 'Portfolio not found' })
  async getAnnualPositions(
    @Param('calendarYear') calendarYear: string,
    @Query(new ZodValidationPipe(AnnualPositionsQuerySchema)) query: AnnualPositionsQuery,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    const year = parseInt(calendarYear, 10);
    const data = await this.getAnnualPositionReportUseCase.execute({
      taxSubjectId: principal.userId,
      portfolioId: query.portfolioId,
      calendarYear: year,
    });
    return { data };
  }

  @Get('annual/opening-positions')
  @ApiOperation({
    summary: 'List canonical pre-Atlas opening position inputs for the authenticated investor.',
  })
  @ApiResponse({ status: 200, description: 'List of opening positions' })
  async listAnnualOpeningPositions(
    @Query(new ZodValidationPipe(ListAnnualOpeningPositionsQuerySchema))
    query: ListAnnualOpeningPositionsQuery,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    const data = await this.listAnnualOpeningPositionsUseCase.execute({
      taxSubjectId: principal.userId,
      portfolioId: query.portfolioId,
      status: query.status,
    });
    return { data };
  }

  @Post('annual/opening-positions')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary:
      'Record or supersede a canonical opening position input for pre-Atlas holdings (with revision tracking and idempotency).',
  })
  @ApiResponse({ status: 201, description: 'Opening position recorded' })
  @ApiResponse({ status: 400, description: 'Invalid opening position input' })
  @ApiResponse({ status: 404, description: 'Portfolio, account or asset not found' })
  async recordAnnualOpeningPosition(
    @Body(new ZodValidationPipe(RecordAnnualOpeningPositionBodySchema))
    body: RecordAnnualOpeningPositionBody,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    const result = await this.recordAnnualOpeningPositionUseCase.execute({
      taxSubjectId: principal.userId,
      portfolioId: body.portfolioId,
      accountId: body.accountId,
      assetId: body.assetId,
      effectiveDate: body.effectiveDate,
      quantity: body.quantity,
      totalHistoricalCost: body.totalHistoricalCost,
      currency: body.currency,
      source: body.source,
      status: body.status,
      notes: body.notes,
    });
    return { data: result.position, meta: { outcome: result.outcome } };
  }

  @Post('annual/opening-positions/:id/confirm')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Explicitly confirm a draft opening position input.',
  })
  @ApiResponse({ status: 200, description: 'Opening position confirmed' })
  @ApiResponse({ status: 404, description: 'Opening position not found' })
  async confirmAnnualOpeningPosition(
    @Param('id') id: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    const data = await this.confirmAnnualOpeningPositionUseCase.execute({
      id,
      taxSubjectId: principal.userId,
    });
    return { data };
  }

  @Get('annual/:calendarYear/capital-market')
  @ApiOperation({
    summary:
      'Get authoritative annual fiscal summary for capital-market operations (normal equities, day trade, FII, loss carry continuity, 6015 obligations).',
  })
  @ApiParam({ name: 'calendarYear', description: 'Economic calendar year (e.g. 2025)' })
  @ApiResponse({ status: 200, description: 'Annual capital market fiscal summary' })
  @ApiResponse({ status: 400, description: 'Invalid calendar year or input' })
  async getAnnualCapitalMarketSummary(
    @Param(new ZodValidationPipe(AnnualCapitalMarketParamSchema)) params: AnnualCapitalMarketParam,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    const data = await this.getAnnualCapitalMarketSummaryUseCase.execute({
      taxSubjectId: principal.userId,
      calendarYear: params.calendarYear,
    });
    return { data };
  }

  @Get('annual/:calendarYear/income')
  @ApiOperation({
    summary:
      'Get authoritative annual summary for investment income (dividends, JCP with 15% exclusive withholding, FII distributions).',
  })
  @ApiParam({ name: 'calendarYear', description: 'Economic calendar year (e.g. 2025)' })
  @ApiResponse({ status: 200, description: 'Annual investment income summary' })
  @ApiResponse({ status: 400, description: 'Invalid calendar year or input' })
  async getAnnualInvestmentIncomeSummary(
    @Param(new ZodValidationPipe(AnnualInvestmentIncomeParamSchema))
    params: AnnualInvestmentIncomeParam,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    const data = await this.getAnnualInvestmentIncomeSummaryUseCase.execute({
      taxSubjectId: principal.userId,
      calendarYear: params.calendarYear,
    });
    return { data };
  }

  @Get('annual/:calendarYear/readiness')
  @ApiOperation({
    summary:
      'Get authoritative annual tax readiness and evidence completeness assessment for DIRPF.',
  })
  @ApiParam({ name: 'calendarYear', description: 'Economic calendar year (e.g. 2025)' })
  @ApiResponse({ status: 200, description: 'Annual tax readiness assessment' })
  @ApiResponse({ status: 400, description: 'Invalid calendar year or input' })
  async getAnnualTaxReadiness(
    @Param(new ZodValidationPipe(AnnualTaxReadinessParamSchema))
    params: AnnualTaxReadinessParam,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    const data = await this.getAnnualTaxReadinessUseCase.execute({
      taxSubjectId: principal.userId,
      calendarYear: params.calendarYear,
    });
    return { data };
  }

  @Post('annual/:calendarYear/confirmations')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Record or supersede a formal taxpayer confirmation for annual tax readiness evidence.',
  })
  @ApiParam({ name: 'calendarYear', description: 'Economic calendar year (e.g. 2025)' })
  @ApiResponse({ status: 200, description: 'Taxpayer confirmation recorded' })
  @ApiResponse({ status: 400, description: 'Invalid confirmation input' })
  async recordTaxpayerConfirmation(
    @Param(new ZodValidationPipe(AnnualTaxReadinessParamSchema))
    params: AnnualTaxReadinessParam,
    @Body(new ZodValidationPipe(RecordTaxpayerConfirmationBodySchema))
    body: RecordTaxpayerConfirmationBody,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    const result = await this.recordTaxpayerConfirmationUseCase.execute({
      taxSubjectId: principal.userId,
      calendarYear: params.calendarYear,
      confirmationType: body.confirmationType,
      subjectReference: body.subjectReference,
      decision: body.decision,
      statementVersion: body.statementVersion,
      sourceFingerprint: body.sourceFingerprint,
      source: body.source,
      createdByPrincipal: principal.userId,
      notes: body.notes,
    });
    return { data: result.confirmation, meta: { outcome: result.outcome } };
  }

  @Get('annual/:calendarYear/reporting')
  @ApiOperation({
    summary:
      'Get the authoritative Annual Tax Reporting & Declaration Preparation Package for a calendar year.',
  })
  @ApiParam({ name: 'calendarYear', description: 'Economic calendar year (e.g. 2025)' })
  @ApiResponse({
    status: 200,
    description: 'Authoritative annual tax reporting support package',
  })
  @ApiResponse({ status: 400, description: 'Invalid calendar year or input' })
  async getAnnualTaxReportingPackage(
    @Param(new ZodValidationPipe(AnnualTaxReportingParamSchema))
    params: AnnualTaxReportingParam,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    const data = await this.getAnnualTaxReportingPackageUseCase.execute({
      taxSubjectId: principal.userId,
      calendarYear: params.calendarYear,
    });
    return { data };
  }

  @Get('annual/:calendarYear/reporting/export')
  @ApiOperation({
    summary:
      'Export the Annual Tax Reporting & Declaration Preparation Package as a human-readable support document (CSV).',
  })
  @ApiParam({ name: 'calendarYear', description: 'Economic calendar year (e.g. 2025)' })
  @ApiResponse({
    status: 200,
    description: 'Human-readable support document export (CSV)',
  })
  @ApiResponse({ status: 400, description: 'Invalid calendar year or input' })
  async exportAnnualTaxReportingPackage(
    @Param(new ZodValidationPipe(AnnualTaxReportingParamSchema))
    params: AnnualTaxReportingParam,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Res({ passthrough: true }) res: Response,
  ) {
    const readModel = await this.getAnnualTaxReportingPackageUseCase.execute({
      taxSubjectId: principal.userId,
      calendarYear: params.calendarYear,
    });
    const csvContent = exportAnnualTaxReportingToCsv(readModel);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="atlas-suporte-irpf-${params.calendarYear}.csv"`,
    );
    return csvContent;
  }

  // --- Phase 4I.4: High-Income Annual Integration, Evidence & API Foundation ---

  @Get('annual/:calendarYear/high-income')
  @ApiOperation({
    summary:
      'Get the derived annual high-income minimum-tax assessment (4I.1 snapshot, 4I.2 calculation, 4I.3 redutor) from authoritative 4H facts and persisted evidence. The result is derived, never persisted.',
  })
  @ApiParam({ name: 'calendarYear', description: 'Economic calendar year (e.g. 2026)' })
  @ApiResponse({ status: 200, description: 'Annual high-income assessment' })
  @ApiResponse({ status: 400, description: 'Invalid calendar year' })
  async getAnnualHighIncomeAssessment(
    @Param(new ZodValidationPipe(AnnualHighIncomeParamSchema)) params: AnnualHighIncomeParam,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    const data = await this.getAnnualHighIncomeAssessmentUseCase.execute({
      taxSubjectId: principal.userId,
      calendarYear: params.calendarYear,
    });
    return { data };
  }

  @Post('annual/:calendarYear/high-income/evidence')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary:
      'Record high-income evidence (corporate effective-tax facts, annual adjustment or income-total attestations). Append-only revisions; idempotent retry; server-controlled authority.',
  })
  @ApiParam({ name: 'calendarYear', description: 'Economic calendar year (e.g. 2026)' })
  @ApiResponse({ status: 201, description: 'Evidence recorded' })
  @ApiResponse({ status: 400, description: 'Invalid evidence input' })
  @ApiResponse({ status: 404, description: 'Payer does not resolve to user upstream data' })
  async recordHighIncomeEvidence(
    @Param(new ZodValidationPipe(AnnualHighIncomeParamSchema)) params: AnnualHighIncomeParam,
    @Body(new ZodValidationPipe(RecordHighIncomeEvidenceBodySchema))
    body: RecordHighIncomeEvidenceBody,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    const { outcome, created, record } = await this.recordHighIncomeEvidenceUseCase.execute({
      taxSubjectId: principal.userId,
      calendarYear: params.calendarYear,
      evidenceType: body.evidenceType,
      payerId: body.evidenceType === 'CORPORATE_TAX' ? body.payerId : null,
      payerType: body.evidenceType === 'CORPORATE_TAX' ? body.payerType : null,
      profitPeriodExercise:
        body.evidenceType === 'CORPORATE_TAX' ? body.profitPeriodExercise : null,
      evidenceMode: body.evidenceType === 'CORPORATE_TAX' ? body.evidenceMode : null,
      accountingProfit: body.evidenceType === 'CORPORATE_TAX' ? body.accountingProfit : null,
      irDue: body.evidenceType === 'CORPORATE_TAX' ? body.irDue : null,
      csllDue: body.evidenceType === 'CORPORATE_TAX' ? body.csllDue : null,
      prouniTaxCredit:
        body.evidenceType === 'CORPORATE_TAX' ? (body.prouniTaxCredit ?? null) : null,
      simplifiedRevenue:
        body.evidenceType === 'CORPORATE_TAX' ? (body.simplifiedRevenue ?? null) : null,
      adjustmentAmount: body.evidenceType === 'CORPORATE_TAX' ? null : body.adjustmentAmount,
      evidenceSource: body.evidenceSource,
      createdByPrincipal: principal.userId,
    });
    return { data: record, meta: { outcome, created } };
  }

  @Post('annual/:calendarYear/high-income/evidence/:evidenceId/resolve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Resolve conflicting high-income evidence (KEEP_EXISTING restores pre-conflict content, ACCEPT_NEW keeps current content). Creates a new auditable revision.',
  })
  @ApiParam({ name: 'calendarYear', description: 'Economic calendar year (e.g. 2026)' })
  @ApiResponse({ status: 200, description: 'Evidence conflict resolved' })
  @ApiResponse({ status: 404, description: 'Evidence not found' })
  @ApiResponse({ status: 409, description: 'Evidence not current or not in conflict' })
  async resolveHighIncomeEvidence(
    @Param(new ZodValidationPipe(AnnualHighIncomeParamSchema)) params: AnnualHighIncomeParam,
    @Param('evidenceId') evidenceId: string,
    @Body(new ZodValidationPipe(ResolveHighIncomeEvidenceBodySchema))
    body: ResolveHighIncomeEvidenceBody,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    const { outcome, record } = await this.resolveHighIncomeEvidenceUseCase.execute({
      id: evidenceId,
      taxSubjectId: principal.userId,
      calendarYear: params.calendarYear,
      decision: body.decision,
      createdByPrincipal: principal.userId,
    });
    return { data: record, meta: { outcome } };
  }

  // --- Phase 4I.6: High-Income Annual Review / Support Package & Export ---

  @Get('annual/:calendarYear/high-income/review')
  @ApiOperation({
    summary:
      'Get the deterministic annual high-income minimum-tax review/support package (IRPFM, Lei 15.270/2025). Derived from the 4I.4 assessment (loaded once); arranges, labels and fingerprints — no tax math. This is SUPPORT FOR FILING, not an official Receita file, DIRPF, DARF, payment or declaration.',
  })
  @ApiParam({ name: 'calendarYear', description: 'Economic calendar year (e.g. 2026)' })
  @ApiResponse({ status: 200, description: 'High-income annual review support package' })
  @ApiResponse({ status: 400, description: 'Invalid calendar year or snapshot inconsistent' })
  @ApiResponse({ status: 401, description: 'Unauthenticated' })
  @ApiResponse({ status: 404, description: 'Resource not found (anti-enumeration)' })
  async getHighIncomeReviewPackage(
    @Param(new ZodValidationPipe(AnnualHighIncomeParamSchema)) params: AnnualHighIncomeParam,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ): Promise<{ data: HighIncomeReviewPackage }> {
    const data = await this.highIncomeReviewPackageService.getReviewPackage({
      taxSubjectId: principal.userId,
      calendarYear: params.calendarYear,
    });
    return { data };
  }

  @Get('annual/:calendarYear/high-income/export')
  @ApiOperation({
    summary:
      'Export the annual high-income review/support package as a downloadable human-review support document (CSV default, or JSON). SUPPORT ONLY — never a Receita file, DIRPF transmission, DARF, payment, refund or declaration.',
  })
  @ApiParam({ name: 'calendarYear', description: 'Economic calendar year (e.g. 2026)' })
  @ApiResponse({ status: 200, description: 'Downloadable support document (CSV or JSON)' })
  @ApiResponse({ status: 400, description: 'Invalid calendar year or format' })
  @ApiResponse({ status: 401, description: 'Unauthenticated' })
  @ApiResponse({ status: 404, description: 'Resource not found (anti-enumeration)' })
  async exportHighIncomeReviewPackage(
    @Param(new ZodValidationPipe(AnnualHighIncomeParamSchema)) params: AnnualHighIncomeParam,
    @Query(new ZodValidationPipe(HighIncomeExportQuerySchema))
    query: { format?: 'json' | 'csv' },
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Res({ passthrough: true }) res: Response,
  ): Promise<string> {
    const format = query.format ?? 'csv';
    const input = {
      taxSubjectId: principal.userId,
      calendarYear: params.calendarYear,
    };

    // Year-only, non-sensitive filename built from the validated integer.
    const ext = format === 'json' ? 'json' : 'csv';
    const filename = `atlas-alta-renda-${params.calendarYear}-relatorio-apoio.${ext}`;

    const body =
      format === 'json'
        ? await this.highIncomeReviewPackageService.exportReviewPackageJson(input)
        : await this.highIncomeReviewPackageService.exportReviewPackageCsv(input);

    res.setHeader(
      'Content-Type',
      format === 'json' ? 'application/json; charset=utf-8' : 'text/csv; charset=utf-8',
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    // Support doc may reflect sensitive aggregates — never cached by shared caches.
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Pragma', 'no-cache');
    return body;
  }

  // --- Phase 4J.2: Unified Annual Review / Support Package & Export ---
  //
  // Declared BEFORE the bare `annual/:calendarYear` route (like the
  // `high-income/*` routes above) so the two-segment package routes are never
  // captured by the single-segment parametric route.

  @Get('annual/:calendarYear/review-package')
  @ApiOperation({
    summary:
      'Get the deterministic unified annual IRPF review/support package (sections A–H over the 4J.1 state: identity, readiness, modules, actions, consistency, filing support, provenance, disclaimer). Derived projection only — no tax math. SUPPORT FOR FILING, not an official Receita file, DIRPF, DARF, payment or declaration.',
  })
  @ApiParam({ name: 'calendarYear', description: 'Economic calendar year (e.g. 2026)' })
  @ApiResponse({ status: 200, description: 'Unified annual review support package' })
  @ApiResponse({ status: 400, description: 'Invalid calendar year' })
  @ApiResponse({ status: 401, description: 'Unauthenticated' })
  @ApiResponse({ status: 404, description: 'Resource not found (anti-enumeration)' })
  @ApiResponse({ status: 422, description: 'Annual fiscal sources inconsistent (fail-closed)' })
  async getUnifiedAnnualReviewPackage(
    @Param(new ZodValidationPipe(UnifiedAnnualReviewPackageParamSchema))
    params: UnifiedAnnualReviewPackageParam,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ): Promise<{ data: UnifiedAnnualReviewPackage }> {
    const data = await this.unifiedAnnualReviewPackageService.getReviewPackage({
      taxSubjectId: principal.userId,
      calendarYear: params.calendarYear,
    });
    return { data };
  }

  @Get('annual/:calendarYear/review-package/export')
  @ApiOperation({
    summary:
      'Export the unified annual review/support package as a downloadable human-review support document (CSV default, or JSON). SUPPORT ONLY — never a Receita file, DIRPF transmission, DARF, payment, refund or declaration.',
  })
  @ApiParam({ name: 'calendarYear', description: 'Economic calendar year (e.g. 2026)' })
  @ApiResponse({ status: 200, description: 'Downloadable support document (CSV or JSON)' })
  @ApiResponse({ status: 400, description: 'Invalid calendar year or format' })
  @ApiResponse({ status: 401, description: 'Unauthenticated' })
  @ApiResponse({ status: 404, description: 'Resource not found (anti-enumeration)' })
  @ApiResponse({ status: 422, description: 'Annual fiscal sources inconsistent (fail-closed)' })
  async exportUnifiedAnnualReviewPackage(
    @Param(new ZodValidationPipe(UnifiedAnnualReviewPackageParamSchema))
    params: UnifiedAnnualReviewPackageParam,
    @Query(new ZodValidationPipe(UnifiedAnnualReviewPackageExportQuerySchema))
    query: UnifiedAnnualReviewPackageExportQuery,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Res({ passthrough: true }) res: Response,
  ): Promise<string> {
    const format = query.format ?? 'csv';
    const input = {
      taxSubjectId: principal.userId,
      calendarYear: params.calendarYear,
    };

    // Year-only, non-sensitive filename built from the validated integer.
    const ext = format === 'json' ? 'json' : 'csv';
    const filename = `atlas-irpf-${params.calendarYear}-relatorio-apoio.${ext}`;

    const body =
      format === 'json'
        ? await this.unifiedAnnualReviewPackageService.exportReviewPackageJson(input)
        : await this.unifiedAnnualReviewPackageService.exportReviewPackageCsv(input);

    res.setHeader(
      'Content-Type',
      format === 'json' ? 'application/json; charset=utf-8' : 'text/csv; charset=utf-8',
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    // Support doc may reflect sensitive aggregates — never cached by shared caches.
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Pragma', 'no-cache');
    return body;
  }

  // --- Phase 4J.1: Unified Annual IRPF Orchestration (projection only) ---
  //
  // Declared AFTER all existing `annual/...` routes (opening-positions* and all
  // two-segment `annual/:calendarYear/<sub>` literals) so the bare parametric
  // single-segment route never captures a literal like `opening-positions`.
  @Get('annual/:calendarYear')
  @ApiOperation({
    summary:
      'Get the deterministic unified annual IRPF orchestration state: which annual modules (4H.2–4H.5, 4I) apply, are ready or blocked, which confirmations/evidence are missing, cross-regime consistency, and whether the overall package is ready for accountant/user review. ORCHESTRATION ONLY — consumes 4H/4I authoritative outputs; computes no tax, persists nothing. READY_FOR_REVIEW is NOT filed/submitted/paid.',
  })
  @ApiParam({ name: 'calendarYear', description: 'Economic calendar year (e.g. 2026)' })
  @ApiResponse({ status: 200, description: 'Unified annual IRPF state' })
  @ApiResponse({ status: 400, description: 'Invalid calendar year' })
  @ApiResponse({ status: 401, description: 'Unauthenticated' })
  @ApiResponse({ status: 422, description: 'Annual fiscal sources inconsistent (fail-closed)' })
  async getUnifiedAnnualState(
    @Param(new ZodValidationPipe(UnifiedAnnualParamSchema)) params: UnifiedAnnualParam,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ data: UnifiedAnnualResponse }> {
    const state = await this.unifiedAnnualIrpfService.execute({
      taxSubjectId: principal.userId,
      calendarYear: params.calendarYear,
    });
    // `Cache-Control: private, no-store` is applied unconditionally for this
    // route by UnifiedAnnualNoStoreMiddleware (covering 400/401/422/500 that
    // never reach this success path); re-asserted here as defense-in-depth.
    res.setHeader('Cache-Control', 'private, no-store');
    return { data: toUnifiedAnnualResponse(state) };
  }

  // --- Phase 4K.1: Tax Compliance Timeline & Workflow Actions ---

  @Get('compliance')
  @ApiOperation({
    summary:
      'Get the unified tax compliance obligation timeline: monthly obligations (4G), annual review & support (4H/4I/4J), status, and user-reported tracking. Derived projection only — zero tax recalculation.',
  })
  @ApiResponse({ status: 200, description: 'Unified tax compliance timeline' })
  @ApiResponse({ status: 401, description: 'Unauthenticated' })
  async getTaxComplianceTimeline(
    @Query(new ZodValidationPipe(TaxComplianceTimelineQuerySchema))
    query: TaxComplianceTimelineQueryDto,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ data: TaxComplianceTimeline }> {
    const data = await this.getTaxComplianceTimelineUseCase.execute({
      taxSubjectId: principal.userId,
      calendarYear: query.calendarYear,
      status: query.status,
      kind: query.kind,
      period: query.period,
      portfolioId: query.portfolioId,
    });
    res.setHeader('Cache-Control', 'private, no-store');
    return { data };
  }

  // --- Phase 4K.3: Tax Compliance Reminders & Notification Orchestration ---
  // NOTE (route ordering): literal `compliance/reminders...` routes are declared
  // BEFORE the parameterized `compliance/:obligationKey/...` routes so Express
  // never captures `reminders` as an obligationKey.

  @Get('compliance/reminders')
  @ApiOperation({
    summary:
      'Get derived tax compliance reminders (upcoming, due-today, overdue, action, stale, annual). Pure projection over 4K.1/4K.2 state — zero tax or deadline recomputation.',
  })
  @ApiResponse({ status: 200, description: 'Derived reminder list' })
  @ApiResponse({ status: 401, description: 'Unauthenticated' })
  async getTaxComplianceReminders(
    @Query(new ZodValidationPipe(TaxComplianceRemindersQuerySchema))
    query: TaxComplianceRemindersQueryDto,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.getTaxComplianceRemindersUseCase.execute({
      taxSubjectId: principal.userId,
      calendarYear: query.calendarYear,
      status: query.status,
      kind: query.kind,
      triggerFrom: query.triggerFrom,
      triggerTo: query.triggerTo,
    });
    res.setHeader('Cache-Control', 'private, no-store');
    return {
      data: result.reminders,
      meta: { totalCount: result.totalCount, generatedAt: result.generatedAt },
    };
  }

  @Post('compliance/reminders/:reminderKey/actions')
  @ApiOperation({
    summary:
      'Record a user reminder action (acknowledge, snooze, dismiss). Changes reminder surfacing only — never resolves the fiscal obligation. Anti-enumeration 404 for foreign reminder keys.',
  })
  @ApiParam({ name: 'reminderKey', description: 'Deterministic semantic reminder key' })
  @ApiResponse({ status: 201, description: 'Reminder action recorded' })
  @ApiResponse({ status: 400, description: 'Invalid action payload' })
  @ApiResponse({ status: 401, description: 'Unauthenticated' })
  @ApiResponse({ status: 404, description: 'Reminder not found (anti-enumeration)' })
  async recordTaxReminderAction(
    @Param(new ZodValidationPipe(TaxComplianceReminderParamSchema))
    params: TaxComplianceReminderParamDto,
    @Body(new ZodValidationPipe(RecordTaxReminderActionBodySchema))
    body: RecordTaxReminderActionBodyDto,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    const result = await this.recordTaxReminderActionUseCase.execute({
      taxSubjectId: principal.userId,
      reminderKey: params.reminderKey,
      actionType: body.actionType,
      obligationKey: body.obligationKey,
      reminderKind: body.reminderKind,
      triggerAt: body.triggerAt,
      sourceFingerprint: body.sourceFingerprint,
      snoozedUntil: body.snoozedUntil,
      note: body.note,
    });
    return { data: result.record };
  }

  @Post('compliance/reminders/:reminderKey/deliveries')
  @ApiOperation({
    summary:
      'Record an in-app delivery surfacing event for a reminder. Idempotent per (reminder, channel, source). Stale fingerprints are rejected, never invented.',
  })
  @ApiParam({ name: 'reminderKey', description: 'Deterministic semantic reminder key' })
  @ApiResponse({ status: 201, description: 'Delivery recorded (DELIVERED or IDEMPOTENT)' })
  @ApiResponse({ status: 400, description: 'Invalid delivery payload' })
  @ApiResponse({ status: 401, description: 'Unauthenticated' })
  @ApiResponse({ status: 404, description: 'Reminder not found (anti-enumeration)' })
  async recordTaxNotificationDelivery(
    @Param(new ZodValidationPipe(TaxComplianceReminderParamSchema))
    params: TaxComplianceReminderParamDto,
    @Body(new ZodValidationPipe(RecordTaxNotificationDeliveryBodySchema))
    body: RecordTaxNotificationDeliveryBodyDto,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    const result = await this.recordTaxNotificationDeliveryUseCase.execute({
      taxSubjectId: principal.userId,
      reminderKey: params.reminderKey,
      sourceFingerprint: body.sourceFingerprint,
      channel: body.channel,
      triggerAt: body.triggerAt,
    });
    return { data: result.record };
  }

  @Get('compliance/reminders/:reminderKey/deliveries')
  @ApiOperation({
    summary:
      'Get in-app delivery history for a reminder. Anti-enumeration 404 for foreign reminder keys.',
  })
  @ApiParam({ name: 'reminderKey', description: 'Deterministic semantic reminder key' })
  @ApiResponse({ status: 200, description: 'Delivery history (newest first)' })
  @ApiResponse({ status: 401, description: 'Unauthenticated' })
  @ApiResponse({ status: 404, description: 'Reminder not found (anti-enumeration)' })
  async listTaxNotificationDeliveries(
    @Param(new ZodValidationPipe(TaxComplianceReminderParamSchema))
    params: TaxComplianceReminderParamDto,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Res({ passthrough: true }) res: Response,
  ) {
    const records = await this.recordTaxNotificationDeliveryUseCase.listDeliveries({
      taxSubjectId: principal.userId,
      reminderKey: params.reminderKey,
    });
    res.setHeader('Cache-Control', 'private, no-store');
    return { data: records };
  }

  @Get('compliance/reminder-preferences')
  @ApiOperation({
    summary:
      'Get the authenticated subject reminder preferences (product UX policy). Defaults apply when never configured.',
  })
  @ApiResponse({ status: 200, description: 'Reminder preferences' })
  @ApiResponse({ status: 401, description: 'Unauthenticated' })
  async getTaxReminderPreferences(
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Res({ passthrough: true }) res: Response,
  ) {
    const preferences = await this.taxReminderPreferencesUseCase.getPreferences(principal.userId);
    res.setHeader('Cache-Control', 'private, no-store');
    return { data: preferences };
  }

  @Put('compliance/reminder-preferences')
  @ApiOperation({
    summary:
      'Replace the authenticated subject reminder preferences. Validated product policy only — no fiscal effect.',
  })
  @ApiResponse({ status: 200, description: 'Reminder preferences saved' })
  @ApiResponse({ status: 400, description: 'Invalid preferences payload' })
  @ApiResponse({ status: 401, description: 'Unauthenticated' })
  async putTaxReminderPreferences(
    @Body(new ZodValidationPipe(TaxReminderPreferencesBodySchema))
    body: TaxReminderPreferencesBodyDto,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.taxReminderPreferencesUseCase.upsertPreferences({
      taxSubjectId: principal.userId,
      remindersEnabled: body.remindersEnabled,
      upcomingEnabled: body.upcomingEnabled,
      overdueEnabled: body.overdueEnabled,
      annualEnabled: body.annualEnabled,
      leadTimes: body.leadTimes,
    });
    res.setHeader('Cache-Control', 'private, no-store');
    return { data: result.preferences };
  }

  @Get('compliance/action-center')
  @ApiOperation({
    summary:
      'Get the unified tax compliance action center: prioritized operational items with next actions, summary counters and center fingerprint. Pure orchestration over 4K.1/4K.2/4K.3/annual state — zero tax recomputation.',
  })
  @ApiResponse({ status: 200, description: 'Unified action center page' })
  @ApiResponse({ status: 401, description: 'Unauthenticated' })
  async getTaxComplianceActionCenter(
    @Query(new ZodValidationPipe(TaxComplianceActionCenterQuerySchema))
    query: TaxComplianceActionCenterQueryDto,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.getTaxComplianceActionCenterUseCase.execute({
      taxSubjectId: principal.userId,
      calendarYear: query.calendarYear,
      month: query.month,
      status: query.status,
      priority: query.priority,
      kind: query.kind,
      limit: query.limit,
      offset: query.offset,
    });
    res.setHeader('Cache-Control', 'private, no-store');
    return {
      data: result.items,
      meta: {
        summary: result.summary,
        centerFingerprint: result.centerFingerprint,
        generatedAt: result.generatedAt,
        totalCount: result.totalCount,
        limit: result.limit,
        offset: result.offset,
      },
    };
  }

  @Get('compliance/calendar')
  @ApiOperation({
    summary:
      'Get the fiscal calendar projection over authoritative dates only (due dates, reminder triggers, snoozes). Ranges are bounded to 24 months.',
  })
  @ApiResponse({ status: 200, description: 'Calendar events in range' })
  @ApiResponse({ status: 400, description: 'Invalid range' })
  @ApiResponse({ status: 401, description: 'Unauthenticated' })
  async getTaxComplianceCalendar(
    @Query(new ZodValidationPipe(TaxComplianceCalendarQuerySchema))
    query: TaxComplianceCalendarQueryDto,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.getTaxComplianceCalendarUseCase.execute({
      taxSubjectId: principal.userId,
      calendarYear: query.calendarYear,
      from: query.from,
      to: query.to,
      eventType: query.eventType,
      status: query.status,
    });
    res.setHeader('Cache-Control', 'private, no-store');
    return {
      data: result.events,
      meta: { from: result.from, to: result.to, totalCount: result.totalCount },
    };
  }

  @Get('compliance/period-close/readiness')
  @ApiOperation({
    summary:
      'Assess operational period-close readiness for a month or year: derived checklist, unresolved items, source fingerprint and staleness vs preserved close history. Pure orchestration over 4K.1/4K.2/4K.3/4K.4/annual state — zero tax recomputation.',
  })
  @ApiResponse({ status: 200, description: 'Close readiness assessment' })
  @ApiResponse({ status: 400, description: 'Invalid scope/period' })
  @ApiResponse({ status: 401, description: 'Unauthenticated' })
  async getPeriodCloseReadiness(
    @Query(new ZodValidationPipe(PeriodCloseReadinessQuerySchema))
    query: PeriodCloseReadinessQueryDto,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Res({ passthrough: true }) res: Response,
  ) {
    const snapshot = await this.getPeriodCloseReadinessUseCase.executeSnapshot({
      taxSubjectId: principal.userId,
      scope: query.scope,
      calendarYear: query.calendarYear,
      month: query.month,
      exercise: query.exercise,
    });
    res.setHeader('Cache-Control', 'private, no-store');
    return {
      data: snapshot.readiness,
      meta: {
        binderFingerprint: snapshot.binder.binderFingerprint,
        totalCloseCount: snapshot.totalCloseCount,
      },
    };
  }

  @Post('compliance/period-close')
  @ApiOperation({
    summary:
      'Record an operational period close (CLEAN only, when readiness allows). Semantically idempotent: repeated identical closes return the canonical revision. Operational support only — never legal settlement or Receita acceptance.',
  })
  @ApiResponse({ status: 201, description: 'Period closed' })
  @ApiResponse({ status: 200, description: 'Identical close already recorded (idempotent)' })
  @ApiResponse({ status: 400, description: 'Invalid scope/period' })
  @ApiResponse({ status: 401, description: 'Unauthenticated' })
  @ApiResponse({ status: 422, description: 'Period not ready for clean close' })
  async closeCompliancePeriod(
    @Body(new ZodValidationPipe(PeriodCloseBodySchema))
    body: PeriodCloseBodyDto,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.closeCompliancePeriodUseCase.execute({
      taxSubjectId: principal.userId,
      scope: body.scope,
      calendarYear: body.calendarYear,
      month: body.month,
      exercise: body.exercise,
    });
    res.setHeader('Cache-Control', 'private, no-store');
    res.status(result.created ? 201 : 200);
    return { data: result.record, meta: { created: result.created, readiness: result.readiness } };
  }

  @Post('compliance/period-close/:id/reopen')
  @ApiOperation({
    summary:
      'Reopen a closed period with an explicit reason. Appends a REOPENED revision; prior CLOSED history is preserved, never mutated.',
  })
  @ApiParam({ name: 'id', description: 'Close record id (UUID)' })
  @ApiResponse({ status: 201, description: 'Period reopened' })
  @ApiResponse({ status: 400, description: 'Invalid reason' })
  @ApiResponse({ status: 401, description: 'Unauthenticated' })
  @ApiResponse({ status: 404, description: 'Close record not found (anti-enumeration)' })
  @ApiResponse({ status: 422, description: 'Record is not the latest CLOSED revision' })
  async reopenCompliancePeriod(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(PeriodCloseReopenBodySchema))
    body: PeriodCloseReopenBodyDto,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.reopenCompliancePeriodUseCase.execute({
      taxSubjectId: principal.userId,
      closeId: id,
      reason: body.reason,
    });
    res.setHeader('Cache-Control', 'private, no-store');
    res.status(result.created ? 201 : 200);
    return { data: result.record, meta: { created: result.created } };
  }

  @Get('compliance/period-close/history')
  @ApiOperation({
    summary:
      'List preserved period-close history (CLOSED/REOPENED revisions). Deterministic order: scope ASC, period DESC, revision DESC.',
  })
  @ApiResponse({ status: 200, description: 'Close history page' })
  @ApiResponse({ status: 401, description: 'Unauthenticated' })
  async listPeriodCloseHistory(
    @Query(new ZodValidationPipe(PeriodCloseHistoryQuerySchema))
    query: PeriodCloseHistoryQueryDto,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.listPeriodCloseHistoryUseCase.execute({
      taxSubjectId: principal.userId,
      scope: query.scope,
      period: query.period,
      limit: query.limit,
      offset: query.offset,
    });
    res.setHeader('Cache-Control', 'private, no-store');
    return {
      data: result.entries,
      meta: { totalCount: result.totalCount, limit: result.limit, offset: result.offset },
    };
  }

  @Get('compliance/period-close/binder')
  @ApiOperation({
    summary:
      'Get the current human-readable evidence binder for a period: readiness, obligations, action center, payment support/evidence, reminders, unresolved items, source metadata, disclaimers and audit fingerprint.',
  })
  @ApiResponse({ status: 200, description: 'Evidence binder' })
  @ApiResponse({ status: 400, description: 'Invalid scope/period' })
  @ApiResponse({ status: 401, description: 'Unauthenticated' })
  async getPeriodCloseBinder(
    @Query(new ZodValidationPipe(PeriodCloseReadinessQuerySchema))
    query: PeriodCloseReadinessQueryDto,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Res({ passthrough: true }) res: Response,
  ) {
    const snapshot = await this.getPeriodCloseReadinessUseCase.executeSnapshot({
      taxSubjectId: principal.userId,
      scope: query.scope,
      calendarYear: query.calendarYear,
      month: query.month,
      exercise: query.exercise,
    });
    res.setHeader('Cache-Control', 'private, no-store');
    return { data: snapshot.binder };
  }

  @Get('compliance/period-close/binder/export')
  @ApiOperation({
    summary:
      'Export the evidence binder as a downloadable support document (CSV default, or JSON). SUPPORT ONLY — never a Receita file, DARF, payment proof or clearance certificate.',
  })
  @ApiResponse({ status: 200, description: 'Downloadable support document (CSV or JSON)' })
  @ApiResponse({ status: 400, description: 'Invalid scope/period/format' })
  @ApiResponse({ status: 401, description: 'Unauthenticated' })
  async exportPeriodCloseBinder(
    @Query(new ZodValidationPipe(PeriodCloseExportQuerySchema))
    query: PeriodCloseExportQueryDto,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Res({ passthrough: true }) res: Response,
  ): Promise<string> {
    const result = await this.exportPeriodCloseBinderUseCase.execute({
      taxSubjectId: principal.userId,
      scope: query.scope,
      calendarYear: query.calendarYear,
      month: query.month,
      exercise: query.exercise,
      format: query.format,
    });
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Pragma', 'no-cache');
    return result.body;
  }

  @Post('compliance/:obligationKey/actions')
  @ApiOperation({
    summary:
      'Record a user compliance action (e.g. completion, dismissal, acknowledgment) for an obligation without mutating tax calculations. Anti-enumeration 404 for foreign obligation keys.',
  })
  @ApiParam({ name: 'obligationKey', description: 'Deterministic canonical obligation key' })
  @ApiResponse({ status: 201, description: 'User action recorded' })
  @ApiResponse({ status: 400, description: 'Invalid action payload' })
  @ApiResponse({ status: 401, description: 'Unauthenticated' })
  @ApiResponse({ status: 404, description: 'Obligation not found (anti-enumeration)' })
  async recordTaxComplianceAction(
    @Param(new ZodValidationPipe(TaxComplianceActionParamSchema))
    params: TaxComplianceActionParamDto,
    @Body(new ZodValidationPipe(RecordTaxComplianceActionBodySchema))
    body: RecordTaxComplianceActionBodyDto,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    const result = await this.recordTaxComplianceActionUseCase.execute({
      taxSubjectId: principal.userId,
      obligationKey: params.obligationKey,
      actionType: body.actionType,
      sourceFingerprint: body.sourceFingerprint,
      note: body.note,
      metadata: body.metadata,
    });
    return { data: result.record };
  }

  @Get('compliance/:obligationKey/payment-support')
  @ApiOperation({
    summary:
      'Get structured DARF payment support for an obligation. Never recomputes tax. Anti-enumeration 404 for foreign obligation keys.',
  })
  @ApiParam({ name: 'obligationKey', description: 'Deterministic canonical obligation key' })
  @ApiResponse({ status: 200, description: 'Payment support projection' })
  @ApiResponse({ status: 401, description: 'Unauthenticated' })
  @ApiResponse({
    status: 404,
    description: 'Obligation not found or not eligible (anti-enumeration)',
  })
  async getTaxPaymentSupport(
    @Param(new ZodValidationPipe(TaxComplianceActionParamSchema))
    params: TaxComplianceActionParamDto,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ data: TaxPaymentSupport }> {
    const data = await this.getTaxPaymentSupportUseCase.execute({
      taxSubjectId: principal.userId,
      obligationKey: params.obligationKey,
    });
    res.setHeader('Cache-Control', 'private, no-store');
    return { data };
  }

  @Get('compliance/:obligationKey/payment-support/export')
  @ApiOperation({
    summary:
      'Export structured DARF payment support in JSON or CSV format. Formula injection protected. Anti-enumeration 404.',
  })
  @ApiParam({ name: 'obligationKey', description: 'Deterministic canonical obligation key' })
  @ApiResponse({ status: 200, description: 'Export content in chosen format' })
  @ApiResponse({ status: 400, description: 'Invalid format query parameter' })
  @ApiResponse({ status: 401, description: 'Unauthenticated' })
  @ApiResponse({
    status: 404,
    description: 'Obligation not found or not eligible (anti-enumeration)',
  })
  async exportTaxPaymentSupport(
    @Param(new ZodValidationPipe(TaxComplianceActionParamSchema))
    params: TaxComplianceActionParamDto,
    @Query(new ZodValidationPipe(PaymentSupportExportQuerySchema))
    query: PaymentSupportExportQueryDto,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Res({ passthrough: true }) res: Response,
  ): Promise<string> {
    const data = await this.getTaxPaymentSupportUseCase.execute({
      taxSubjectId: principal.userId,
      obligationKey: params.obligationKey,
    });

    const format = query.format ?? 'json';
    const safeKey = params.obligationKey.replace(/[^a-zA-Z0-9_-]/g, '_');
    const ext = format === 'csv' ? 'csv' : 'json';
    const filename = `atlas-darf-apoio-${safeKey}.${ext}`;

    const body =
      format === 'csv'
        ? exportTaxPaymentSupportToCsv(data)
        : serializeTaxPaymentSupportToJson(data);

    res.setHeader(
      'Content-Type',
      format === 'csv' ? 'text/csv; charset=utf-8' : 'application/json; charset=utf-8',
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Pragma', 'no-cache');
    return body;
  }

  @Post('compliance/:obligationKey/payment-evidence')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary:
      'Record user-reported external payment evidence metadata for an obligation. Never verified by government. Anti-enumeration 404.',
  })
  @ApiParam({ name: 'obligationKey', description: 'Deterministic canonical obligation key' })
  @ApiResponse({ status: 201, description: 'Payment evidence recorded' })
  @ApiResponse({ status: 400, description: 'Invalid payment evidence payload' })
  @ApiResponse({ status: 401, description: 'Unauthenticated' })
  @ApiResponse({
    status: 404,
    description: 'Obligation not found or not eligible (anti-enumeration)',
  })
  async recordTaxPaymentEvidence(
    @Param(new ZodValidationPipe(TaxComplianceActionParamSchema))
    params: TaxComplianceActionParamDto,
    @Body(new ZodValidationPipe(RecordTaxPaymentEvidenceBodySchema))
    body: RecordTaxPaymentEvidenceBodyDto,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ data: TaxPaymentEvidenceRecord }> {
    const result = await this.recordTaxPaymentEvidenceUseCase.execute({
      taxSubjectId: principal.userId,
      obligationKey: params.obligationKey,
      paymentDate: body.paymentDate,
      amountReported: body.amountReported,
      revenueCodeReported: body.revenueCodeReported,
      referencePeriod: body.referencePeriod,
      externalReference: body.externalReference,
      note: body.note,
    });
    res.setHeader('Cache-Control', 'private, no-store');
    return { data: result.record };
  }

  @Get('compliance/:obligationKey/payment-evidence')
  @ApiOperation({
    summary:
      'List append-only user-reported payment evidence history for an obligation. Anti-enumeration 404.',
  })
  @ApiParam({ name: 'obligationKey', description: 'Deterministic canonical obligation key' })
  @ApiResponse({
    status: 200,
    description: 'List of payment evidence records in descending revision order',
  })
  @ApiResponse({ status: 401, description: 'Unauthenticated' })
  @ApiResponse({ status: 404, description: 'Obligation not found (anti-enumeration)' })
  async listTaxPaymentEvidence(
    @Param(new ZodValidationPipe(TaxComplianceActionParamSchema))
    params: TaxComplianceActionParamDto,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ data: readonly TaxPaymentEvidenceRecord[] }> {
    const data = await this.listTaxPaymentEvidenceUseCase.execute({
      taxSubjectId: principal.userId,
      obligationKey: params.obligationKey,
    });
    res.setHeader('Cache-Control', 'private, no-store');
    return { data };
  }

  // ---------------------------------------------------------------------------
  // APP-21F: Asset Fiscal Identity Overrides & Completeness Endpoints
  // ---------------------------------------------------------------------------

  @Get('assets/:assetId/fiscal-identities')
  @ApiOperation({
    summary: 'List effective and user fiscal identities for an asset.',
  })
  @ApiParam({ name: 'assetId', description: 'UUID of the asset' })
  @ApiResponse({ status: 200, description: 'List of fiscal identities' })
  @ApiResponse({ status: 401, description: 'Unauthenticated' })
  @ApiResponse({ status: 404, description: 'Asset not found' })
  async listAssetFiscalIdentities(
    @Param('assetId', UUIDParamPipe) assetId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    const identities = await this.manageAssetFiscalOverrideUseCase.listIdentitiesForAsset(
      assetId,
      principal.userId,
    );
    return { data: identities };
  }

  @Put('assets/:assetId/fiscal-identities/:role')
  @ApiOperation({
    summary: 'Save or update a confirmed user override for an asset fiscal role.',
  })
  @ApiParam({ name: 'assetId', description: 'UUID of the asset' })
  @ApiParam({ name: 'role', description: 'Fiscal entity role to override' })
  @ApiResponse({ status: 200, description: 'Fiscal identity saved' })
  @ApiResponse({ status: 400, description: 'Invalid CNPJ or role' })
  @ApiResponse({ status: 401, description: 'Unauthenticated' })
  @ApiResponse({ status: 404, description: 'Asset not found' })
  async saveAssetFiscalOverride(
    @Param('assetId', UUIDParamPipe) assetId: string,
    @Param('role', new ZodValidationPipe(FiscalEntityRoleParamSchema)) role: FiscalEntityRoleParam,
    @Body(new ZodValidationPipe(SaveAssetFiscalOverrideBodySchema)) body: SaveAssetFiscalOverrideBody,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    const identity = await this.manageAssetFiscalOverrideUseCase.saveOverride({
      assetId,
      entityRole: role,
      taxId: body.taxId,
      legalName: body.legalName,
      userId: principal.userId,
      isConfirmed: body.isConfirmed,
    });
    return { data: identity };
  }

  @Post('assets/:assetId/fiscal-identities/:role/revoke')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Revoke user override and fallback to canonical data.',
  })
  @ApiParam({ name: 'assetId', description: 'UUID of the asset' })
  @ApiParam({ name: 'role', description: 'Fiscal entity role to revoke' })
  @ApiResponse({ status: 200, description: 'Override revoked' })
  @ApiResponse({ status: 401, description: 'Unauthenticated' })
  @ApiResponse({ status: 404, description: 'Asset not found' })
  async revokeAssetFiscalOverride(
    @Param('assetId', UUIDParamPipe) assetId: string,
    @Param('role', new ZodValidationPipe(FiscalEntityRoleParamSchema)) role: FiscalEntityRoleParam,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    const revoked = await this.manageAssetFiscalOverrideUseCase.revokeOverride(
      assetId,
      role,
      principal.userId,
    );
    return { data: { revoked } };
  }
}
