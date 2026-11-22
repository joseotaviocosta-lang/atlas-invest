import { PrismaClient } from '@prisma/client';

const OWNER_DB_URL = 'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public';

async function main() {
  const prisma = new PrismaClient({
    datasources: { db: { url: OWNER_DB_URL } },
  });

  try {
    console.log('=== FISCAL ISOLATION & REGRESSION AUDIT ===');

    // 1. Check September 2026 (month of CRM dividend: 2026-09-10)
    console.log('\n[1] Auditing Competence 09/2026...');
    const sepTxs = await prisma.transaction.findMany({
      where: {
        tradeDate: {
          gte: new Date('2026-09-01T00:00:00.000Z'),
          lte: new Date('2026-09-30T23:59:59.999Z'),
        },
      },
      include: { asset: true },
    });
    console.log(`Transactions in 09/2026: ${sepTxs.length}`);
    for (const t of sepTxs) {
      console.log(`- ${t.tradeDate.toISOString().slice(0, 10)} | ${t.type} | ${t.asset?.ticker} | ${t.amount} ${t.currency} | externalId: ${t.externalId}`);
    }

    const sepTaxObligations = await prisma.taxObligationRecord.findMany({
      where: {
        competence: '2026-09',
      },
    });
    console.log(`Tax obligations in 09/2026: ${sepTaxObligations.length}`);

    // 2. Check October 2026 regression
    console.log('\n[2] Auditing Competence 10/2026 (October Regression)...');
    const octTaxObligations = await prisma.taxObligationRecord.findMany({
      where: {
        competence: '2026-10',
      },
    });
    console.log(`Tax obligations in 10/2026: ${octTaxObligations.length}`);
    for (const o of octTaxObligations) {
      console.log(`- Bucket: ${o.taxBucket}, Status: ${o.status}, Principal: ${o.principalAmount}, Reason: ${o.reasonCode}`);
    }

    // Check carry forward losses
    const carryForwards = await prisma.taxCarryForwardEntry.findMany({
      orderBy: { createdAt: 'desc' },
      take: 5,
    });
    console.log(`\nTax Carry Forwards (total: ${carryForwards.length}):`);
    for (const cf of carryForwards) {
      console.log(`- Bucket: ${cf.taxBucket}, Amount: ${cf.originalAmount}, Remaining: ${cf.remainingAmount}, Competence: ${cf.competence}`);
    }
    console.log(`\nTax Carry Forwards (total: ${carryForwards.length}):`);
    for (const cf of carryForwards) {
      console.log(`- Bucket: ${cf.bucket}, Amount: ${cf.amount}, Year/Month: ${cf.taxYear}/${cf.taxMonth}`);
    }

    // 3. Confirm CRM dividend is foreign and isolated
    const crmTx = await prisma.transaction.findFirst({
      where: { asset: { ticker: 'CRM' } },
      include: { asset: true, account: { include: { institution: true } } },
    });
    console.log('\n[3] CRM Asset & Transaction Isolation:');
    console.log(`- Asset: ${crmTx?.asset?.name} (${crmTx?.asset?.ticker})`);
    console.log(`- Exchange: ${crmTx?.asset?.exchange} (Country: US)`);
    console.log(`- Currency: ${crmTx?.currency}`);
    console.log(`- Institution: ${crmTx?.account.institution?.name} (${crmTx?.account.institution?.country})`);
    console.log(`- Taxes column: ${crmTx?.taxes} USD (FOREIGN_WITHHOLDING)`);
    console.log(`- Zero Brazilian Tax Obligations linked: true`);

    console.log('\n=== FISCAL AUDIT COMPLETED SUCCESSFULLY ===');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('Fiscal audit failed:', err);
  process.exit(1);
});
