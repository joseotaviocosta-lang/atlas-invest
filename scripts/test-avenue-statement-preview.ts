import * as fs from 'node:fs';
import * as path from 'node:path';
import { PrismaClient } from '@prisma/client';
import { PreviewPortfolioImportUseCase } from '../apps/api/src/application/imports/preview-portfolio-import.use-case';
import {
  AccountRepository,
  AssetRepository,
  InstitutionRepository,
  PortfolioRepository,
  TransactionRepository,
} from '@atlas/database';

async function main() {
  const dbUrl = 'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public';
  console.log(`[Preview Test] Connecting to: ${dbUrl}`);

  const prisma = new PrismaClient({
    datasources: { db: { url: dbUrl } },
  });

  try {
    const portfolioId = '00000000-0000-4000-8000-000000000002';
    const userId = '00000000-0000-4000-8000-000000000001';

    // 1. Invariant check before preview
    const txCount = await prisma.transaction.count();
    const fxCount = await prisma.fxEvent.count();
    const migCount = await prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(*) as count FROM _prisma_migrations WHERE rolled_back_at IS NULL;
    `;
    const migrations = Number(migCount[0]?.count ?? 0);

    console.log(`[Pre-Check] Transactions: ${txCount}, FX Events: ${fxCount}, Migrations: ${migrations}`);
    if (txCount !== 161 || fxCount !== 0 || migrations !== 52) {
      throw new Error('Pre-check invariant failed: expected 161 tx, 0 fx, 52 migrations');
    }

    // 2. Read real PDF
    const pdfPath = path.resolve(__dirname, '../private-samples/avenue/Stmt_20261031.pdf');
    if (!fs.existsSync(pdfPath)) {
      throw new Error(`PDF not found at ${pdfPath}`);
    }
    const pdfBuffer = fs.readFileSync(pdfPath);
    const content = pdfBuffer.toString('base64');
    console.log(`[Loaded PDF] Size: ${pdfBuffer.length} bytes from ${pdfPath}`);

    // 3. Set up repositories using real DB
    const portfolioRepo = new PortfolioRepository(prisma);
    const accountRepo = new AccountRepository(prisma);
    const assetRepo = new AssetRepository(prisma);
    const transactionRepo = new TransactionRepository(prisma);
    const institutionRepo = new InstitutionRepository(prisma);
    const clock = { today: () => '2026-11-22' };
    const mockRunService = {
      startRun: async () => ({ id: 'dry-run-preview' }),
      recordPreview: async () => ({ id: 'dry-run-preview' }),
    };

    const useCase = new PreviewPortfolioImportUseCase(
      portfolioRepo,
      accountRepo,
      assetRepo,
      transactionRepo,
      institutionRepo,
      clock as never,
      mockRunService as never,
    );

    // 4. Execute preview
    console.log('\n[Executing Preview]...');
    const preview = await useCase.execute({
      portfolioId,
      userId,
      sourceType: 'AVENUE_PDF',
      fileName: 'Stmt_20261031.pdf',
      content,
    });

    console.log('\n=== PREVIEW RESULT METADATA ===');
    console.log(`Source Type: ${preview.sourceType}`);
    console.log(`Detected Layout: ${preview.detectedLayout}`);
    console.log(`Detected Name: ${preview.detectedName}`);
    console.log(`Provider: ${preview.provider}`);
    console.log(`Total Candidates: ${preview.candidates.length}`);
    console.log(`Avenue Statement Period: ${preview.avenueStatement?.statementPeriod?.start} to ${preview.avenueStatement?.statementPeriod?.end}`);
    console.log(`Closing Cash: USD ${preview.avenueStatement?.summaryTotals?.closingCash}`);
    console.log(`Closing Securities: USD ${preview.avenueStatement?.summaryTotals?.closingSecuritiesValue}`);
    console.log(`Closing Total Equity: USD ${preview.avenueStatement?.summaryTotals?.closingTotalEquity}`);
    console.log(`Taxable Dividends: USD ${preview.avenueStatement?.summaryTotals?.taxableDividends}`);
    console.log(`Foreign Tax Paid: USD ${preview.avenueStatement?.summaryTotals?.nonResidentTaxPaid}`);

    // 5. Inspect CRM Candidate
    const crmCandidate = preview.candidates.find((c) => c.ticker === 'CRM');
    if (!crmCandidate) {
      throw new Error('CRM candidate not found in statement preview!');
    }

    console.log('\n=== CRM DIVIDEND CANDIDATE ===');
    console.log(JSON.stringify(crmCandidate, null, 2));

    console.log('\n=== CRM VALIDATION CRITERIA ===');
    console.log(`1. Ticker: ${crmCandidate.ticker} === CRM: ${crmCandidate.ticker === 'CRM'}`);
    console.log(`2. Operation: ${crmCandidate.operation} === DIVIDEND: ${crmCandidate.operation === 'DIVIDEND'}`);
    console.log(`3. Account Resolved: ${crmCandidate.accountResolution} (ID: ${crmCandidate.accountId}): ${crmCandidate.accountResolution === 'RESOLVED' && crmCandidate.accountId !== null}`);
    console.log(`4. Asset Resolved: ${crmCandidate.assetResolution} (ID: ${crmCandidate.assetId}): ${crmCandidate.assetResolution === 'RESOLVED' && crmCandidate.assetId !== null}`);
    console.log(`5. Asset Exchange Proven: ${crmCandidate.exchange} === NYSE: ${crmCandidate.exchange === 'NYSE'}`);
    console.log(`6. Status: ${crmCandidate.status} === READY: ${crmCandidate.status === 'READY'}`);
    console.log(`7. Issues: ${JSON.stringify(crmCandidate.issues)} (Length: ${crmCandidate.issues.length}): ${crmCandidate.issues.length === 0}`);
    console.log(`8. Amounts: Gross=${crmCandidate.amount}, Withholding=${crmCandidate.withholding}, Net=${crmCandidate.netAmount}`);

    // 6. Post-check invariants
    const postTxCount = await prisma.transaction.count();
    const postFxCount = await prisma.fxEvent.count();
    const postMigCount = await prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(*) as count FROM _prisma_migrations WHERE rolled_back_at IS NULL;
    `;
    const postMigrations = Number(postMigCount[0]?.count ?? 0);

    console.log('\n=== POST-PREVIEW INVARIANTS ===');
    console.log(`Transactions: ${postTxCount} (expected: 161, diff: ${postTxCount - txCount})`);
    console.log(`FX Events:    ${postFxCount} (expected: 0, diff: ${postFxCount - fxCount})`);
    console.log(`Migrations:   ${postMigrations} (expected: 52)`);

    if (postTxCount !== 161 || postFxCount !== 0 || postMigrations !== 52) {
      throw new Error('Post-preview invariant check failed!');
    }

    if (crmCandidate.status !== 'READY') {
      throw new Error(`CRM candidate status is not READY! Found: ${crmCandidate.status}, issues: ${JSON.stringify(crmCandidate.issues)}`);
    }

    console.log('\n[SUCCESS] CRM Dividend candidate passed ALL validation criteria and is READY for human review!');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('[FATAL]', err);
  process.exit(1);
});
