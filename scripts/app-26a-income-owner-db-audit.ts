/* eslint-disable no-console */
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { PrismaClient } from '@prisma/client';
import { Money } from '@atlas/domain';

/**
 * APP-26A — Read-Only Owner DB Income Inventory & Data Coverage Audit
 *
 * STRICT INVARIANTS:
 * - Zero database writes (SELECT/read-only queries only).
 * - Zero external provider calls.
 * - Exact Decimal arithmetic via @atlas/domain Money; zero JS floats.
 * - Captures baseline table counts and income-row SHA-256 fingerprint.
 */

const OWNER_DB_URL =
  process.env.ATLAS_OWNER_DB_URL ??
  'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public';
const REFERENCE_TODAY = process.env.ATLAS_REFERENCE_TODAY ?? '2026-12-14';

function isoDate(d: Date | null | undefined): string | null {
  if (!d) return null;
  return d.toISOString().slice(0, 10);
}

function addDec(a: string, b: string, currency: string): string {
  return Money.from(a, currency as 'BRL' | 'USD').add(Money.from(b, currency as 'BRL' | 'USD'))
    .amount;
}

export async function runOwnerDbIncomeAudit() {
  const prisma = new PrismaClient({ datasources: { db: { url: OWNER_DB_URL } } });
  try {
    const [
      totalTransactions,
      totalPortfolios,
      totalAccounts,
      totalAssets,
      reconstructions,
      reconstructionLots,
    ] = await Promise.all([
      prisma.transaction.count(),
      prisma.portfolio.count(),
      prisma.account.count(),
      prisma.asset.count(),
      prisma.transferCostReconstructionRecord.count(),
      prisma.transferCostReconstructionLotRecord.count(),
    ]);

    const txTypeCountsRaw = await prisma.transaction.groupBy({
      by: ['type', 'currency'],
      _count: { _all: true },
    });
    const txTypeCounts = txTypeCountsRaw
      .map((r) => ({ type: r.type, currency: r.currency, count: r._count._all }))
      .sort((a, b) => a.type.localeCompare(b.type) || a.currency.localeCompare(b.currency));

    const incomeRows = await prisma.transaction.findMany({
      where: { type: { in: ['DIVIDEND', 'JCP', 'FII_INCOME'] } },
      include: {
        asset: true,
        account: { include: { institution: true } },
        portfolio: true,
      },
      orderBy: [{ tradeDate: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
    });

    const fingerprintHash = createHash('sha256')
      .update(
        JSON.stringify(
          incomeRows.map((r) => ({
            id: r.id,
            portfolioId: r.portfolioId,
            accountId: r.accountId,
            assetId: r.assetId,
            type: r.type,
            tradeDate: isoDate(r.tradeDate),
            settlementDate: isoDate(r.settlementDate),
            amount: r.amount?.toString() ?? null,
            taxes: r.taxes?.toString() ?? null,
            currency: r.currency,
            source: r.source,
            provider: r.provider,
            externalId: r.externalId,
          })),
        ),
      )
      .digest('hex');

    const byCurrency: Record<
      string,
      {
        count: number;
        earliestEvent: string | null;
        latestEvent: string | null;
        grossTotal: string;
        taxesTotal: string;
        byType: Record<string, { count: number; grossTotal: string; taxesTotal: string }>;
        byYear: Record<
          string,
          {
            dividendCount: number;
            dividendGross: string;
            jcpCount: number;
            jcpGross: string;
            jcpTaxes: string;
            fiiIncomeCount: number;
            fiiIncomeGross: string;
            totalCount: number;
            totalGross: string;
            totalTaxes: string;
            monthsWithEvents: number[];
            completeness: 'COMPLETE' | 'PARTIAL' | 'INSUFFICIENT_DATA';
          }
        >;
        byAsset: Record<
          string,
          {
            assetId: string;
            ticker: string;
            assetType: string;
            exchange: string;
            count: number;
            grossTotal: string;
            taxesTotal: string;
            types: string[];
          }
        >;
      }
    > = {};

    const bySource: Record<string, number> = {};
    const byAccount: Record<
      string,
      { accountName: string; institutionName: string; currency: string; count: number }
    > = {};

    const fieldCompleteness = {
      totalEvents: incomeRows.length,
      withTradeDate: 0,
      withSettlementDate: 0,
      withAmount: 0,
      withTaxes: 0,
      withQuantity: 0,
      withUnitPrice: 0,
      withExternalId: 0,
      withProvider: 0,
      withNotes: 0,
      withRecordDate: 0, // Does not exist in schema
      withExDate: 0, // Does not exist in schema
      withDeclaredDate: 0, // Does not exist in schema
      withPaymentDateDistinctFromTradeDate: 0,
      withStatusField: 0, // Does not exist in schema
    };

    const futureDatedEvents: Array<{
      id: string;
      ticker: string;
      type: string;
      tradeDate: string | null;
      settlementDate: string | null;
      amount: string | null;
      currency: string;
    }> = [];

    for (const row of incomeRows) {
      const cur = row.currency;
      const tDate = isoDate(row.tradeDate) ?? '';
      const sDate = isoDate(row.settlementDate);
      const year = tDate.slice(0, 4);
      const month = Number(tDate.slice(5, 7));
      const amtStr = row.amount ? row.amount.toString() : '0';
      const taxStr = row.taxes ? row.taxes.toString() : '0';

      if (tDate) fieldCompleteness.withTradeDate++;
      if (sDate) {
        fieldCompleteness.withSettlementDate++;
        if (sDate !== tDate) fieldCompleteness.withPaymentDateDistinctFromTradeDate++;
      }
      if (row.amount !== null) fieldCompleteness.withAmount++;
      if (row.taxes !== null) fieldCompleteness.withTaxes++;
      if (row.quantity !== null) fieldCompleteness.withQuantity++;
      if (row.unitPrice !== null) fieldCompleteness.withUnitPrice++;
      if (row.externalId) fieldCompleteness.withExternalId++;
      if (row.provider) fieldCompleteness.withProvider++;
      if (row.notes) fieldCompleteness.withNotes++;

      if (tDate > REFERENCE_TODAY || (sDate && sDate > REFERENCE_TODAY)) {
        futureDatedEvents.push({
          id: row.id,
          ticker: row.asset?.ticker ?? 'UNKNOWN',
          type: row.type,
          tradeDate: tDate,
          settlementDate: sDate,
          amount: row.amount?.toString() ?? null,
          currency: cur,
        });
      }

      const srcKey = `${row.source}:${row.provider ?? 'NONE'}`;
      bySource[srcKey] = (bySource[srcKey] ?? 0) + 1;

      const accKey = row.accountId;
      if (!byAccount[accKey]) {
        byAccount[accKey] = {
          accountName: row.account?.name ?? accKey,
          institutionName: row.account?.institution?.name ?? 'UNKNOWN',
          currency: row.account?.currency ?? cur,
          count: 0,
        };
      }
      byAccount[accKey]!.count++;

      if (!byCurrency[cur]) {
        byCurrency[cur] = {
          count: 0,
          earliestEvent: null,
          latestEvent: null,
          grossTotal: '0',
          taxesTotal: '0',
          byType: {},
          byYear: {},
          byAsset: {},
        };
      }
      const cBucket = byCurrency[cur]!;
      cBucket.count++;
      if (!cBucket.earliestEvent || tDate < cBucket.earliestEvent) cBucket.earliestEvent = tDate;
      if (!cBucket.latestEvent || tDate > cBucket.latestEvent) cBucket.latestEvent = tDate;
      cBucket.grossTotal = addDec(cBucket.grossTotal, amtStr, cur);
      cBucket.taxesTotal = addDec(cBucket.taxesTotal, taxStr, cur);

      if (!cBucket.byType[row.type]) {
        cBucket.byType[row.type] = { count: 0, grossTotal: '0', taxesTotal: '0' };
      }
      cBucket.byType[row.type]!.count++;
      cBucket.byType[row.type]!.grossTotal = addDec(
        cBucket.byType[row.type]!.grossTotal,
        amtStr,
        cur,
      );
      cBucket.byType[row.type]!.taxesTotal = addDec(
        cBucket.byType[row.type]!.taxesTotal,
        taxStr,
        cur,
      );

      if (!cBucket.byYear[year]) {
        cBucket.byYear[year] = {
          dividendCount: 0,
          dividendGross: '0',
          jcpCount: 0,
          jcpGross: '0',
          jcpTaxes: '0',
          fiiIncomeCount: 0,
          fiiIncomeGross: '0',
          totalCount: 0,
          totalGross: '0',
          totalTaxes: '0',
          monthsWithEvents: [],
          completeness: 'INSUFFICIENT_DATA',
        };
      }
      const yBucket = cBucket.byYear[year]!;
      yBucket.totalCount++;
      yBucket.totalGross = addDec(yBucket.totalGross, amtStr, cur);
      yBucket.totalTaxes = addDec(yBucket.totalTaxes, taxStr, cur);
      if (!yBucket.monthsWithEvents.includes(month)) {
        yBucket.monthsWithEvents.push(month);
        yBucket.monthsWithEvents.sort((a, b) => a - b);
      }
      if (row.type === 'DIVIDEND') {
        yBucket.dividendCount++;
        yBucket.dividendGross = addDec(yBucket.dividendGross, amtStr, cur);
      } else if (row.type === 'JCP') {
        yBucket.jcpCount++;
        yBucket.jcpGross = addDec(yBucket.jcpGross, amtStr, cur);
        yBucket.jcpTaxes = addDec(yBucket.jcpTaxes, taxStr, cur);
      } else if (row.type === 'FII_INCOME') {
        yBucket.fiiIncomeCount++;
        yBucket.fiiIncomeGross = addDec(yBucket.fiiIncomeGross, amtStr, cur);
      }

      const ticker = row.asset?.ticker ?? row.assetId ?? 'UNKNOWN';
      if (!cBucket.byAsset[ticker]) {
        cBucket.byAsset[ticker] = {
          assetId: row.assetId ?? 'UNKNOWN',
          ticker,
          assetType: row.asset?.type ?? 'UNKNOWN',
          exchange: row.asset?.exchange ?? 'UNKNOWN',
          count: 0,
          grossTotal: '0',
          taxesTotal: '0',
          types: [],
        };
      }
      const aBucket = cBucket.byAsset[ticker]!;
      aBucket.count++;
      aBucket.grossTotal = addDec(aBucket.grossTotal, amtStr, cur);
      aBucket.taxesTotal = addDec(aBucket.taxesTotal, taxStr, cur);
      if (!aBucket.types.includes(row.type)) aBucket.types.push(row.type);
    }

    // Assess coverage completeness per year per currency
    for (const cBucket of Object.values(byCurrency)) {
      for (const yBucket of Object.values(cBucket.byYear)) {
        if (yBucket.monthsWithEvents.length >= 12) {
          yBucket.completeness = 'COMPLETE';
        } else if (yBucket.totalCount > 0) {
          yBucket.completeness = 'PARTIAL';
        } else {
          yBucket.completeness = 'INSUFFICIENT_DATA';
        }
      }
    }

    // Also inspect transaction date span across the whole DB to compare trade horizon vs income horizon
    const allTxBounds = await prisma.transaction.aggregate({
      _min: { tradeDate: true },
      _max: { tradeDate: true },
    });

    const brlTxBounds = await prisma.transaction.aggregate({
      where: { currency: 'BRL' },
      _min: { tradeDate: true },
      _max: { tradeDate: true },
      _count: { _all: true },
    });

    const cashFlowTxCounts = await prisma.transaction.groupBy({
      by: ['type', 'currency'],
      where: { type: { in: ['DEPOSIT', 'WITHDRAWAL', 'FEE', 'TAX', 'AMORTIZATION'] } },
      _count: { _all: true },
    });

    const result = {
      schemaVersion: 'app-26a.data-coverage.v1',
      generatedAt: new Date().toISOString(),
      referenceToday: REFERENCE_TODAY,
      ownerDbUrlRedacted: OWNER_DB_URL.replace(/:[^:@/]+@/, ':***@'),
      readOnlyAudit: true,
      providerCalls: 0,
      baseline: {
        totalPortfolios,
        totalAccounts,
        totalAssets,
        totalTransactions,
        reconstructions,
        reconstructionLots,
        totalIncomeEvents: incomeRows.length,
        incomeEventsSha256: fingerprintHash,
        ledgerDateSpan: {
          earliestTradeDate: isoDate(allTxBounds._min.tradeDate),
          latestTradeDate: isoDate(allTxBounds._max.tradeDate),
        },
        brlLedgerDateSpan: {
          count: brlTxBounds._count._all,
          earliestTradeDate: isoDate(brlTxBounds._min.tradeDate),
          latestTradeDate: isoDate(brlTxBounds._max.tradeDate),
        },
      },
      transactionCountsByTypeAndCurrency: txTypeCounts,
      cashModelAudit: {
        hasCashBalanceTable: false,
        cashFlowTransactionCounts: cashFlowTxCounts.map((r) => ({
          type: r.type,
          currency: r.currency,
          count: r._count._all,
        })),
      },
      incomeInventory: {
        totalIncomeEvents: incomeRows.length,
        yearsCovered: [
          ...new Set(incomeRows.map((r) => isoDate(r.tradeDate)?.slice(0, 4)).filter(Boolean)),
        ].sort(),
        earliestEvent: incomeRows.length > 0 ? isoDate(incomeRows[0]!.tradeDate) : null,
        latestEvent:
          incomeRows.length > 0 ? isoDate(incomeRows[incomeRows.length - 1]!.tradeDate) : null,
        byCurrency,
        bySource,
        byAccount,
        fieldCompleteness,
      },
      provisionedCoverage: {
        hasProvisionedEntityInDb: false,
        futureDatedIncomeTransactionsInDb: futureDatedEvents.length,
        futureDatedEvents,
        localExternalEvidenceNote:
          'XP Official PDF (historico_30_11_2026.pdf) recorded R$ 1,609.01 across 25 provisioned provento entries (5 with paymentDate = Indefinido) in APP-25A-B-R1 reconciliation evidence, NONE of which are persisted in Atlas DB.',
      },
      coverageAssessment: {
        brlIncomeEventsCount: byCurrency['BRL']?.count ?? 0,
        usdIncomeEventsCount: byCurrency['USD']?.count ?? 0,
        brlHistoricalSufficientForPastDashboard: (byCurrency['BRL']?.count ?? 0) > 0,
        canAutoProvisionWithoutExternalProvider: false,
        verdict:
          (byCurrency['BRL']?.count ?? 0) === 0
            ? 'INSUFFICIENT_DATA_FOR_BRL_HISTORICAL_INCOME'
            : 'PARTIAL_BRL_HISTORICAL_INCOME',
      },
    };

    const outPath = 'hv-logs/app-26a-income-data-coverage.json';
    writeFileSync(outPath, JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result, null, 2));
    return result;
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  runOwnerDbIncomeAudit().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
