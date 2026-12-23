# Atlas 0.4.0 — Consolidated Release Notes

Consolidação do ciclo APP-26B → APP-26L: income analytics, fundamentos econômicos (YoC/DY fail-closed), qualidade de mercado e seleção histórica as-of, taxonomia analítica aplicada (FIAGRO/FI-Infra), cobertura de proventos fail-closed, projeção de renda passiva (REALIZED/ANNOUNCED/PROJECTED), simulador de reinvestimento (SIMULATED) e planejador de metas (first crossing × sustentável). Guards de banco/Prisma, workflow assistido bloqueado sem autorização e exportação XLSX de 16 folhas.

## Known limitations (obrigatórias)
1. Cobertura externa de proventos ainda baixa (3 tickers com provider).
2. USD sem projection foundation suficiente (insufficient explícito).
3. Diferença material entre STRICT e DATED_ALLOWED (preços atuais vs datados).
4. Viés positivo conhecido nos backtests de projeção.
5. Deduplicação histórica multi-run parcial.
6. 42 classificações taxonômicas ainda legadas.
7. 35 cotações BRAPI permanecem pendentes.
8. FESA4 permanece com custo/unidade histórica incompletos para determinados cálculos.
