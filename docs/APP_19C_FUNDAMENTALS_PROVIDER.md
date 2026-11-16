# APP-19C: Fundamentals Provider Contract, Resilient Cache & Offline Data Foundation

## 1. Executive Summary
- **Phase**: `APP-19C` (Minor line `0.2.0` foundation)
- **Status**: `APP_19C_FUNDAMENTALS_PROVIDER_READY`
- **Scope**: Canonical asset fundamentals contract (`CanonicalAssetFundamentals`), pure BRAPI normalizer with asset-type mapping, in-memory resilient cache with graceful stale policy, ticker validation pipe (`TickerParamPipe`), application service (`AssetFundamentalsService`), HTTP API endpoint (`GET /api/v1/market/assets/:ticker/fundamentals`), and complete unit/cache/API test coverage.
- **Product Principle**: **DESCRIPTIVE_INFORMATION_NOT_RECOMMENDATION**. Fundamentals report provider data without qualitative labels (no "barato", "caro", "bom", "ruim"), no scores, no rankings, and no buy/sell signals.
- **Surface**: `ENGINE_ONLY_NO_USER_SURFACE` (Zero UI components, zero MarketRoute changes, zero copy buttons, zero desktop frontend cards).
- **Dependencies**: Zero new external dependencies added. Reuses existing HTTP fetch and `@atlas/market-data` primitives.
- **Database Status**: `NO_SCHEMA_CHANGE` (50 Prisma migrations intact, zero alterations).
- **Execution Mode**: 100% offline-first capable with multi-tier fallback (FRESH -> CACHED -> STALE -> honest UNAVAILABLE).

---

## 2. Canonical Fundamentals Contract
Located in `packages/market-data/src/fundamentals/types.ts`:

```typescript
export type FundamentalsSourceStatus = 'FRESH' | 'CACHED' | 'STALE' | 'UNAVAILABLE';

export interface CanonicalAssetFundamentals {
  readonly ticker: string;
  readonly priceEarnings: string | null;      // P/L
  readonly priceToBook: string | null;         // P/VP
  readonly dividendYield: string | null;       // DY (%)
  readonly returnOnEquity: string | null;      // ROE (%)
  readonly marketCap: string | null;           // Market Capitalization
}

export interface FundamentalsProvenance {
  readonly provider: string;                  // 'BRAPI'
  readonly status: FundamentalsSourceStatus;  // 'FRESH' | 'CACHED' | 'STALE' | 'UNAVAILABLE'
  readonly asOf: string;                      // ISO timestamp
  readonly cachedAt?: string | null;
  readonly isFallback?: boolean;
}

export interface AssetFundamentalsResult {
  readonly ticker: string;
  readonly fundamentals: CanonicalAssetFundamentals;
  readonly source: FundamentalsProvenance;
}
```

### Invariant Rules:
1. **Missing != Zero**: If BRAPI or an asset type does not supply a metric, the value is strictly `null`, never fabricated as `0`, `0.00` or `"0"`.
2. **Negative Multiples Preserved**: Economically valid negative values (e.g. negative P/L or negative ROE for unprofitable firms) are preserved.
3. **Dividend Yield Standard**: Normalized to percentage string (e.g. `0.0825` fraction -> `"8.25"`, `12.4` percent -> `"12.4"`), consistent with `@atlas/ui`'s `formatPercentage`.

---

## 3. Asset Type Mapping & Precedence
Implemented in `normalizeAssetFundamentals()`:
- **Ações (Stocks) & BDRs**:
  - `P/L`: `priceEarnings`
  - `P/VP`: `priceToBook` (fallback: `defaultKeyStatistics.priceToBook`)
  - `DY`: `dividendYield`
  - `ROE`: `returnOnEquity` (fallback: `defaultKeyStatistics.returnOnEquity` / `financialData.returnOnEquity`)
  - `Market Cap`: `marketCap`
- **FIIs (Real Estate Funds)**:
  - `P/VP`: prefers `fiiPriceToBook`, falls back to `priceToBook`
  - `DY`: prefers `fiiDividendYield`, falls back to `dividendYield`
  - `P/L` & `ROE`: typically `null` (not economically representative for real estate funds)
- **ETFs & Treasuries**:
  - All fundamental company metrics are strictly `null` (index baskets and fixed-income bonds do not carry company equity ratios).

---

## 4. Resilient Cache Architecture (`InMemoryFundamentalsCache`)
- **Key Strategy**: Keyed strictly by uppercase canonical ticker (`PETR4`, `HGLG11`, `VALE3`).
- **Isolation**: Strict ticker segregation preventing cross-asset cache pollution (e.g. `PETR4` never bleeds into `PETR3`).
- **TTL & Stale Policy**:
  - `Fresh Window`: 4 hours (14,400s) — served as `CACHED` (or `FRESH` upon initial retrieval).
  - `Stale Grace Window`: 72 hours (259,200s) — when the provider fails, is rate-limited (HTTP 429), or network is disconnected, cached entries are served with status `STALE`.
  - `Expired`: Beyond 76 hours, pruned completely.
- **Concurrency Deduplication**: In-flight HTTP requests for the same ticker are coalesced into a single `Promise`, eliminating thundering herds and burst requests.

---

## 5. Security & Log Hygiene
- **Zero API Key Leakage**: The BRAPI token is transmitted **strictly via `Authorization: Bearer <token>` HTTP header**.
- **URL Cleanliness**: Tokens are never placed in URL query parameters (`quote/:ticker?modules=...`).
- **Payload Sanitization**: Response payloads and logging omit secrets, credentials, internal user tokens, or raw provider dumps.

---

## 6. HTTP API Endpoint
Exposed via `MarketController` (`apps/api/src/modules/market/market.controller.ts`):
- `GET /api/v1/market/assets/:ticker/fundamentals`
- Protected by `@CurrentPrincipal()` authentication.
- Validated via `TickerParamPipe`: invalid tickers (special characters, SQL injection attempts, whitespace) return immediate `400 Bad Request` with `VALIDATION.INVALID_INPUT`.

Example Response:
```json
{
  "data": {
    "ticker": "PETR4",
    "fundamentals": {
      "ticker": "PETR4",
      "priceEarnings": "4.85",
      "priceToBook": "1.15",
      "dividendYield": "14.5",
      "returnOnEquity": "24.2",
      "marketCap": "450000000000"
    },
    "source": {
      "provider": "BRAPI",
      "status": "FRESH",
      "asOf": "2026-11-16T12:57:20.224Z"
    }
  }
}
```

---

## 7. Test Evidence & Suite Health
- **Unit & Normalizer Tests** (`tests/market-data/app-19c-fundamentals-provider.test.ts`):
  - 16/16 tests passing (Ticker validation, Stock/FII/ETF mapping, DY ratio conversion, ROE negatives, Cache lifecycles, Stale fallback, Concurrency deduplication, Token security).
- **Market Data Regression**:
  - 41/41 test files passing, 514/514 tests passing (`pnpm vitest run --config vitest.market-data.config.ts`).
- **Import Engine & Excel Regression (APP-19B)**:
  - 11/11 tests passing (`tests/import-engine/app-19b-excel-export.test.ts`).
- **API Integration Tests** (`tests/api/app-19c-fundamentals-api.test.ts`):
  - 4/4 tests passing (400 on invalid ticker, canonical response on valid ticker, honest 200 with all nulls on unknown ticker, zero secrets in body).
- **TypeScript**:
  - `pnpm --filter @atlas/market-data typecheck`: 0 errors.
  - `pnpm --filter @atlas/api typecheck`: 0 errors.

---

## 8. Database Integrity
- Total Prisma Migrations: **50**.
- Zero schema changes applied or planned for APP-19C (`NO_SCHEMA_CHANGE`).
- Stable release version remains **0.1.1**.
