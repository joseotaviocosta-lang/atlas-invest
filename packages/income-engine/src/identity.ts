import { createHash } from 'node:crypto';
import { Currency, Money, Quantity } from '@atlas/domain';
import type { IncomeEventType } from './types';

/**
 * Builds a deterministic, revision-stable `identityKey` for a canonical income event.
 *
 * Deliberately EXCLUDES mutable fields such as `paymentDate` and `amountPerUnit` when
 * `recordDate` / `sourceIdentity` is present, so payment-date updates and amount
 * revisions append new revisions under the SAME `identityKey` without collision.
 */
export function buildIncomeEventIdentityKey(input: {
  readonly portfolioId: string;
  readonly accountId: string;
  readonly assetId: string;
  readonly incomeType: IncomeEventType;
  readonly entitlementDate: string; // recordDate ?? exDate ?? declaredDate ?? paymentDate
  readonly sourceIdentity: string; // corporate event ref / B3 ref / deterministic sequence
}): string {
  const normalized = [
    input.portfolioId.trim(),
    input.accountId.trim(),
    input.assetId.trim(),
    input.incomeType,
    input.entitlementDate.trim(),
    input.sourceIdentity.trim(),
  ].join('|');
  return `INC:${createHash('sha256').update(normalized).digest('hex').slice(0, 32)}`;
}

/**
 * Deterministic identity key for a legacy paid ledger transaction (`DIVIDEND`, `JCP`, `FII_INCOME`)
 * that does not yet have a linked revision in `income_event_revisions`.
 */
export function buildLegacyPaidIdentityKey(transactionId: string): string {
  return `LEGACY_TX:${transactionId.trim()}`;
}

/**
 * Computes exact gross, withholding, and net amounts using @atlas/domain Money & Quantity
 * (Decimal.js backed). Zero JS float arithmetic.
 *
 * INVARIANT: Never infers withholding tax when `withholdingTax` is null/undefined.
 */
export function computeIncomeAmounts(input: {
  readonly eligibleQuantity?: string | null;
  readonly amountPerUnit?: string | null;
  readonly grossAmount?: string | null;
  readonly withholdingTax?: string | null;
  readonly currency: Currency;
}): {
  readonly grossAmount: string;
  readonly withholdingTax: string | null;
  readonly netAmount: string;
} {
  let grossMoney: Money;
  if (input.grossAmount != null) {
    grossMoney = Money.from(input.grossAmount, input.currency);
  } else if (input.eligibleQuantity != null && input.amountPerUnit != null) {
    const qty = Quantity.from(input.eligibleQuantity);
    const unit = Quantity.from(input.amountPerUnit);
    if (qty.isNegative()) {
      throw new Error(`INCOME_ELIGIBLE_QUANTITY_NEGATIVE: '${qty.value}'`);
    }
    if (unit.isNegative()) {
      throw new Error(`INCOME_AMOUNT_PER_UNIT_NEGATIVE: '${unit.value}'`);
    }
    grossMoney = Money.from(qty.multiply(unit).value, input.currency);
  } else {
    throw new Error(
      'INCOME_AMOUNT_MISSING: provide either (eligibleQuantity & amountPerUnit) or grossAmount',
    );
  }

  if (grossMoney.isNegative()) {
    throw new Error(`INCOME_GROSS_NEGATIVE: '${grossMoney.amount}'`);
  }

  if (input.withholdingTax != null) {
    const taxMoney = Money.from(input.withholdingTax, input.currency);
    if (taxMoney.isNegative()) {
      throw new Error(`INCOME_WITHHOLDING_NEGATIVE: '${taxMoney.amount}'`);
    }
    if (taxMoney.compare(grossMoney) > 0) {
      throw new Error(
        `INCOME_WITHHOLDING_EXCEEDS_GROSS: tax '${taxMoney.amount}' > gross '${grossMoney.amount}'`,
      );
    }
    const netMoney = grossMoney.subtract(taxMoney);
    return {
      grossAmount: grossMoney.amount,
      withholdingTax: taxMoney.amount,
      netAmount: netMoney.amount,
    };
  }

  return {
    grossAmount: grossMoney.amount,
    withholdingTax: null,
    netAmount: grossMoney.amount,
  };
}

/**
 * Exact HALF_UP decimal rounding for display/percentage boundaries using BigInt (zero JS float).
 * Internal sums MUST remain unrounded at full Decimal.js precision.
 */
export function roundDecimalHalfUp(value: string, decimals: number): string {
  const q = Quantity.from(value);
  const str = q.value;
  const neg = str.startsWith('-');
  const absStr = neg ? str.slice(1) : str;
  const [intPart = '0', fracPart = ''] = absStr.split('.');
  if (fracPart.length <= decimals) {
    if (decimals === 0) return (neg ? '-' : '') + intPart;
    return (neg ? '-' : '') + intPart + '.' + fracPart.padEnd(decimals, '0');
  }
  const keep = fracPart.slice(0, decimals);
  const nextDigit = Number(fracPart.charAt(decimals));
  let combined = BigInt(intPart + keep);
  if (nextDigit >= 5) {
    combined += 1n;
  }
  const combinedStr = combined.toString().padStart(decimals + 1, '0');
  if (decimals === 0) {
    return (neg && combined > 0n ? '-' : '') + combinedStr;
  }
  const outInt = combinedStr.slice(0, combinedStr.length - decimals);
  const outFrac = combinedStr.slice(combinedStr.length - decimals);
  return (neg && combined > 0n ? '-' : '') + `${outInt}.${outFrac}`;
}
