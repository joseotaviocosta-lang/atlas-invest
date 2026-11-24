async function dump1Y() {
  const res = await fetch('http://127.0.0.1:3001/api/v1/portfolios/00000000-0000-4000-8000-000000000002/performance/series?startDate=2025-11-24&endDate=2026-11-24&benchmark=CDI', {
    headers: { 'x-atlas-client': 'desktop-local' }
  });
  const data = await res.json();
  const brl = data.data.currencies.BRL;
  console.log('Total BRL points:', brl.points.length);
  for (let i = 0; i < brl.points.length; i++) {
    const p = brl.points[i];
    console.log(`${String(i).padStart(2, ' ')} | date: ${p.date} | return: ${p.portfolioReturn} | bench: ${p.benchmarkReturn} | status: ${p.status}`);
  }
}
dump1Y();
