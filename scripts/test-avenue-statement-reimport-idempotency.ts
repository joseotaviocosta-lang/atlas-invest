import fs from 'node:fs';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import {
  PortfolioRepository,
  AccountRepository,
  AssetRepository,
  TransactionRepository,
  InstitutionRepository,
  FxEventRepository,
  IntegrationRunRepository,
} from '@atlas/database';
import { PreviewPortfolioImportUseCase } from '../apps/api/src/application/imports/preview-portfolio-import.use-case';
import { ConfirmPortfolioImportUseCase } from '../apps/api/src/application/imports/confirm-portfolio-import.use-case';
import { CreateTransactionUseCase } from '../apps/api/src/application/transactions/create-transaction.use-case';
import { IntegrationRunService } from '../apps/api/src/application/imports/integration-run.service';
import { ImportValidationError } from '../apps/api/src/application/imports/import-validation.error';

const OWNER_DB_URL = 'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public';

async function main() {
  const prisma = new PrismaClient({
    datasources: { db: { url: OWNER_DB_URL } },
  });

  try {
    console.log('=== IDEMPOTENCY & REIMPORT AUDIT ===');
    const txCountBefore = await prisma.transaction.count();
    console.log(`Transactions before re-preview: ${txCountBefore} (expected: 162)`);
    if (txCountBefore !== 162) {
      throw new Error(`Expected 162 txs, found ${txCountBefore}`);
    }

    const portfolioRepo = new PortfolioRepository(prisma as any);
    const accountRepo = new AccountRepository(prisma as any);
    const assetRepo = new AssetRepository(prisma as any);
    const transactionRepo = new TransactionRepository(prisma as any);
    const institutionRepo = new InstitutionRepository(prisma as any);
    const fxRepo = new FxEventRepository(prisma as any);
    const clock = { today: () => '2026-11-22' };

    const runRepo = new IntegrationRunRepository(prisma as any);
    const runService = new IntegrationRunService(runRepo, portfolioRepo);

    const previewUseCase = new PreviewPortfolioImportUseCase(
      portfolioRepo,
      accountRepo,
      assetRepo,
      transactionRepo,
      institutionRepo,
      clock as never,
      runService,
    );

    const createTxUseCase = new CreateTransactionUseCase(
      transactionRepo,
      portfolioRepo,
      accountRepo,
      assetRepo,
    );

    const confirmUseCase = new ConfirmPortfolioImportUseCase(
      previewUseCase,
      createTxUseCase,
      runService,
      fxRepo,
    );

    const pdfPath = path.resolve('C:/Projetos/atlas-invest/private-samples/avenue/Stmt_20261031.pdf');
    const pdfBuffer = fs.readFileSync(pdfPath);
    const pdfBase64 = pdfBuffer.toString('base64');

    const portfolio = await prisma.portfolio.findFirst();
    const portfolioId = portfolio!.id;
    const userId = portfolio!.userId;

    console.log('\n[1] Running Preview with Stmt_20261031.pdf...');
    const preview = await previewUseCase.execute({
      portfolioId,
      userId,
      sourceType: 'AVENUE_PDF',
      fileName: 'Stmt_20261031.pdf',
      content: pdfBase64,
    });

    console.log(`Detected Layout: ${preview.detectedLayout}`);
    console.log(`Total Candidates: ${preview.candidates.length}`);
    const crmCandidate = preview.candidates.find((c) => c.ticker === 'CRM');
    if (!crmCandidate) {
      throw new Error('CRM candidate not found in re-preview!');
    }

    console.log('\nCRM Candidate in Re-Preview:');
    console.log(`- Ticker: ${crmCandidate.ticker}`);
    console.log(`- Operation: ${crmCandidate.operation}`);
    console.log(`- Amount: ${crmCandidate.amount}`);
    console.log(`- Status: ${crmCandidate.status}`);
    console.log(`- Duplicate Status: ${crmCandidate.duplicate}`);
    console.log(`- External ID: ${crmCandidate.externalId}`);

    if (crmCandidate.duplicate === 'NEW') {
      throw new Error(`FAILED: CRM candidate was expected to be duplicate, but got duplicate=${crmCandidate.duplicate}`);
    }
    console.log(`[PASS] Duplicate detection working! Candidate marked as: ${crmCandidate.duplicate}`);

    console.log('\n[2] Testing Re-Confirmation Attempt (Fail-Closed Safety Gate)...');
    let rejectedAsDuplicate = false;
    try {
      await confirmUseCase.execute({
        portfolioId,
        sourceType: 'AVENUE_PDF',
        fileName: 'Stmt_20261031.pdf',
        content: pdfBase64,
        provider: 'Avenue',
        selectedRowNumber: crmCandidate.rowNumber,
        decisions: [{ rowNumber: crmCandidate.rowNumber, action: 'import' }],
      });
    } catch (err: any) {
      console.log(`Caught expected error on second confirm: ${err.message}`);
      if (err instanceof ImportValidationError && (err.message.includes('EXACT_DUPLICATE') || err.message.includes('duplicata'))) {
        rejectedAsDuplicate = true;
      }
    }

    if (!rejectedAsDuplicate) {
      throw new Error('FAILED: Second confirmation was NOT rejected as duplicate!');
    }
    console.log('[PASS] Re-confirmation strictly rejected with EXACT_DUPLICATE!');

    const txCountAfter = await prisma.transaction.count();
    console.log(`\nTransactions after re-confirm attempt: ${txCountAfter} (expected: 162)`);
    if (txCountAfter !== 162) {
      throw new Error(`FATAL: Ledger mutated! Count changed from 162 to ${txCountAfter}`);
    }
    console.log('[PASS] Ledger count unchanged: 162');

    console.log('\n=== REIMPORT IDEMPOTENCY AUDIT PASSED 100% ===');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('Fatal in idempotency audit:', err);
  process.exit(1);
});
