import { apiClient } from '../../lib/api';
import { classifyPreviewError, shortId, traceClientEvent } from '../../lib/client-trace';
import type {
  PortfolioDto,
  PortfolioValuationResponse,
  PortfolioAllocationResponse,
  PortfolioPerformanceResponse,
  ForeignPortfolioPerformanceResponse,
  PortfolioHistoryResponse,
  IngestionReceiptDto,
} from './types';
import type {
  RawEvidenceGapsResponse,
  RawPerformanceSeriesData,
  RawTransferEvidenceResponse,
  RawTransferCostPreview,
} from '@atlas/ui';

export interface DocumentaryEvidenceReviewDto {
  eventId: string;
  newStatus: string;
  reason: string;
  fieldCoverage: Record<string, string> | null;
  conflictDetected: boolean;
  reviewedAt: string;
  reviewerPrincipalId: string;
}

export interface DocumentaryEvidenceArtifactDto {
  id: string;
  eventId: string;
  documentType: string;
  originalFilename: string;
  mimeType: string;
  fileSize: string;
  contentHash: string;
  contentHashShort: string;
  documentDate: string | null;
  institution: string | null;
  sourceDescription: string | null;
  notes: string | null;
  uploadedAt: string;
  uploadedBy: string;
  fileAvailable: boolean;
  reviews: DocumentaryEvidenceReviewDto[];
}

export interface DocumentaryEvidenceReadModel {
  gapId: string;
  portfolioId: string;
  assetId: string;
  reconstructionEventId: string | null;
  originEvidenceStrength: string;
  currentEvidenceStrength: string;
  state: string;
  primaryDocumentAccepted: boolean;
  hasConflict: boolean;
  coverage: Record<string, string>;
  policyVersion: string;
  artifacts: DocumentaryEvidenceArtifactDto[];
}

export interface TransferCostReconstructionReceipt {
  reconstructionEventId: string;
  sourceTransferId: string;
  assetId: string;
  ticker: string;
  appliedCost: string;
  appliedUnitCost: string;
  appliedAcquisitionDate: string;
  currency: string;
  evidenceStrength: string;
  documentaryStatus: string;
  policyVersion: string;
  recordedAt: string;
  actorPrincipalId: string;
  duplicate: boolean;
  affectedConfidence: {
    costCalculation: string;
    costBasisBasis: string;
    documentary: string;
    taxEvidence: string;
    twr: string;
    transferCostComponent: string;
  };
  fiscalReviewRequired: boolean;
  automaticTaxRewrite: boolean;
  primaryDocumentPending: boolean;
}

export const portfolioApi = {
  async listPortfolios(): Promise<PortfolioDto[]> {
    const res = await apiClient.get<{ data: PortfolioDto[] }>('/api/v1/portfolios');
    return res.data ?? [];
  },

  async getValuation(portfolioId: string): Promise<PortfolioValuationResponse> {
    return apiClient.get<PortfolioValuationResponse>(`/api/v1/portfolios/${portfolioId}/valuation`);
  },

  async getAllocation(portfolioId: string): Promise<PortfolioAllocationResponse> {
    return apiClient.get<PortfolioAllocationResponse>(`/api/v1/portfolios/${portfolioId}/allocation`);
  },

  async exportPositionsExcel(
    portfolioId: string,
    range?: { fromDate?: string; toDate?: string }
  ): Promise<Blob> {
    const params = new URLSearchParams();
    if (range?.fromDate) params.set('fromDate', range.fromDate);
    if (range?.toDate) params.set('toDate', range.toDate);
    const query = params.toString() ? `?${params.toString()}` : '';

    return apiClient.get<Blob>(`/api/v1/portfolios/${portfolioId}/export/excel${query}`, {
      headers: {
        Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      },
    });
  },

  async getInceptionDate(
    portfolioId: string
  ): Promise<{ data: { inceptionDate: string | null } }> {
    return apiClient.get<{ data: { inceptionDate: string | null } }>(
      `/api/v1/portfolios/${portfolioId}/performance/inception-date`
    );
  },

  async getPerformance(
    portfolioId: string,
    startDate: string,
    endDate: string,
    benchmark?: string
  ): Promise<PortfolioPerformanceResponse> {
    const bQuery = benchmark ? `&benchmark=${benchmark}` : '';
    return apiClient.get<PortfolioPerformanceResponse>(
      `/api/v1/portfolios/${portfolioId}/performance?startDate=${startDate}&endDate=${endDate}${bQuery}`
    );
  },

  async getForeignPerformance(
    portfolioId: string,
    currency?: string
  ): Promise<ForeignPortfolioPerformanceResponse> {
    const cQuery = currency ? `?currency=${currency}` : '';
    return apiClient.get<ForeignPortfolioPerformanceResponse>(
      `/api/v1/portfolios/${portfolioId}/foreign-performance${cQuery}`
    );
  },

  async getForeignPerformanceHistory(
    portfolioId: string,
    params: {
      period?: import('./types').ForeignPerformancePeriodType;
      from?: string;
      to?: string;
      currency?: string;
    } = {}
  ): Promise<import('./types').ForeignPortfolioPerformanceHistoryResponse> {
    const q = new URLSearchParams();
    if (params.period) q.set('period', params.period);
    if (params.from) q.set('from', params.from);
    if (params.to) q.set('to', params.to);
    if (params.currency) q.set('currency', params.currency);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return apiClient.get<import('./types').ForeignPortfolioPerformanceHistoryResponse>(
      `/api/v1/portfolios/${portfolioId}/foreign-performance/history${qs}`
    );
  },

  async getPerformanceSeries(
    portfolioId: string,
    startDate: string,
    endDate: string,
    benchmark?: string
  ): Promise<{ data: RawPerformanceSeriesData }> {
    const bQuery = benchmark ? `&benchmark=${benchmark}` : '';
    return apiClient.get<{ data: RawPerformanceSeriesData }>(
      `/api/v1/portfolios/${portfolioId}/performance/series?startDate=${startDate}&endDate=${endDate}${bQuery}`
    );
  },

  async getPerformanceEvidenceGaps(
    portfolioId: string
  ): Promise<{ data: RawEvidenceGapsResponse }> {
    return apiClient.get<{ data: RawEvidenceGapsResponse }>(
      `/api/v1/portfolios/${portfolioId}/performance/evidence-gaps`
    );
  },

  async getTransferEvidence(
    portfolioId: string
  ): Promise<{ data: RawTransferEvidenceResponse }> {
    return apiClient.get<{ data: RawTransferEvidenceResponse }>(
      `/api/v1/portfolios/${portfolioId}/performance/transfer-evidence`
    );
  },

  async previewTransferCost(
    portfolioId: string,
    gapId: string,
    traceId?: string
  ): Promise<{ data: RawTransferCostPreview }> {
    const startedAt = Date.now();
    const route = '/portfolios/:portfolioId/performance/transfer-evidence/:gapId/preview';
    traceClientEvent('PREVIEW_API_CALL_STARTED', {
      traceId,
      fields: {
        authenticated: true,
        method: 'POST',
        route,
        portfolio: shortId(portfolioId),
        gap: shortId(gapId),
      },
    });
    traceClientEvent('PREVIEW_HTTP_REQUEST_DISPATCHED', {
      traceId,
      fields: { method: 'POST', route, gap: shortId(gapId) },
    });
    try {
      const response = await apiClient.post<{ data: RawTransferCostPreview }>(
        `/api/v1/portfolios/${portfolioId}/performance/transfer-evidence/${encodeURIComponent(
          gapId
        )}/preview`,
        {}
      );
      traceClientEvent('PREVIEW_HTTP_RESPONSE_RECEIVED', {
        traceId,
        fields: { status: 200, durationMs: Date.now() - startedAt },
      });
      return response;
    } catch (error: unknown) {
      const statusCode = (error as { statusCode?: unknown })?.statusCode;
      traceClientEvent('PREVIEW_HTTP_ERROR', {
        traceId,
        fields: {
          category: classifyPreviewError(error),
          status: typeof statusCode === 'number' ? statusCode : 'none',
          durationMs: Date.now() - startedAt,
        },
      });
      throw error;
    }
  },

  async confirmTransferCost(
    portfolioId: string,
    gapId: string,
    body: {
      expectedLedgerFingerprint: string;
      expectedEvidenceFingerprint: string;
      acknowledgement: true;
      acknowledgementKey: string;
      policyVersion: string;
    }
  ): Promise<{ data: TransferCostReconstructionReceipt }> {
    return apiClient.post<{ data: TransferCostReconstructionReceipt }>(
      `/api/v1/portfolios/${portfolioId}/performance/transfer-evidence/${encodeURIComponent(
        gapId
      )}/confirm`,
      body
    );
  },

  async getDocumentaryEvidence(
    portfolioId: string,
    gapId: string
  ): Promise<{ data: DocumentaryEvidenceReadModel }> {
    return apiClient.get<{ data: DocumentaryEvidenceReadModel }>(
      `/api/v1/portfolios/${portfolioId}/documentary-evidence?gapId=${encodeURIComponent(gapId)}`
    );
  },

  async uploadDocumentaryEvidence(
    portfolioId: string,
    body: {
      reconstructionEventId: string;
      documentType: string;
      originalFilename: string;
      mimeType: string;
      contentBase64: string;
      documentDate?: string | null;
      institution?: string | null;
      notes?: string | null;
      sourceDescription?: string | null;
    }
  ): Promise<{ data: DocumentaryEvidenceReadModel }> {
    return apiClient.post<{ data: DocumentaryEvidenceReadModel }>(
      `/api/v1/portfolios/${portfolioId}/documentary-evidence`,
      body
    );
  },

  async reviewDocumentaryEvidence(
    portfolioId: string,
    artifactId: string,
    body: {
      action: 'ACCEPT_AS_PRIMARY' | 'ACCEPT_AS_SUPPORTING' | 'REJECT';
      reason: string;
      fieldCoverage: Record<string, string>;
      notes?: string | null;
    }
  ): Promise<{ data: DocumentaryEvidenceReadModel }> {
    return apiClient.post<{ data: DocumentaryEvidenceReadModel }>(
      `/api/v1/portfolios/${portfolioId}/documentary-evidence/${artifactId}/review`,
      body
    );
  },

  async getHistory(
    portfolioId: string,
    limit = 50
  ): Promise<PortfolioHistoryResponse> {
    return apiClient.get<PortfolioHistoryResponse>(
      `/api/v1/portfolios/${portfolioId}/history?limit=${limit}`
    );
  },

  async updateMarketData(portfolioId: string): Promise<IngestionReceiptDto> {
    const res = await apiClient.post<{ data: IngestionReceiptDto }>(
      `/api/v1/portfolios/${portfolioId}/market-data/update`,
      {}
    );
    return res.data;
  },

  async getOpportunityRadar(
    portfolioId: string,
    strategy?: string,
  ): Promise<{ data: import('./types').OpportunityRadarResponseDto }> {
    const query = strategy ? `?strategy=${encodeURIComponent(strategy)}` : '';
    return apiClient.get<{ data: import('./types').OpportunityRadarResponseDto }>(
      `/api/v1/portfolios/${portfolioId}/opportunity-radar${query}`
    );
  },

  async refreshOpportunityRadar(
    portfolioId: string,
    strategy?: string,
  ): Promise<{ data: import('./types').OpportunityRadarResponseDto }> {
    const query = strategy ? `?strategy=${encodeURIComponent(strategy)}` : '';
    return apiClient.post<{ data: import('./types').OpportunityRadarResponseDto }>(
      `/api/v1/portfolios/${portfolioId}/opportunity-radar/refresh${query}`,
      {}
    );
  },

  async getDecisionBrief(
    portfolioId: string,
    options?: { contributionAmount?: string; refresh?: boolean },
  ): Promise<{ data: import('./types').PortfolioDailyDecisionBriefDto }> {
    const params = new URLSearchParams();
    if (options?.contributionAmount) {
      params.set('contributionAmount', options.contributionAmount);
    }
    if (options?.refresh) {
      params.set('refresh', 'true');
    }
    const qs = params.toString();
    return apiClient.get<{ data: import('./types').PortfolioDailyDecisionBriefDto }>(
      `/api/v1/portfolios/${portfolioId}/decision-brief${qs ? `?${qs}` : ''}`
    );
  },

  async simulateContribution(
    portfolioId: string,
    params: { amount: string; currency?: string; refresh?: boolean },
  ): Promise<{ data: import('./types').ContributionAllocationSimulationDto }> {
    return apiClient.post<{ data: import('./types').ContributionAllocationSimulationDto }>(
      `/api/v1/portfolios/${portfolioId}/decision-brief/simulate`,
      params,
    );
  },

  async compareContributionScenarios(
    portfolioId: string,
    params: { amount: string; currency?: string; refresh?: boolean },
  ): Promise<{ data: import('./types').ContributionScenarioComparisonDto }> {
    return apiClient.post<{ data: import('./types').ContributionScenarioComparisonDto }>(
      `/api/v1/portfolios/${portfolioId}/decision-brief/scenarios`,
      params,
    );
  },

  async projectPortfolio(
    portfolioId: string,
    params: { amount: string; currency?: string; refresh?: boolean },
  ): Promise<{ data: import('./types').ProjectedPortfolioAfterContributionDto }> {
    return apiClient.post<{ data: import('./types').ProjectedPortfolioAfterContributionDto }>(
      `/api/v1/portfolios/${portfolioId}/decision-brief/projection`,
      params,
    );
  },

  async projectScenarios(
    portfolioId: string,
    params: { amount: string; currency?: string; refresh?: boolean },
  ): Promise<{ data: import('./types').ProjectedPortfolioScenarioComparisonDto }> {
    return apiClient.post<{ data: import('./types').ProjectedPortfolioScenarioComparisonDto }>(
      `/api/v1/portfolios/${portfolioId}/decision-brief/project-scenarios`,
      params,
    );
  },

  async getContributionProgress(
    portfolioId: string,
    options?: { planId?: string; period?: string; contributionAmount?: string; refresh?: boolean },
  ): Promise<{ data: import('./types').ContributionPlanProgressDto }> {
    const params = new URLSearchParams();
    if (options?.planId) {
      params.set('planId', options.planId);
    }
    if (options?.period) {
      params.set('period', options.period);
    }
    if (options?.contributionAmount) {
      params.set('contributionAmount', options.contributionAmount);
    }
    if (options?.refresh) {
      params.set('refresh', 'true');
    }
    const qs = params.toString();
    return apiClient.get<{ data: import('./types').ContributionPlanProgressDto }>(
      `/api/v1/portfolios/${portfolioId}/decision-brief/contribution-progress${qs ? `?${qs}` : ''}`,
    );
  },

  async getContributionPlanReview(
    portfolioId: string,
    planId: string,
  ): Promise<{ data: import('./types').ContributionPlanMonthlyReviewDto }> {
    return apiClient.get<{ data: import('./types').ContributionPlanMonthlyReviewDto }>(
      `/api/v1/portfolios/${portfolioId}/contribution-plans/${planId}/review`,
    );
  },

  async completeContributionPlan(
    portfolioId: string,
    planId: string,
    body?: { acknowledgePendingCandidates?: boolean; acknowledgeEarlyClose?: boolean },
  ): Promise<{ data: { plan: unknown; reviewSummary: import('./types').ContributionPlanMonthlyReviewDto } }> {
    return apiClient.post<{ data: { plan: unknown; reviewSummary: import('./types').ContributionPlanMonthlyReviewDto } }>(
      `/api/v1/portfolios/${portfolioId}/contribution-plans/${planId}/complete`,
      body ?? {},
    );
  },

  async getMonthlyPortfolioProgress(
    portfolioId: string,
    options?: { from?: string; to?: string },
  ): Promise<{ data: import('./types').PortfolioMonthlyProgressTimelineDto }> {
    const params = new URLSearchParams();
    if (options?.from) {
      params.set('from', options.from);
    }
    if (options?.to) {
      params.set('to', options.to);
    }
    const qs = params.toString();
    return apiClient.get<{ data: import('./types').PortfolioMonthlyProgressTimelineDto }>(
      `/api/v1/portfolios/${portfolioId}/monthly-progress${qs ? `?${qs}` : ''}`,
    );
  },

  async getHistoricalContributionInsights(
    portfolioId: string,
    options?: { from?: string; to?: string },
  ): Promise<{ data: import('./types').HistoricalContributionInsightsDto }> {
    const params = new URLSearchParams();
    if (options?.from) {
      params.set('from', options.from);
    }
    if (options?.to) {
      params.set('to', options.to);
    }
    const qs = params.toString();
    return apiClient.get<{ data: import('./types').HistoricalContributionInsightsDto }>(
      `/api/v1/portfolios/${portfolioId}/contribution-insights${qs ? `?${qs}` : ''}`,
    );
  },

  async getPortfolioNews(
    portfolioId: string,
    options?: { refresh?: boolean },
  ): Promise<{ data: import('./types').PortfolioNewsInboxResponseDto }> {
    const query = options?.refresh ? '?refresh=true' : '';
    return apiClient.get<{ data: import('./types').PortfolioNewsInboxResponseDto }>(
      `/api/v1/portfolios/${portfolioId}/opportunity-radar/news${query}`
    );
  },

  async refreshPortfolioNews(
    portfolioId: string,
  ): Promise<{ data: import('./types').PortfolioNewsInboxResponseDto }> {
    return apiClient.post<{ data: import('./types').PortfolioNewsInboxResponseDto }>(
      `/api/v1/portfolios/${portfolioId}/opportunity-radar/news/refresh`,
      {}
    );
  },

  async markPortfolioNewsSeen(
    portfolioId: string,
    payload: { canonicalEventIds?: string[]; markAllNew?: boolean },
  ): Promise<{ data: { updatedCount: number; updatedIds: string[]; seenAt: string } }> {
    return apiClient.post<{ data: { updatedCount: number; updatedIds: string[]; seenAt: string } }>(
      `/api/v1/portfolios/${portfolioId}/opportunity-radar/news/seen`,
      payload
    );
  },

  async claimPortfolioNewsAlerts(
    portfolioId: string,
    items: Array<{ canonicalEventId: string; eventVersionFingerprint: string }>,
  ): Promise<{ data: { claimed: Array<{ canonicalEventId: string; eventVersionFingerprint: string }>; skippedCount: number } }> {
    return apiClient.post(
      `/api/v1/portfolios/${portfolioId}/opportunity-radar/news/alerts/claim`,
      { items }
    );
  },

  async confirmPortfolioNewsAlertsDelivered(
    portfolioId: string,
    payload:
      | Array<import('./types').PortfolioNewsAlertAuditItemDto>
      | {
          items: Array<import('./types').PortfolioNewsAlertAuditItemDto>;
          alertAttemptId?: string;
          notificationId?: string | null;
        },
  ): Promise<{
    data: {
      confirmedCount: number;
      historyInsertedCount?: number;
      duplicateSkippedCount?: number;
      deliveredAt: string;
    };
  }> {
    const body = Array.isArray(payload) ? { items: payload } : payload;
    return apiClient.post(
      `/api/v1/portfolios/${portfolioId}/opportunity-radar/news/alerts/confirm`,
      body
    );
  },

  async releasePortfolioNewsAlertsClaim(
    portfolioId: string,
    payload:
      | Array<import('./types').PortfolioNewsAlertAuditItemDto>
      | {
          items: Array<import('./types').PortfolioNewsAlertAuditItemDto>;
          deliveryStatus?: Exclude<import('./types').PortfolioNewsAlertHistoryStatusDto, 'DELIVERED'>;
          failureReason?: string | null;
          attemptedAt?: string;
          alertAttemptId?: string;
          recordHistory?: boolean;
        },
  ): Promise<{ data: { releasedCount: number; historyInsertedCount?: number } }> {
    const body = Array.isArray(payload) ? { items: payload } : payload;
    return apiClient.post(
      `/api/v1/portfolios/${portfolioId}/opportunity-radar/news/alerts/release`,
      body
    );
  },

  async getPortfolioNewsAlertHistory(
    portfolioId: string,
    params?: {
      limit?: number;
      cursor?: string;
      status?: import('./types').PortfolioNewsAlertHistoryStatusDto;
      ticker?: string;
      materiality?: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'ROUTINE';
      alertType?: import('./types').PortfolioNewsAlertTypeDto;
      from?: string;
      to?: string;
    },
  ): Promise<{ data: import('./types').PortfolioNewsAlertHistoryResponseDto }> {
    const search = new URLSearchParams();
    if (params?.limit) search.set('limit', String(params.limit));
    if (params?.cursor) search.set('cursor', params.cursor);
    if (params?.status) search.set('status', params.status);
    if (params?.ticker) search.set('ticker', params.ticker.trim().toUpperCase());
    if (params?.materiality) search.set('materiality', params.materiality);
    if (params?.alertType) search.set('alertType', params.alertType);
    if (params?.from) search.set('from', params.from);
    if (params?.to) search.set('to', params.to);
    const qs = search.toString();
    return apiClient.get(
      `/api/v1/portfolios/${portfolioId}/opportunity-radar/news/alerts/history${qs ? `?${qs}` : ''}`
    );
  },

  async suppressPortfolioNewsAlertsBaseline(
    portfolioId: string,
    items: Array<{ canonicalEventId: string; eventVersionFingerprint: string }>,
  ): Promise<{ data: { suppressedCount: number; recordedAt: string } }> {
    return apiClient.post(
      `/api/v1/portfolios/${portfolioId}/opportunity-radar/news/alerts/suppress`,
      { items }
    );
  },
};
