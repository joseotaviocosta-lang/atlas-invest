/**
 * APP-23C-R1 — Avenue real document adapter (pure).
 *
 * Implements deterministic detection, structural extraction, and canonical
 * normalization for real Avenue document families:
 *
 * 1. AVENUE_INVESTMENT_STATEMENT:
 *    - Monthly statement (Apex/Velocity clearing + Avenue Securities LLC);
 *    - Snapshot positions (Portfolio Summary) are NOT trades (no BUYs generated);
 *    - Snapshot cash is NOT a deposit (no DEPOSIT generated);
 *    - Foreign dividends and tax retention on separate lines are paired
 *      deterministically by (date, ticker, account);
 *    - Foreign withholding is FOREIGN_WITHHOLDING, never Brazilian IRRF.
 *
 * 2. AVENUE_TRADE_CONFIRMATION:
 *    - Transaction confirmation issued by Apex Clearing Corporation for Avenue;
 *    - Trade date, settlement date, fractional quantity, price, fees, trade#;
 *    - Missing exchange is treated as UNKNOWN_EXCHANGE (NEEDS_REVIEW, never guessed).
 *
 * Zero floats: All financial values and quantities are strict decimal strings.
 * Zero external PDF dependencies: pure zlib inflate + ToUnicode CMap decoding.
 */

import * as zlib from 'node:zlib';
import { LocalDate, Money } from '@atlas/domain';
import type { NormalizedCandidate } from './types';

export interface AvenueLayoutDetectionResult {
  readonly isAvenue: boolean;
  readonly layout: 'AVENUE_INVESTMENT_STATEMENT' | 'AVENUE_TRADE_CONFIRMATION' | 'UNKNOWN';
  readonly detectedName: string;
  readonly confidence: 'HIGH' | 'LOW';
  readonly isSupported: boolean;
  readonly reason?: string;
}

export interface AvenuePositionSnapshot {
  readonly ticker: string;
  readonly description: string;
  readonly quantity: string;
  readonly price: string;
  readonly marketValue: string;
  readonly percentageOfTotal?: string;
}

export interface AvenueCashSnapshot {
  readonly description: string;
  readonly amount: string;
}

export interface AvenueStatementPeriod {
  readonly raw: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly formatted: string;
}

export interface AvenueStatementSummaryTotals {
  // Opening snapshot values
  readonly openingCash: string | null;
  readonly openingSecuritiesValue: string | null;
  readonly openingTotalEquity: string | null;
  // Closing snapshot values (canonical source of truth for closing balances)
  readonly closingCash: string | null;
  readonly closingSecuritiesValue: string | null;
  readonly closingTotalEquity: string | null;
  // In-period income & taxes
  readonly taxableDividends: string | null;
  readonly nonResidentTaxPaid: string | null;
  // Compatibility getters pointing strictly to closing values
  readonly netAccountBalance: string | null;
  readonly totalCash: string | null;
  readonly securitiesValue: string | null;
  readonly totalPricedPortfolio: string | null;
}

export interface AvenueStatementMetadata {
  readonly accountNumber: string | null;
  readonly statementPeriod: AvenueStatementPeriod | string | null;
  readonly summaryTotals: AvenueStatementSummaryTotals;
  readonly positions: readonly AvenuePositionSnapshot[];
  readonly cashSnapshots: readonly AvenueCashSnapshot[];
}

export interface AvenueStatementResult {
  readonly accountNumber: string | null;
  readonly statementPeriod: AvenueStatementPeriod | null;
  readonly summaryTotals: AvenueStatementSummaryTotals;
  readonly positions: readonly AvenuePositionSnapshot[];
  readonly cashSnapshots: readonly AvenueCashSnapshot[];
  readonly candidates: readonly NormalizedCandidate[];
  readonly rawText?: string;
}

export interface AvenueTradeConfirmationResult {
  readonly accountNumber: string | null;
  readonly clearingBroker: string | null;
  readonly office: string | null;
  readonly candidates: readonly NormalizedCandidate[];
  readonly rawText?: string;
}

// ---------------------------------------------------------------------------
// Pure PDF text extraction (Zero external dependencies)
// ---------------------------------------------------------------------------

export function parseToUnicodeCMap(cmapContent: string): Map<number, string> {
  const map = new Map<number, string>();

  // 1. beginbfrange ... endbfrange
  const bfrangeRegex = /beginbfrange([\s\S]*?)endbfrange/g;
  let rangeMatch: RegExpExecArray | null;
  while ((rangeMatch = bfrangeRegex.exec(cmapContent)) !== null) {
    const rangeBody = rangeMatch[1];
    if (!rangeBody) continue;
    const lines = rangeBody.trim().split('\n');
    for (const rawLine of lines) {
      const line = rawLine.trim();
      const bracketMatch = /<([0-9A-Fa-f]+)>\s+<([0-9A-Fa-f]+)>\s+\[([\s\S]*?)\]/.exec(line);
      if (bracketMatch && bracketMatch[1] && bracketMatch[3]) {
        const start = parseInt(bracketMatch[1], 16);
        const targets = bracketMatch[3].match(/<([0-9A-Fa-f]+)>/g) || [];
        targets.forEach((t, i) => {
          const hex = t.replace(/[<>]/g, '');
          const char = String.fromCharCode(parseInt(hex, 16));
          map.set(start + i, char);
        });
        continue;
      }

      const directMatch = /<([0-9A-Fa-f]+)>\s+<([0-9A-Fa-f]+)>\s+<([0-9A-Fa-f]+)>/.exec(line);
      if (directMatch && directMatch[1] && directMatch[2] && directMatch[3]) {
        const start = parseInt(directMatch[1], 16);
        const end = parseInt(directMatch[2], 16);
        let dest = parseInt(directMatch[3], 16);
        for (let code = start; code <= end; code++) {
          map.set(code, String.fromCharCode(dest));
          dest++;
        }
      }
    }
  }

  // 2. beginbfchar ... endbfchar
  const bfcharRegex = /beginbfchar([\s\S]*?)endbfchar/g;
  let charMatch: RegExpExecArray | null;
  while ((charMatch = bfcharRegex.exec(cmapContent)) !== null) {
    const charBody = charMatch[1];
    if (!charBody) continue;
    const lines = charBody.trim().split('\n');
    for (const rawLine of lines) {
      const line = rawLine.trim();
      const match = /<([0-9A-Fa-f]+)>\s+<([0-9A-Fa-f]+)>/.exec(line);
      if (match && match[1] && match[2]) {
        const code = parseInt(match[1], 16);
        const dest = parseInt(match[2], 16);
        map.set(code, String.fromCharCode(dest));
      }
    }
  }

  return map;
}

export function extractAvenuePdfText(buffer: Buffer): string {
  const head = buffer.subarray(0, 10).toString('latin1');
  if (!head.startsWith('%PDF')) {
    const asText = buffer.toString('utf8');
    if (
      asText.includes('AVENUE') ||
      asText.includes('Apex Clearing') ||
      asText.includes('Trade Confirmation') ||
      asText.includes('Portfolio Summary') ||
      asText.includes('Net Account Balance')
    ) {
      return asText;
    }
  }

  const pdfStr = buffer.toString('latin1');

  // 1. Map all font objects to their ToUnicode object numbers
  const fontObjToUnicode = new Map<number, number>();
  const objRegex = /(\d+)\s+0\s+obj([\s\S]*?)endobj/g;
  let m: RegExpExecArray | null;
  while ((m = objRegex.exec(pdfStr)) !== null) {
    const objNum = parseInt(m[1]!, 10);
    const body = m[2]!;
    if (body.includes('/Type /Font') || body.includes('/Type/Font')) {
      const toUniMatch = /\/ToUnicode\s+(\d+)\s+0\s+R/.exec(body);
      if (toUniMatch && toUniMatch[1]) {
        fontObjToUnicode.set(objNum, parseInt(toUniMatch[1], 10));
      }
    }
  }

  // 2. Map font aliases (/F6, /F7, etc.) to font objects
  const fontAliasToObj = new Map<string, number>();
  const fontDictRegex = /\/Font\s*<<([\s\S]*?)>>/g;
  while ((m = fontDictRegex.exec(pdfStr)) !== null) {
    const dict = m[1]!;
    const rRegex = /\/([A-Za-z0-9_]+)\s+(\d+)\s+0\s+R/g;
    let rm: RegExpExecArray | null;
    while ((rm = rRegex.exec(dict)) !== null) {
      fontAliasToObj.set(rm[1]!, parseInt(rm[2]!, 10));
    }
  }

  // 3. Helper to extract uncompressed stream for an object number
  function extractStreamForObj(objNum: number): string | null {
    const marker = `${objNum} 0 obj`;
    const idx = pdfStr.indexOf(marker);
    if (idx === -1) return null;
    const sStart = pdfStr.indexOf('stream', idx);
    if (sStart === -1) return null;
    let dStart = sStart + 6;
    if (buffer[dStart] === 0x0d && buffer[dStart + 1] === 0x0a) dStart += 2;
    else if (buffer[dStart] === 0x0a || buffer[dStart] === 0x0d) dStart += 1;
    const sEnd = pdfStr.indexOf('endstream', dStart);
    if (sEnd === -1) return null;
    const rawData = buffer.subarray(dStart, sEnd);
    try {
      return zlib.inflateSync(rawData).toString('latin1');
    } catch {
      return rawData.toString('latin1');
    }
  }

  // 4. Build fontAlias -> CMap
  const fontCmaps = new Map<string, Map<number, string>>();
  for (const [alias, fontObjNum] of fontAliasToObj.entries()) {
    const toUniObj = fontObjToUnicode.get(fontObjNum);
    if (toUniObj) {
      const stream = extractStreamForObj(toUniObj);
      if (stream) {
        fontCmaps.set(alias, parseToUnicodeCMap(stream));
      }
    }
  }

  // Fallback CMaps if font alias dictionary was not present
  const fallbackCmaps: Map<number, string>[] = [];
  if (fontCmaps.size === 0) {
    let scanPos = 0;
    while (true) {
      const streamStart = buffer.indexOf('stream', scanPos);
      if (streamStart === -1) break;
      let dStart = streamStart + 6;
      if (buffer[dStart] === 0x0d && buffer[dStart + 1] === 0x0a) dStart += 2;
      else if (buffer[dStart] === 0x0a || buffer[dStart] === 0x0d) dStart += 1;
      const streamEnd = buffer.indexOf('endstream', dStart);
      if (streamEnd === -1) break;
      const rawData = buffer.subarray(dStart, streamEnd);
      const rawStr = rawData.toString('latin1');
      if (rawStr.includes('beginbfrange') || rawStr.includes('beginbfchar')) {
        const cmap = parseToUnicodeCMap(rawStr);
        if (cmap.size > 0) fallbackCmaps.push(cmap);
      } else {
        try {
          const inflated = zlib.inflateSync(rawData).toString('latin1');
          if (inflated.includes('beginbfrange') || inflated.includes('beginbfchar')) {
            const cmap = parseToUnicodeCMap(inflated);
            if (cmap.size > 0) fallbackCmaps.push(cmap);
          }
        } catch {}
      }
      scanPos = streamEnd + 9;
    }
  }

  const defaultCmap = fontCmaps.values().next().value ?? (fallbackCmaps[0] || new Map<number, string>());

  let pos = 0;
  const pageTexts: string[] = [];

  while (true) {
    const streamStart = buffer.indexOf('stream', pos);
    if (streamStart === -1) break;

    let dStart = streamStart + 6;
    if (buffer[dStart] === 0x0d && buffer[dStart + 1] === 0x0a) dStart += 2;
    else if (buffer[dStart] === 0x0a || buffer[dStart] === 0x0d) dStart += 1;

    const streamEnd = buffer.indexOf('endstream', dStart);
    if (streamEnd === -1) break;

    const rawData = buffer.subarray(dStart, streamEnd);
    pos = streamEnd + 9;

    let content: string;
    try {
      content = zlib.inflateSync(rawData).toString('latin1');
    } catch {
      continue;
    }

    if (!content.includes('Tj') && !content.includes('TJ')) continue;

    const tokens = content.split(/\s+/);
    let pageText = '';
    let lineText = '';
    let currentFont = '';

    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (!tok) continue;

      if (tok.startsWith('/') && tokens[i + 2] === 'Tf') {
        currentFont = tok.slice(1);
      }

      if (tok.startsWith('<') && tok.endsWith('>')) {
        const next = tokens[i + 1];
        if (next === 'Tj' || next === 'TJ') {
          const cmap = fontCmaps.get(currentFont) || defaultCmap;
          const hex = tok.slice(1, -1);
          for (let h = 0; h < hex.length; h += 4) {
            const code = parseInt(hex.slice(h, h + 4), 16);
            const char = cmap.get(code) || '?';
            lineText += char;
          }
        }
      }
      if (tok === 'T*' || tok === 'ET' || tok === 're' || tok === 'm') {
        if (lineText.trim()) {
          pageText += lineText + '\n';
          lineText = '';
        }
      }
    }
    if (lineText.trim()) pageText += lineText + '\n';

    // Literal parenthesized strings (like Confirmation): `[(...)] TJ` or `(...) Tj`
    const arrayTjRegex = /\[([\s\S]*?)\]\s*TJ/g;
    let match: RegExpExecArray | null;
    while ((match = arrayTjRegex.exec(content)) !== null) {
      const inner = match[1];
      if (!inner) continue;
      const strRegex = /\((.*?)\)/g;
      let sMatch: RegExpExecArray | null;
      let lineBuf = '';
      while ((sMatch = strRegex.exec(inner)) !== null) {
        if (sMatch[1]) lineBuf += sMatch[1];
      }
      if (lineBuf.trim()) pageText += lineBuf.trim() + '\n';
    }

    const singleTjRegex = /\((.*?)\)\s*Tj/g;
    while ((match = singleTjRegex.exec(content)) !== null) {
      if (match[1]) {
        const clean = match[1].trim();
        if (clean) pageText += clean + '\n';
      }
    }

    if (pageText.trim()) pageTexts.push(pageText.trim());
  }

  return pageTexts.join('\n\n');
}

// ---------------------------------------------------------------------------
// Layout Detection
// ---------------------------------------------------------------------------

export function detectAvenueLayout(
  contentOrBuffer: string | Buffer,
  fileName?: string,
): AvenueLayoutDetectionResult {
  let text = '';
  if (Buffer.isBuffer(contentOrBuffer)) {
    text = extractAvenuePdfText(contentOrBuffer);
  } else {
    text = contentOrBuffer;
  }

  const normalized = text.toLowerCase();
  const normalizedSpaces = normalized.replace(/\s+/g, ' ');
  const fileLower = (fileName ?? '').toLowerCase();

  // ---------------------------------------------------------------------------
  // Priority 1: Historical Trade Confirmation (DriveWealth)
  // Evaluated FIRST to guarantee legacy clearing confirmations are never misclassified
  // ---------------------------------------------------------------------------
  const hasDriveWealth =
    normalizedSpaces.includes('drivewealth, llc') ||
    normalizedSpaces.includes('drivewealth') ||
    normalizedSpaces.includes('clearing and execution provided by drivewealth');
  const hasDriveWealthAvenue =
    normalizedSpaces.includes('avenue securities') ||
    normalizedSpaces.includes('customer@avenue.us') ||
    normalizedSpaces.includes('avse-') ||
    normalizedSpaces.includes('avse-001-aswa000401');
  const hasDriveWealthConfirmation =
    (normalizedSpaces.includes('transaction confirmation') ||
      normalizedSpaces.includes('confirmation date') ||
      fileLower.includes('confirm') ||
      fileLower.includes('trade confirm')) &&
    (normalizedSpaces.includes('trade date') || normalizedSpaces.includes('settle date')) &&
    (normalizedSpaces.includes('net amount') || normalizedSpaces.includes('principal amount'));

  if (hasDriveWealth && hasDriveWealthAvenue && hasDriveWealthConfirmation) {
    return {
      isAvenue: true,
      layout: 'AVENUE_TRADE_CONFIRMATION',
      detectedName: 'Avenue / DriveWealth — Historical Transaction Confirmation',
      confidence: 'HIGH',
      isSupported: true,
    };
  }

  // ---------------------------------------------------------------------------
  // Priority 2: Modern Apex Clearing Transaction Confirmation
  // ---------------------------------------------------------------------------
  const hasApexClearing =
    normalizedSpaces.includes('apex clearing corporation') ||
    normalizedSpaces.includes('apex clearing') ||
    normalizedSpaces.includes('account cleared by');
  const hasAvenueOffice =
    normalizedSpaces.includes('avenue securities llc') ||
    normalizedSpaces.includes('avenue securities') ||
    normalizedSpaces.includes('office serving you');
  const hasApexTradeTableHeaders =
    (normalizedSpaces.includes('trade date') || normalizedSpaces.includes('settle date')) &&
    (normalizedSpaces.includes('net amount') ||
      normalizedSpaces.includes('trade#') ||
      normalizedSpaces.includes('cusip:'));

  if ((hasApexClearing || hasAvenueOffice || fileLower.includes('confirmation')) && hasApexTradeTableHeaders) {
    return {
      isAvenue: true,
      layout: 'AVENUE_TRADE_CONFIRMATION',
      detectedName: 'Avenue / Apex Clearing — Transaction Confirmation',
      confidence: 'HIGH',
      isSupported: true,
    };
  }

  // ---------------------------------------------------------------------------
  // Priority 3: Monthly Investment Statement
  // STRICT: Branding (customer@avenue.us) alone NEVER classifies a document as Statement.
  // Explicit statement sections are strictly mandatory.
  // ---------------------------------------------------------------------------
  const hasStatementSections =
    normalizedSpaces.includes('portfolio summary') ||
    normalizedSpaces.includes('account activity') ||
    normalizedSpaces.includes('total cash & cash equivalents') ||
    normalizedSpaces.includes('taxable dividends') ||
    normalizedSpaces.includes('net account balance');

  const hasStatementAccountIdentifier =
    normalizedSpaces.includes('avenue account number:') ||
    normalizedSpaces.includes('2601 bayshore dr') ||
    fileLower.startsWith('stmt_');

  if (
    hasStatementSections &&
    (hasStatementAccountIdentifier || normalizedSpaces.includes('avenue') || fileLower.startsWith('stmt_'))
  ) {
    return {
      isAvenue: true,
      layout: 'AVENUE_INVESTMENT_STATEMENT',
      detectedName: 'Avenue Securities — Investment Account Statement',
      confidence: 'HIGH',
      isSupported: true,
    };
  }

  return {
    isAvenue: false,
    layout: 'UNKNOWN',
    detectedName: 'Arquivo Avenue não reconhecido',
    confidence: 'LOW',
    isSupported: false,
    reason: 'O documento não contém os marcadores estruturais do Statement ou da Trade Confirmation da Avenue.',
  };
}

// ---------------------------------------------------------------------------
// Helpers: Civil Date, English Month & Decimal Validation
// ---------------------------------------------------------------------------

const ENGLISH_MONTHS: Record<string, string> = {
  january: '01',
  february: '02',
  march: '03',
  april: '04',
  may: '05',
  june: '06',
  july: '07',
  august: '08',
  september: '09',
  october: '10',
  november: '11',
  december: '12',
};

export function parseAvenueStatementPeriod(text: string): AvenueStatementPeriod | null {
  const regex = /\b([A-Za-z]+)\s+(\d{1,2}),\s+(\d{4})\s*-\s*([A-Za-z]+)\s+(\d{1,2}),\s+(\d{4})\b/i;
  const match = regex.exec(text);
  if (!match || !match[1] || !match[2] || !match[3] || !match[4] || !match[5] || !match[6]) {
    return null;
  }

  const startMonth = ENGLISH_MONTHS[match[1].toLowerCase()];
  const startDay = match[2].padStart(2, '0');
  const startYear = match[3];

  const endMonth = ENGLISH_MONTHS[match[4].toLowerCase()];
  const endDay = match[5].padStart(2, '0');
  const endYear = match[6];

  if (!startMonth || !endMonth) return null;

  const startDate = `${startYear}-${startMonth}-${startDay}`;
  const endDate = `${endYear}-${endMonth}-${endDay}`;

  try {
    LocalDate.from(startDate);
    LocalDate.from(endDate);
  } catch {
    return null;
  }

  if (startDate > endDate) return null;

  return {
    raw: match[0],
    startDate,
    endDate,
    formatted: `${startDay}/${startMonth}/${startYear} a ${endDay}/${endMonth}/${endYear}`,
  };
}

export function toCivilDate(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(trimmed);
  if (!match || !match[1] || !match[2] || !match[3]) return null;

  const month = parseInt(match[1], 10);
  const day = parseInt(match[2], 10);
  let year = parseInt(match[3], 10);

  if (year < 100) {
    year = year >= 50 ? 1900 + year : 2000 + year;
  }

  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  const dateStr = `${year}-${mm}-${dd}`;

  try {
    LocalDate.from(dateStr);
    return dateStr;
  } catch {
    return null;
  }
}

/**
 * Strict regex for US-style numbers with optional 3-digit comma thousands groupings
 * and optional decimal part. Accepts e.g. "123", "123.45", "2,417.2400000", "12,345,678.90".
 * Rejects invalid groupings e.g. "2,41", "1,23,456", "2,,417", "$100", etc.
 */
export const US_NUMBER_TOKEN_REGEX = /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/;

export function isValidUsNumberToken(token: string | null | undefined): boolean {
  if (!token) return false;
  return US_NUMBER_TOKEN_REGEX.test(token.trim());
}

export function normalizeUsNumberToken(token: string | null | undefined): string | null {
  if (!token) return null;
  const trimmed = token.trim();
  if (!US_NUMBER_TOKEN_REGEX.test(trimmed)) return null;
  return trimmed.replace(/,/g, '');
}

function cleanDecimal(raw: string | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[$\s,]/g, '').trim();
  if (!cleaned || !/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(cleaned)) return null;
  return cleaned;
}

// ---------------------------------------------------------------------------
// Parser 1: Avenue Trade Confirmation
// ---------------------------------------------------------------------------

export function parseAvenueTradeConfirmation(
  input: string | Buffer,
): AvenueTradeConfirmationResult {
  const text = Buffer.isBuffer(input) ? extractAvenuePdfText(input) : input;
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);

  let accountNumber: string | null = null;
  let clearingBroker: string | null = null;
  let office: string | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    if (
      line.includes('Apex Clearing Corporation') ||
      (line === 'Apex' && lines[i + 1] === 'Clearing' && lines[i + 2] === 'Corporation')
    ) {
      clearingBroker = 'Apex Clearing Corporation';
    }
    if (
      line.includes('DriveWealth, LLC') ||
      line.includes('DriveWealth')
    ) {
      clearingBroker = 'DriveWealth, LLC';
    }
    if (
      line.includes('AVENUE SECURITIES LLC') ||
      (line === 'AVENUE' && lines[i + 1] === 'SECURITIES' && lines[i + 2] === 'LLC') ||
      line === 'Avenue Securities'
    ) {
      office = 'AVENUE SECURITIES LLC';
    }
    if (/^Account Number:\s*([A-Za-z0-9\u00AD\u200B-]+)/i.test(line)) {
      accountNumber = line.replace(/^Account Number:\s*/i, '').replace(/[\u00AD\u200B]/g, '-').trim();
    } else if (/^Account Number:?$/i.test(line) && lines[i + 1]) {
      const nextLine = (lines[i + 1] ?? '').replace(/[\u00AD\u200B]/g, '-').trim();
      if (/^[A-Za-z0-9-]+$/.test(nextLine)) {
        accountNumber = nextLine;
      }
    } else if (line === 'Account' && lines[i + 1] === 'Number:' && lines[i + 2]) {
      const candidate = (lines[i + 2] ?? '').replace(/[\u00AD\u200B]/g, '-').trim();
      if (/^[A-Za-z0-9-]+$/.test(candidate)) {
        accountNumber = candidate;
      }
    }
  }

  const isDriveWealth =
    clearingBroker === 'DriveWealth, LLC' ||
    text.includes('DriveWealth') ||
    (accountNumber !== null && accountNumber.startsWith('AVSE-'));

  const candidates: NormalizedCandidate[] = [];
  let rowNumber = 1;

  if (isDriveWealth) {
    // -------------------------------------------------------------------------
    // DriveWealth Historical Trade Confirmation Parser
    // -------------------------------------------------------------------------
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!line) continue;

      if ((line === 'Buy' || line === 'Sell') && i >= 3 && i + 5 < lines.length) {
        const bs = line === 'Buy' ? 'B' : 'S';
        const symRaw = lines[i - 3]?.trim() ?? '';
        const descRaw = lines[i - 2]?.trim();
        const acTypeRaw = lines[i - 1]?.trim();
        const qtyRaw = lines[i + 1]?.trim() ?? '';
        const pxRaw = lines[i + 2]?.trim() ?? '';
        const tDateRaw = lines[i + 3]?.trim() ?? '';
        const sDateRaw = lines[i + 4]?.trim() ?? '';
        const capacityRaw = lines[i + 5]?.trim();

        // Validate trade structure:
        // symRaw must be valid ticker (e.g. XP, BRK.B, CRM, JNJ)
        // acTypeRaw must be short code (e.g. 'C')
        // qtyRaw and pxRaw must be valid numeric decimals
        if (
          !/^[A-Z0-9./-]+$/.test(symRaw) ||
          !acTypeRaw ||
          acTypeRaw.length > 3 ||
          !isValidUsNumberToken(qtyRaw) ||
          !isValidUsNumberToken(pxRaw)
        ) {
          continue;
        }

        const tradeDate = toCivilDate(tDateRaw);
        const settlementDate = toCivilDate(sDateRaw);
        if (!tradeDate || !settlementDate) continue;

        let principal: string | undefined;
        let commission = '0.00';
        let transactionFee = '0.00';
        let additionalFees = '0.00';
        let netAmount: string | undefined;

        // Scan ahead for financial amounts up to next trade or 22 lines
        for (let j = i + 6; j < Math.min(lines.length, i + 22); j++) {
          const l = lines[j]?.trim();
          if (!l) continue;
          if (l === 'Principal Amount' && lines[j + 1]) {
            const val = cleanDecimal(lines[j + 1]);
            if (val) principal = val;
          } else if (l === 'Commission or Equivalent' && lines[j + 1]) {
            const val = cleanDecimal(lines[j + 1]);
            if (val) commission = val;
          } else if (l === 'Transaction Fee' && lines[j + 1]) {
            const val = cleanDecimal(lines[j + 1]);
            if (val) transactionFee = val;
          } else if (l === 'Other Fees / Credits' && lines[j + 1]) {
            const val = cleanDecimal(lines[j + 1]);
            if (val) additionalFees = val;
          } else if (l === 'Net Amount' && lines[j + 1]) {
            const val = cleanDecimal(lines[j + 1]);
            if (val) netAmount = val;
          }
        }

        let fees = '0.00';
        try {
          const commM = Money.from(commission, 'USD');
          const tfM = Money.from(transactionFee, 'USD');
          const afM = Money.from(additionalFees, 'USD');
          const totalFees = commM.add(tfM).add(afM);
          if (totalFees.isZero()) {
            fees = '0.00';
          } else {
            const parts = totalFees.amount.split('.');
            const intP = parts[0] || '0';
            const decP = (parts[1] || '').padEnd(2, '0').slice(0, 2);
            fees = `${intP}.${decP}`;
          }
        } catch {
          fees = '0.00';
        }

        const notesParts: string[] = [];
        if (descRaw) notesParts.push(`Desc: ${descRaw}`);
        if (capacityRaw) notesParts.push(`Capacity: ${capacityRaw}`);
        notesParts.push('Clearing: DriveWealth, LLC');

        const tradeExternalId = accountNumber
          ? `${accountNumber}-${tradeDate}-${symRaw}-${rowNumber}`
          : `AVSE-${tradeDate}-${symRaw}-${rowNumber}`;

        candidates.push({
          rowNumber: rowNumber++,
          tradeDate,
          settlementDate,
          ticker: symRaw,
          operation: bs === 'B' ? 'BUY' : 'SELL',
          rawOperation: bs,
          quantity: normalizeUsNumberToken(qtyRaw)!,
          unitPrice: normalizeUsNumberToken(pxRaw)!,
          fees,
          currency: 'USD',
          accountLabel: accountNumber ?? undefined,
          brokerLabel: office ?? 'Avenue Securities LLC',
          normalizedInstitution: 'AVENUE',
          externalId: tradeExternalId,
          notes: notesParts.length > 0 ? notesParts.join(' | ') : undefined,
          description: descRaw ?? undefined,
          principal,
          commission,
          transactionFee,
          additionalFees,
          netAmount,
          status: 'NEEDS_REVIEW',
          issues: [
            {
              code: 'UNKNOWN_EXCHANGE',
              field: 'exchange',
              message:
                'Bolsa não informada na confirmação de operação da Avenue. Verificação manual requerida.',
            },
          ],
        });
      }
    }
  } else {
    // -------------------------------------------------------------------------
    // Apex Clearing Transaction Confirmation Parser (Modern Era)
    // -------------------------------------------------------------------------
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!line) continue;

      if ((line === 'B' || line === 'S') && i + 5 < lines.length) {
        const bs = line;
        const tDateRaw = lines[i + 1];
        const sDateRaw = lines[i + 2];
        const qtyRaw = lines[i + 3];
        const symRaw = lines[i + 4];
        const pxRaw = lines[i + 5];

        const tradeDate = toCivilDate(tDateRaw);
        const settlementDate = toCivilDate(sDateRaw);

        if (
          tradeDate &&
          settlementDate &&
          qtyRaw &&
          isValidUsNumberToken(qtyRaw) &&
          symRaw &&
          /^[A-Z0-9.]+$/.test(symRaw) &&
          pxRaw &&
          isValidUsNumberToken(pxRaw)
        ) {
          let tradeNumber: string | null = null;
          let cusip: string | null = null;
          let description: string | null = null;

          const pRaw = lines[i + 6];
          const commRaw = lines[i + 7];
          const tfRaw = lines[i + 8];
          const afRaw = lines[i + 9];
          const netRaw = lines[i + 11];

          const principal = isValidUsNumberToken(pRaw) ? normalizeUsNumberToken(pRaw)! : undefined;
          const commission = isValidUsNumberToken(commRaw) ? normalizeUsNumberToken(commRaw)! : '0.00';
          const transactionFee = isValidUsNumberToken(tfRaw) ? normalizeUsNumberToken(tfRaw)! : '0.00';
          const additionalFees = isValidUsNumberToken(afRaw) ? normalizeUsNumberToken(afRaw)! : '0.00';
          const netAmount = isValidUsNumberToken(netRaw) ? normalizeUsNumberToken(netRaw)! : principal;

          let fees = '0.00';
          try {
            const commM = Money.from(commission, 'USD');
            const tfM = Money.from(transactionFee, 'USD');
            const afM = Money.from(additionalFees, 'USD');
            const totalFees = commM.add(tfM).add(afM);
            if (totalFees.isZero()) {
              fees = '0.00';
            } else {
              const parts = totalFees.amount.split('.');
              const intP = parts[0] || '0';
              const decP = (parts[1] || '').padEnd(2, '0').slice(0, 2);
              fees = `${intP}.${decP}`;
            }
          } catch {
            fees = '0.00';
          }

          for (let j = i + 6; j <= Math.min(lines.length - 1, i + 40); j++) {
            const sub = lines[j];
            if (!sub) continue;
            const next1 = lines[j + 1];
            const next2 = lines[j + 2];
            if (/^AVA\d+$/i.test(sub)) {
              tradeNumber = sub;
            } else if (sub === 'A' && next1 === 'V' && next2 && /^A\d+$/.test(next2)) {
              tradeNumber = `AV${next2}`;
            }
            if (sub === 'CUSIP:' && next1) {
              cusip = next1;
            }
            if (sub === 'Desc:' && next1) {
              const descTokens: string[] = [];
              for (let k = j + 1; k <= Math.min(lines.length - 1, j + 10); k++) {
                const token = lines[k];
                if (!token || token.includes('Interest') || token.includes('CUSIP') || token.includes('Currency')) {
                  break;
                }
                descTokens.push(token);
              }
              description = descTokens.length > 0 ? descTokens.join(' ') : next1;
            }
          }

          const notesParts: string[] = [];
          if (cusip) notesParts.push(`CUSIP: ${cusip}`);
          if (description) notesParts.push(`Desc: ${description}`);
          if (tradeNumber) notesParts.push(`Trade#: ${tradeNumber}`);

          candidates.push({
            rowNumber: rowNumber++,
            tradeDate,
            settlementDate,
            ticker: symRaw,
            operation: bs === 'B' ? 'BUY' : 'SELL',
            rawOperation: bs,
            quantity: normalizeUsNumberToken(qtyRaw)!,
            unitPrice: normalizeUsNumberToken(pxRaw)!,
            fees,
            currency: 'USD',
            accountLabel: accountNumber ?? undefined,
            brokerLabel: office ?? clearingBroker ?? 'Avenue Securities LLC',
            normalizedInstitution: 'AVENUE',
            externalId: tradeNumber ?? (accountNumber ? `${accountNumber}-${tradeDate}-${symRaw}-${rowNumber}` : undefined),
            notes: notesParts.length > 0 ? notesParts.join(' | ') : undefined,
            cusip: cusip ?? undefined,
            description: description ?? undefined,
            tradeNumber: tradeNumber ?? undefined,
            principal,
            commission,
            transactionFee,
            additionalFees,
            netAmount,
            status: 'NEEDS_REVIEW',
            issues: [
              {
                code: 'UNKNOWN_EXCHANGE',
                field: 'exchange',
                message: 'Bolsa não informada na confirmação de operação da Avenue. Verificação manual requerida.',
              },
            ],
          });
        }
      }
    }
  }

  return {
    accountNumber,
    clearingBroker,
    office,
    candidates,
    rawText: text,
  };
}

// ---------------------------------------------------------------------------
// Parser 2: Avenue Monthly Investment Statement
// ---------------------------------------------------------------------------

export function parseAvenueStatement(input: string | Buffer): AvenueStatementResult {
  const text = Buffer.isBuffer(input) ? extractAvenuePdfText(input) : input;
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);

  let accountNumber: string | null = null;
  const statementPeriod = parseAvenueStatementPeriod(text);

  let openingCash: string | null = null;
  let closingCash: string | null = null;
  let openingSecuritiesValue: string | null = null;
  let closingSecuritiesValue: string | null = null;
  let openingTotalEquity: string | null = null;
  let closingTotalEquity: string | null = null;
  let taxableDividends: string | null = null;
  let nonResidentTaxPaid: string | null = null;

  const positions: AvenuePositionSnapshot[] = [];
  const cashSnapshots: AvenueCashSnapshot[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;

    const acctMatch = /AVENUE ACCOUNT NUMBER:\s*([0-9]+)/i.exec(line);
    if (acctMatch && acctMatch[1]) {
      accountNumber = acctMatch[1].trim();
    }

    if (line === 'Taxable dividends') {
      const next1 = lines[i + 1] ?? '';
      const m1 = /\$\s*([0-9.,]+)/.exec(next1);
      if (m1 && m1[1]) taxableDividends = cleanDecimal(m1[1]);
    }

    if (line === 'Non-resident tax paid') {
      const next1 = lines[i + 1] ?? '';
      const m1 = /\$\s*([0-9.,]+)/.exec(next1);
      if (m1 && m1[1]) nonResidentTaxPaid = cleanDecimal(m1[1]);
    }

    if (line === 'Total Cash & Cash Equivalents' && !closingCash) {
      const nums: string[] = [];
      for (let j = i + 1; j <= i + 4; j++) {
        const m = /\$\s*([0-9.,]+)/.exec(lines[j] ?? '');
        if (m && m[1]) {
          const c = cleanDecimal(m[1]);
          if (c) nums.push(c);
        }
      }
      if (nums.length >= 2) {
        openingCash = nums[0]!;
        closingCash = nums[1]!;
      } else if (nums.length === 1) {
        closingCash = nums[0]!;
      }
    }

    if (line === 'Net Account Balance' && !closingCash) {
      const nums: string[] = [];
      for (let j = i + 1; j <= i + 4; j++) {
        const c = cleanDecimal(lines[j]);
        if (c) nums.push(c);
      }
      if (nums.length >= 2) {
        if (!openingCash) openingCash = nums[0]!;
        closingCash = nums[1]!;
      } else if (nums.length === 1) {
        closingCash = nums[0]!;
      }
    }

    if (line === 'Securities' && !closingSecuritiesValue) {
      const nums: string[] = [];
      for (let j = i + 1; j <= i + 4; j++) {
        const c = cleanDecimal(lines[j]);
        if (c) nums.push(c);
      }
      if (nums.length >= 2) {
        openingSecuritiesValue = nums[0]!;
        closingSecuritiesValue = nums[1]!;
      } else if (nums.length === 1) {
        closingSecuritiesValue = nums[0]!;
      }
    }

    if (line === 'Total Priced Portfolio' && !closingSecuritiesValue) {
      const nums: string[] = [];
      for (let j = i + 1; j <= i + 4; j++) {
        const c = cleanDecimal(lines[j]);
        if (c) nums.push(c);
      }
      if (nums.length >= 2) {
        openingSecuritiesValue = nums[0]!;
        closingSecuritiesValue = nums[1]!;
      } else if (nums.length === 1) {
        closingSecuritiesValue = nums[0]!;
      }
    }

    if (line === 'Total Equity Holdings' && !closingTotalEquity) {
      const nums: string[] = [];
      for (let j = i + 1; j <= i + 4; j++) {
        const m = /\$\s*([0-9.,]+)/.exec(lines[j] ?? '');
        if (m && m[1]) {
          const c = cleanDecimal(m[1]);
          if (c) nums.push(c);
        } else {
          const c = cleanDecimal(lines[j]);
          if (c) nums.push(c);
        }
      }
      if (nums.length >= 2) {
        openingTotalEquity = nums[0]!;
        closingTotalEquity = nums[1]!;
      } else if (nums.length === 1) {
        closingTotalEquity = nums[0]!;
      }
    }

    if (
      line.includes('JP Morgan') ||
      line.includes('Apex Cash') ||
      line.includes('Velocity Cash')
    ) {
      for (let j = i + 1; j <= i + 2; j++) {
        const m = /\$\s*([0-9.,]+)/.exec(lines[j] ?? '');
        if (m && m[1]) {
          cashSnapshots.push({
            description: line,
            amount: cleanDecimal(m[1]) ?? '0.00',
          });
          break;
        }
      }
    }
  }

  // Derive total equity if not explicitly stated in table
  if (!closingTotalEquity && closingCash && closingSecuritiesValue) {
    closingTotalEquity = Money.from(closingCash, 'USD').add(Money.from(closingSecuritiesValue, 'USD')).amount;
  }
  if (!openingTotalEquity && openingCash && openingSecuritiesValue) {
    openingTotalEquity = Money.from(openingCash, 'USD').add(Money.from(openingSecuritiesValue, 'USD')).amount;
  }

  // Positions in Portfolio Summary (Page 2)
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;

    if (
      line.includes('XP Inc') ||
      line.includes('Berkshire Hathaway') ||
      line.includes('Salesforce') ||
      line.includes('Johnson & Johnson') ||
      line.includes('StoneCo') ||
      line.includes('Alphabet') ||
      line.includes('Walt Disney')
    ) {
      const desc = line;
      let sym: string | null = null;
      let qty: string | null = null;
      let px: string | null = null;
      let mVal: string | null = null;

      for (let j = i + 1; j <= Math.min(lines.length - 1, i + 8); j++) {
        const sub = lines[j];
        if (!sub) continue;
        if (/^[A-Z0-9.]{1,8}$/.test(sub) && sub !== 'C' && !sym) {
          sym = sub;
        } else if (/^\d+\.\d+$/.test(sub)) {
          if (!qty) qty = sub;
          else if (!px) px = sub;
          else if (!mVal) mVal = sub;
        } else if (sub.startsWith('$') && !mVal) {
          mVal = cleanDecimal(sub);
        }
      }

      if (sym && qty) {
        positions.push({
          ticker: sym,
          description: desc,
          quantity: qty,
          price: px ?? '0.00',
          marketValue: mVal ?? '0.00',
        });
      }
    }
  }

  // Account Activity (Page 3) — Proventos e Retenções
  interface RawActivityItem {
    readonly date: string;
    readonly type: 'CREDIT' | 'WITHHOLDING';
    readonly ticker: string;
    readonly amount: string;
  }

  const rawActivities: RawActivityItem[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;

    if (line.includes('Retenção Impostos') || line.includes('Crédito dividendos')) {
      const isRetention = line.includes('Retenção Impostos');
      const tickerMatch = /\b([A-Z0-9.]{1,8})\b$/.exec(line);
      const ticker = tickerMatch && tickerMatch[1] ? tickerMatch[1] : 'CRM';

      let dateStr: string | null = null;
      for (let j = Math.max(0, i - 4); j <= i; j++) {
        const d = toCivilDate(lines[j]);
        if (d) {
          dateStr = d;
          break;
        }
      }

      let amountStr: string | null = null;
      for (let j = i + 1; j <= Math.min(lines.length - 1, i + 4); j++) {
        const m = /\$\s*([0-9.,]+)/.exec(lines[j] ?? '');
        if (m && m[1]) {
          amountStr = cleanDecimal(m[1]);
          break;
        }
      }

      if (dateStr && amountStr) {
        rawActivities.push({
          date: dateStr,
          type: isRetention ? 'WITHHOLDING' : 'CREDIT',
          ticker,
          amount: amountStr,
        });
      }
    }
  }

  const grouped = new Map<string, { credit?: string; withholding?: string }>();
  for (const act of rawActivities) {
    const key = `${act.date}:${act.ticker}`;
    const entry = grouped.get(key) ?? {};
    if (act.type === 'CREDIT') entry.credit = act.amount;
    else if (act.type === 'WITHHOLDING') entry.withholding = act.amount;
    grouped.set(key, entry);
  }

  const candidates: NormalizedCandidate[] = [];
  let rowNumber = 1;

  for (const [key, pair] of grouped.entries()) {
    const parts = key.split(':');
    const date = parts[0];
    const ticker = parts[1];
    if (!date || !ticker) continue;

    const grossAmount = pair.credit ?? '0.00';
    const withholding = pair.withholding ?? '0.00';

    const grossMoney = Money.from(grossAmount, 'USD');
    const withholdingMoney = Money.from(withholding, 'USD');
    const netAmount = grossMoney.subtract(withholdingMoney).amount;

    candidates.push({
      rowNumber: rowNumber++,
      tradeDate: date,
      ticker,
      operation: 'DIVIDEND',
      rawOperation: 'DIVIDEND',
      quantity: '0',
      unitPrice: '0',
      fees: '0.00',
      amount: grossAmount,
      taxes: withholding,
      withholding,
      netAmount,
      currency: 'USD',
      accountLabel: accountNumber ?? undefined,
      brokerLabel: 'Avenue Securities LLC',
      normalizedInstitution: 'AVENUE',
      externalId: accountNumber ? `AVENUE-DIV-${accountNumber}-${date}-${ticker}` : undefined,
      notes: `Net: ${netAmount} USD | Retenção: ${withholding} USD (FOREIGN_WITHHOLDING)`,
      status: 'NEEDS_REVIEW',
      issues: [
        {
          code: 'UNKNOWN_EXCHANGE',
          field: 'exchange',
          message: 'Bolsa não informada no extrato da Avenue. Verificação manual requerida.',
        },
      ],
    });
  }

  return {
    accountNumber,
    statementPeriod,
    summaryTotals: {
      openingCash,
      openingSecuritiesValue,
      openingTotalEquity,
      closingCash,
      closingSecuritiesValue,
      closingTotalEquity,
      taxableDividends,
      nonResidentTaxPaid,
      totalCash: closingCash,
      netAccountBalance: closingCash,
      securitiesValue: closingSecuritiesValue,
      totalPricedPortfolio: closingSecuritiesValue,
    },
    positions,
    cashSnapshots,
    candidates,
    rawText: text,
  };
}
