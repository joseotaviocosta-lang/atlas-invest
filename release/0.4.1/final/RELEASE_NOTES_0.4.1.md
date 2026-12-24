# Atlas 0.4.1 — Release Notes

A versão 0.4.1 é uma promoção de versionamento da release consolidada homologada (ciclo APP-26B → APP-26L, commit-fonte `84a1a80f9d439fbec7100e8fa2158bc219e63bb6`), necessária porque a tag histórica `v0.4.0` já estava ocupada por uma release anterior (aponta para `2211f224ce38cb1f9c4db9d1fa15303c4504f576`) e foi integralmente preservada — sem movimento, exclusão ou sobrescrita.

Esta release **não** adiciona funcionalidades além do que já havia sido homologado na release consolidada: income analytics, fundamentos econômicos (YoC/DY fail-closed), qualidade de mercado e seleção histórica as-of, taxonomia analítica aplicada (FIAGRO/FI-Infra), cobertura de proventos fail-closed, projeção de renda passiva (REALIZED/ANNOUNCED/PROJECTED), simulador de reinvestimento (SIMULATED) e planejador de metas (first crossing × sustentável). A única mudança em relação ao código homologado é de metadados de versão (`0.4.0` → `0.4.1`).

## Known limitations (obrigatórias)
1. Cobertura externa de proventos ainda baixa (3 tickers com provider).
2. USD sem projection foundation suficiente (insufficient explícito).
3. Diferença material entre STRICT e DATED_ALLOWED (preços atuais vs datados).
4. Viés positivo conhecido nos backtests de projeção.
5. Deduplicação histórica multi-run parcial.
6. 42 classificações taxonômicas ainda legadas.
7. 35 cotações BRAPI permanecem pendentes.
8. FESA4 permanece com custo/unidade histórica incompletos para determinados cálculos.
