/**
 * APP-23C-R2A — Avenue Real Import Preparation Test Suite.
 *
 * Verifies:
 * 1. Account resolution: synthetic Avenue account matches correctly; multiple accounts return AMBIGUOUS.
 * 2. Security resolution: STNE on NASDAQ resolves; wrong exchange does not silently resolve.
 * 3. Trade confirmation metadata extraction: CUSIP, Trade#, settlement date, principal, fees, net amount.
 * 4. Classification gates: transitions to READY only when account + asset + exchange are proven.
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  parseAvenueTradeConfirmation,
  resolveAsset,
  matchAccountForB3Institution,
  classifyOne,
  type AccountRef,
  type AssetRef,
  type NormalizedCandidate,
} from '@atlas/import-engine';

const FIXTURES_DIR = path.resolve(__dirname, 'fixtures/avenue');

describe('APP-23C-R2A: Avenue Trade Confirmation Metadata Extraction', () => {
  it('extracts structured metadata: CUSIP, Trade#, settlement date, principal, fees, net amount', () => {
    const rawFixture = fs.readFileSync(path.join(FIXTURES_DIR, 'trade-confirmation.txt'), 'utf8');
    const result = parseAvenueTradeConfirmation(rawFixture);

    expect(result.accountNumber).toBe('6AU-99999');
    expect(result.clearingBroker).toBe('Apex Clearing Corporation');
    expect(result.office).toBe('AVENUE SECURITIES LLC');
    expect(result.candidates).toHaveLength(1);

    const candidate = result.candidates[0]!;
    expect(candidate.ticker).toBe('STNE');
    expect(candidate.operation).toBe('BUY');
    expect(candidate.rawOperation).toBe('B');
    expect(candidate.tradeDate).toBe('2026-08-14');
    expect(candidate.settlementDate).toBe('2026-08-17');
    expect(candidate.quantity).toBe('2.53778');
    expect(candidate.unitPrice).toBe('9.5477000');
    expect(candidate.currency).toBe('USD');

    // Structured metadata
    expect(candidate.principal).toBe('24.23');
    expect(candidate.commission).toBe('0.00');
    expect(candidate.transactionFee).toBe('0.00');
    expect(candidate.additionalFees).toBe('0.00');
    expect(candidate.netAmount).toBe('24.23');
    expect(candidate.tradeNumber).toBe('AVA0817');
    expect(candidate.externalId).toBe('AVA0817');
    expect(candidate.cusip).toBe('G85158106');
    expect(candidate.description).toBe('***STONECO LTD CLASS A COMMON SHARES');
    expect(candidate.status).toBe('NEEDS_REVIEW');
    expect(candidate.issues[0]?.code).toBe('UNKNOWN_EXCHANGE');
  });
});

describe('APP-23C-R2A: Security Resolution Rules', () => {
  const assetsCatalog: AssetRef[] = [
    {
      id: 'asset-stne-nasdaq',
      ticker: 'STNE',
      exchange: 'NASDAQ',
      status: 'ACTIVE',
    },
    {
      id: 'asset-crm-nyse',
      ticker: 'CRM',
      exchange: 'NYSE',
      status: 'ACTIVE',
    },
    {
      id: 'asset-vale3-b3',
      ticker: 'VALE3',
      exchange: 'B3',
      status: 'ACTIVE',
    },
  ];

  it('Section 44: resolves canonical asset given ticker, exchange, and active catalog', () => {
    const match = resolveAsset('STNE', assetsCatalog, 'NASDAQ');
    expect(match.resolution).toBe('RESOLVED');
    expect(match.asset?.id).toBe('asset-stne-nasdaq');
    expect(match.asset?.exchange).toBe('NASDAQ');
  });

  it('Section 45: same ticker with different exchange does NOT silently resolve', () => {
    const b3OnlyCatalog: AssetRef[] = [
      {
        id: 'asset-stne-b3-bdr',
        ticker: 'STNE',
        exchange: 'B3',
        status: 'ACTIVE',
      },
    ];

    // Expecting NASDAQ trade confirmation, but catalog only has B3 entry
    const match = resolveAsset('STNE', b3OnlyCatalog, 'NASDAQ');
    expect(match.resolution).toBe('AMBIGUOUS');
    expect(match.asset).toBeNull();
    expect(match.candidates).toHaveLength(1);
    expect(match.candidates[0]?.exchange).toBe('B3');
  });

  it('returns NOT_FOUND when asset does not exist in catalog', () => {
    const match = resolveAsset('UNKNOWN', assetsCatalog, 'NASDAQ');
    expect(match.resolution).toBe('NOT_FOUND');
    expect(match.asset).toBeNull();
  });
});

describe('APP-23C-R2A: Account Resolution Rules', () => {
  const institutionCatalog = [
    { id: 'inst-avenue-uuid', name: 'Avenue Securities LLC' },
    { id: 'inst-b3-uuid', name: 'B3 / Corretora Principal' },
  ];

  it('Section 42: synthetic Avenue account resolves when institution + mapping match', () => {
    const accounts = [
      {
        id: 'acc-avenue-usd-uuid',
        name: 'Avenue Securities - Conta Investimento USD',
        institutionId: 'inst-avenue-uuid',
        institutionName: 'Avenue Securities LLC',
      },
      {
        id: 'acc-xp-brl-uuid',
        name: 'XP Investimentos - Conta Principal',
        institutionId: 'inst-b3-uuid',
        institutionName: 'B3 / Corretora Principal',
      },
    ];

    const match = matchAccountForB3Institution('AVENUE', accounts, institutionCatalog);
    expect(match.resolution).toBe('RESOLVED');
    expect(match.account?.id).toBe('acc-avenue-usd-uuid');
    expect(match.matchedInstitutionId).toBe('inst-avenue-uuid');
  });

  it('Section 43: two matching Avenue accounts return AMBIGUOUS (NEEDS_REVIEW)', () => {
    const accounts = [
      {
        id: 'acc-avenue-inv-uuid',
        name: 'Avenue Securities - Conta Investimento USD',
        institutionId: 'inst-avenue-uuid',
        institutionName: 'Avenue Securities LLC',
      },
      {
        id: 'acc-avenue-banking-uuid',
        name: 'Avenue Securities - Conta Banking USD',
        institutionId: 'inst-avenue-uuid',
        institutionName: 'Avenue Securities LLC',
      },
    ];

    const match = matchAccountForB3Institution('AVENUE', accounts, institutionCatalog);
    expect(match.resolution).toBe('AMBIGUOUS');
    expect(match.account).toBeNull();
    expect(match.candidates).toHaveLength(2);
  });

  it('returns NOT_FOUND when no Avenue account exists', () => {
    const accounts = [
      {
        id: 'acc-xp-brl-uuid',
        name: 'XP Investimentos - Conta Principal',
        institutionId: 'inst-b3-uuid',
        institutionName: 'B3 / Corretora Principal',
      },
    ];

    const match = matchAccountForB3Institution('AVENUE', accounts, institutionCatalog);
    expect(match.resolution).toBe('NOT_FOUND');
    expect(match.account).toBeNull();
  });
});

describe('APP-23C-R2A: Candidate Classification & READY Gate', () => {
  const baseCandidate: NormalizedCandidate = {
    rowNumber: 1,
    tradeDate: '2026-08-14',
    settlementDate: '2026-08-17',
    ticker: 'STNE',
    operation: 'BUY',
    rawOperation: 'B',
    quantity: '2.53778',
    unitPrice: '9.5477000',
    fees: '0.00',
    currency: 'USD',
    accountLabel: '6AU-69434',
    brokerLabel: 'AVENUE SECURITIES LLC',
    normalizedInstitution: 'AVENUE',
    externalId: 'AVA0817',
    status: 'NEEDS_REVIEW',
    issues: [
      {
        code: 'UNKNOWN_EXCHANGE',
        field: 'exchange',
        message: 'Bolsa não informada na confirmação de operação da Avenue. Verificação manual requerida.',
      },
    ],
  };

  it('Section 29: transitions to READY when account resolved + asset resolved on proven NASDAQ exchange', () => {
    const classified = classifyOne({
      portfolioId: 'portfolio-uuid',
      provider: 'Avenue Securities LLC',
      candidate: baseCandidate,
      assetMatch: {
        resolution: 'RESOLVED',
        asset: { id: 'asset-stne', ticker: 'STNE', exchange: 'NASDAQ', status: 'ACTIVE' },
        candidates: [],
        viaSuccessor: false,
      },
      accountMatch: {
        resolution: 'RESOLVED',
        account: { id: 'acc-avenue-usd', name: 'Avenue Securities - Conta Investimento USD' },
        candidates: [],
      },
      existing: [],
    });

    expect(classified.status).toBe('READY');
    expect(classified.assetId).toBe('asset-stne');
    expect(classified.accountId).toBe('acc-avenue-usd');
    expect(classified.duplicate).toBe('NEW');
    expect(classified.issues.some((i) => i.code === 'UNKNOWN_EXCHANGE')).toBe(false);
  });

  it('Section 78: remains NEEDS_REVIEW if asset exchange is unknown or not resolved', () => {
    const classified = classifyOne({
      portfolioId: 'portfolio-uuid',
      provider: 'Avenue Securities LLC',
      candidate: baseCandidate,
      assetMatch: {
        resolution: 'NOT_FOUND',
        asset: null,
        candidates: [],
        viaSuccessor: false,
      },
      accountMatch: {
        resolution: 'RESOLVED',
        account: { id: 'acc-avenue-usd', name: 'Avenue Securities - Conta Investimento USD' },
        candidates: [],
      },
      existing: [],
    });

    expect(classified.status).toBe('NEEDS_REVIEW');
    expect(classified.assetId).toBeNull();
    expect(classified.issues.some((i) => i.code === 'UNKNOWN_EXCHANGE' || i.code === 'UNKNOWN_ASSET')).toBe(true);
  });

  it('Section 79: remains NEEDS_REVIEW if account is not resolved', () => {
    const classified = classifyOne({
      portfolioId: 'portfolio-uuid',
      provider: 'Avenue Securities LLC',
      candidate: baseCandidate,
      assetMatch: {
        resolution: 'RESOLVED',
        asset: { id: 'asset-stne', ticker: 'STNE', exchange: 'NASDAQ', status: 'ACTIVE' },
        candidates: [],
        viaSuccessor: false,
      },
      accountMatch: {
        resolution: 'NOT_FOUND',
        account: null,
        candidates: [],
      },
      existing: [],
    });

    expect(classified.status).toBe('NEEDS_REVIEW');
    expect(classified.accountId).toBeUndefined();
  });
});
