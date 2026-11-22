import { PrismaClient } from '@prisma/client';
import {
  PortfolioRepository,
  TransactionRepository,
  AssetRepository,
} from '@atlas/database';
import { GetMonthlyTaxStateUseCase } from '../apps/api/src/application/fiscal/get-monthly-tax-state.use-case';

async function main() {
  const dbUrl = 'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public';
  const prisma = new PrismaClient({ datasources: { db: { url: dbUrl } } });

  try {
    const portfolioRepo = new PortfolioRepository(prisma);
    const txRepo = new TransactionRepository(prisma);
    const assetRepo = new AssetRepository(prisma);

    const taxStateUseCase = new GetMonthlyTaxStateUseCase(portfolioRepo, txRepo, assetRepo);
    const ownerUserId = '00000000-0000-4000-8000-000000000001';

    console.log('=== PRE-WRITE FISCAL BASELINE AUDIT ===');

    for (const comp of ['2026-08', '2026-10']) {
      const state = await taxStateUseCase.execute({ userId: ownerUserId, competence: comp });

      console.log(`\nCompetence: ${comp}`);
      console.log(`- Status: ${state.status}`);
      console.log(`- Total Events: ${state.events.length}`);
      console.log(`- Category Count: ${state.categories.length}`);
      state.categories.forEach((c) => {
        console.log(`  * ${c.category}: sales=${c.grossSales}, gain=${c.netGain}, loss=${c.netLoss}, exemption=${c.isExempt ? 'EXEMPT' : 'TAXABLE'}`);
      });
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('[FATAL]', err);
  process.exit(1);
});
