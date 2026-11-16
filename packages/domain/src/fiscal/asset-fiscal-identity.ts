/**
 * Project Atlas — Fiscal Identity & Paying-Source Foundation (APP-21C)
 *
 * Domain contracts, canonical validation, provenance and role definitions
 * for fiscal identification of financial assets, paying sources and funds.
 */

import { DomainError } from '../errors/domain-error';

export const FISCAL_ENTITY_ROLES = [
  'ISSUER',
  'FUND',
  'FUND_ADMINISTRATOR',
  'PAYING_SOURCE',
  'BRAZILIAN_CUSTODIAN',
  'TREASURY_ENTITY',
] as const;

export type FiscalEntityRole = (typeof FISCAL_ENTITY_ROLES)[number];

export const FISCAL_DATA_SOURCES = [
  'CANONICAL_INTERNAL',
  'USER_ENTERED',
  'PROVIDER_ENRICHED',
] as const;

export type FiscalDataSource = (typeof FISCAL_DATA_SOURCES)[number];

export interface AssetFiscalIdentityProps {
  readonly id: string;
  readonly assetId: string;
  readonly entityRole: FiscalEntityRole;
  readonly taxId: string; // 14 canonical digits
  readonly legalName: string;
  readonly source: FiscalDataSource;
  readonly sourceReference?: string;
  readonly userId?: string; // If user-scoped override
  readonly isConfirmed: boolean;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export class InvalidCnpjError extends DomainError {
  constructor(message: string) {
    super(message, 'VALIDATION.INVALID_CNPJ');
    this.name = 'InvalidCnpjError';
  }
}

/**
 * Strips formatting punctuation from a CNPJ string, returning only digits.
 */
export function sanitizeCnpj(input: string): string {
  if (typeof input !== 'string') return '';
  return input.replace(/\D/g, '');
}

/**
 * Validates a Brazilian CNPJ using the official modulo 11 algorithm.
 * Rejects repeated sequences (e.g. 00000000000000, 11111111111111).
 */
export function isValidCnpj(input: string): boolean {
  const digits = sanitizeCnpj(input);
  if (digits.length !== 14) return false;

  // Reject all same digits (00.000.000/0000-00, 11.111.111/1111-11, etc.)
  if (/^(\d)\1{13}$/.test(digits)) return false;

  // Modulo 11 check for first digit
  let size = 12;
  let numbers = digits.substring(0, size);
  let sum = 0;
  let pos = size - 7;
  for (let i = size; i >= 1; i--) {
    sum += Number(numbers.charAt(size - i)) * pos--;
    if (pos < 2) pos = 9;
  }
  let result = sum % 11 < 2 ? 0 : 11 - (sum % 11);
  if (result !== Number(digits.charAt(12))) return false;

  // Modulo 11 check for second digit
  size = 13;
  numbers = digits.substring(0, size);
  sum = 0;
  pos = size - 7;
  for (let i = size; i >= 1; i--) {
    sum += Number(numbers.charAt(size - i)) * pos--;
    if (pos < 2) pos = 9;
  }
  result = sum % 11 < 2 ? 0 : 11 - (sum % 11);
  if (result !== Number(digits.charAt(13))) return false;

  return true;
}

/**
 * Formats a 14-digit canonical CNPJ string as XX.XXX.XXX/YYYY-ZZ.
 */
export function formatCnpj(digits: string): string {
  const clean = sanitizeCnpj(digits);
  if (clean.length !== 14) return digits;
  return clean.replace(
    /^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/,
    '$1.$2.$3/$4-$5',
  );
}

/**
 * Asserts that a CNPJ is valid, throwing InvalidCnpjError if not.
 * Returns the 14-digit canonical string.
 */
export function assertValidCnpj(input: string): string {
  const clean = sanitizeCnpj(input);
  if (!isValidCnpj(clean)) {
    throw new InvalidCnpjError(
      `Invalid CNPJ format or check digits: "${input}". Must be a valid 14-digit Brazilian CNPJ.`,
    );
  }
  return clean;
}

/**
 * Pure Domain Entity representing a verified fiscal identity record.
 */
export class AssetFiscalIdentity {
  readonly id: string;
  readonly assetId: string;
  readonly entityRole: FiscalEntityRole;
  readonly taxId: string;
  readonly legalName: string;
  readonly source: FiscalDataSource;
  readonly sourceReference?: string;
  readonly userId?: string;
  readonly isConfirmed: boolean;
  readonly createdAt: Date;
  readonly updatedAt: Date;

  constructor(props: AssetFiscalIdentityProps) {
    if (!props.id || typeof props.id !== 'string') {
      throw new DomainError('AssetFiscalIdentity id is required', 'DOMAIN.INVALID_INPUT');
    }
    if (!props.assetId || typeof props.assetId !== 'string') {
      throw new DomainError('AssetFiscalIdentity assetId is required', 'DOMAIN.INVALID_INPUT');
    }
    if (!FISCAL_ENTITY_ROLES.includes(props.entityRole)) {
      throw new DomainError(`Invalid FiscalEntityRole: "${props.entityRole}"`, 'DOMAIN.INVALID_INPUT');
    }
    if (!FISCAL_DATA_SOURCES.includes(props.source)) {
      throw new DomainError(`Invalid FiscalDataSource: "${props.source}"`, 'DOMAIN.INVALID_INPUT');
    }
    if (!props.legalName || typeof props.legalName !== 'string' || props.legalName.trim().length === 0) {
      throw new DomainError('AssetFiscalIdentity legalName is required', 'DOMAIN.INVALID_INPUT');
    }

    this.id = props.id;
    this.assetId = props.assetId;
    this.entityRole = props.entityRole;
    this.taxId = assertValidCnpj(props.taxId);
    this.legalName = props.legalName.trim();
    this.source = props.source;
    this.sourceReference = props.sourceReference?.trim();
    this.userId = props.userId;
    this.isConfirmed = Boolean(props.isConfirmed);
    this.createdAt = props.createdAt;
    this.updatedAt = props.updatedAt;
    Object.freeze(this);
  }
}

/**
 * Effective resolution precedence:
 * USER_ENTERED (confirmed) > CANONICAL_INTERNAL > PROVIDER_ENRICHED
 */
export function resolveEffectiveFiscalIdentity(
  identities: readonly AssetFiscalIdentity[],
  role: FiscalEntityRole,
  currentUserId?: string,
): AssetFiscalIdentity | null {
  const matching = identities.filter((i) => i.entityRole === role);
  if (matching.length === 0) return null;

  // 1. User entered override for this specific user
  if (currentUserId) {
    const userOverride = matching.find(
      (i) => i.source === 'USER_ENTERED' && i.userId === currentUserId && i.isConfirmed,
    );
    if (userOverride) return userOverride;
  }

  // 2. Canonical internal reference (from regulatory registry)
  const canonical = matching.find((i) => i.source === 'CANONICAL_INTERNAL' && !i.userId);
  if (canonical) return canonical;

  // 3. Provider enriched reference
  const provider = matching.find((i) => i.source === 'PROVIDER_ENRICHED' && !i.userId);
  if (provider) return provider;

  return null;
}

/**
 * Supported reporting contexts for fiscal identity role resolution (APP-21D).
 */
export type ReportingFiscalContext =
  | 'BENS_E_DIREITOS'
  | 'DIVIDEND'
  | 'JCP'
  | 'FII_INCOME';

/**
 * Pure Role Resolution Matrix mapping reporting context and asset class
 * to an ordered list of acceptable FiscalEntityRoles with explicit fallback precedence.
 */
export function resolveFiscalRolesForContext(
  context: ReportingFiscalContext,
  assetType?: string,
): readonly FiscalEntityRole[] {
  const normType = (assetType ?? '').toUpperCase().trim();

  switch (context) {
    case 'BENS_E_DIREITOS':
      if (normType === 'FII' || normType === 'REAL_ESTATE_FUND') {
        return ['FUND', 'ISSUER'];
      }
      if (normType === 'ETF') {
        return ['FUND', 'ISSUER'];
      }
      if (normType === 'BDR') {
        return ['BRAZILIAN_CUSTODIAN', 'ISSUER'];
      }
      if (normType === 'TREASURY' || normType === 'GOVERNMENT_BOND') {
        return ['TREASURY_ENTITY', 'ISSUER'];
      }
      // Equities and generic assets: primary is ISSUER
      return ['ISSUER'];

    case 'DIVIDEND':
    case 'JCP':
      if (normType === 'BDR') {
        return ['PAYING_SOURCE', 'BRAZILIAN_CUSTODIAN', 'ISSUER'];
      }
      // Equities: primary is PAYING_SOURCE with explicit fallback to ISSUER
      return ['PAYING_SOURCE', 'ISSUER'];

    case 'FII_INCOME':
      // FII income: primary is PAYING_SOURCE with explicit fallback to FUND_ADMINISTRATOR.
      // Strict Invariant: NEVER use FUND as paying source for FII income distribution.
      return ['PAYING_SOURCE', 'FUND_ADMINISTRATOR'];

    default:
      return ['PAYING_SOURCE', 'ISSUER'];
  }
}

export interface EffectiveFiscalResolutionResult {
  readonly identity: AssetFiscalIdentity | null;
  readonly resolvedRole?: FiscalEntityRole;
}

/**
 * Resolves the effective fiscal identity for a given reporting context and asset class,
 * evaluating roles in fallback priority order and respecting tenant/provenance precedence.
 */
export function resolveEffectiveIdentityForContext(
  identities: readonly AssetFiscalIdentity[],
  context: ReportingFiscalContext,
  assetType?: string,
  currentUserId?: string,
): EffectiveFiscalResolutionResult {
  const candidateRoles = resolveFiscalRolesForContext(context, assetType);
  for (const role of candidateRoles) {
    const found = resolveEffectiveFiscalIdentity(identities, role, currentUserId);
    if (found) {
      return { identity: found, resolvedRole: role };
    }
  }
  return { identity: null };
}
