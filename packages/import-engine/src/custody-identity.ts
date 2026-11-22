/**
 * APP-23B — custody identity resolution (pure).
 *
 * Answers one question and only one: "which custody institution does this
 * document label point to?" It never guesses.
 *
 * Rules:
 * - exact alias match after deterministic normalization (case, whitespace,
 *   punctuation, allow-listed legal suffixes) — no similarity scoring;
 * - B3 is market infrastructure: a label that resolves to B3 means the document
 *   did NOT identify the custodian (B3 exports fall back to "B3" when the
 *   institution column is absent), so the result is `null`, never `B3`;
 * - unknown labels return `null` so the preview can ask for resolution.
 */

import {
  CANONICAL_INSTITUTIONS,
  getCanonicalInstitution,
  normalizeInstitutionName,
  type CanonicalInstitutionCode,
} from './institution-sources';

/**
 * Legal suffixes that carry no identity. Only these are stripped, and only when
 * something remains after removal. Mirrors the labels that actually appear in
 * B3 Área do Investidor exports.
 */
const LEGAL_SUFFIX_TOKENS = [
  'sa',
  's a',
  's',
  'a',
  'ltda',
  'ctvm',
  'cctvm',
  'dtvm',
  'corretora',
  'distribuidora',
  'de',
  'valores',
  'e',
  'securities',
  'llc',
  'inc',
  'corp',
  'corporation',
  'clearing',
];

/**
 * Document labels observed in B3 exports and foreign broker documents that map
 * to a canonical institution. Each entry is evidence-backed (real label variants
 * handled by ingestion pipelines), never a speculative transcription.
 */
const DOCUMENT_LABEL_ALIASES: Readonly<Record<string, CanonicalInstitutionCode>> = Object.freeze({
  'nu investimentos': 'NUBANK',
  'nu invest corretora de valores': 'NUBANK',
  'nu pagamentos': 'NUBANK',
  easynvest: 'NUBANK',
  'avenue securities': 'AVENUE',
  'avenue securities llc': 'AVENUE',
  avenue: 'AVENUE',
  'apex clearing': 'AVENUE',
  'apex clearing corporation': 'AVENUE',
  'velocity clearing': 'AVENUE',
  'velocity clearing llc': 'AVENUE',
  drivewealth: 'AVENUE',
  'drivewealth llc': 'AVENUE',
  'drivewealth, llc': 'AVENUE',
  'avse-001-aswa000401': 'AVENUE',
  '6au-69434': 'AVENUE',
  '025847080': 'AVENUE',
});

/**
 * Known real documentary identifiers that point to the owner's canonical Avenue account.
 * Used for strict identity assertions and automated regression tests.
 */
export const KNOWN_AVENUE_ACCOUNT_IDENTIFIERS: readonly string[] = Object.freeze([
  '6AU-69434',
  '025847080',
  'AVSE-001-ASWA000401',
]);

export function isKnownAvenueAccountIdentifier(id: string | null | undefined): boolean {
  if (!id) return false;
  const normalized = id.trim().toUpperCase().replace(/[\u00AD\u200B]/g, '-');
  return KNOWN_AVENUE_ACCOUNT_IDENTIFIERS.some(
    (known) => known.toUpperCase() === normalized,
  );
}

function stripLegalSuffixes(normalized: string): string {
  const tokens = normalized.split(' ').filter(Boolean);
  const meaningful = tokens.filter((token) => !LEGAL_SUFFIX_TOKENS.includes(token));
  return meaningful.length > 0 ? meaningful.join(' ') : normalized;
}

/**
 * Normalizes a document institution label for identity matching.
 * Deterministic: no fuzzy matching, no token reordering.
 */
export function normalizeDocumentInstitutionLabel(raw: string | null | undefined): string {
  if (!raw) return '';
  return stripLegalSuffixes(normalizeInstitutionName(raw));
}

/**
 * Resolves a document institution label to a canonical custody code.
 * Returns `null` when the label is absent, unknown, or is market infrastructure
 * (B3) — a market infrastructure is never a custodian.
 */
export function resolveCustodyInstitution(
  rawLabel: string | null | undefined,
): CanonicalInstitutionCode | null {
  if (!rawLabel || rawLabel.trim() === '') return null;

  const normalized = normalizeDocumentInstitutionLabel(rawLabel);
  if (!normalized) return null;

  for (const institution of CANONICAL_INSTITUTIONS) {
    if (institution.role !== 'CUSTODIAN') continue;
    for (const alias of institution.aliases) {
      if (normalizeDocumentInstitutionLabel(alias) === normalized) return institution.code;
    }
  }
  for (const alias of Object.keys(DOCUMENT_LABEL_ALIASES)) {
    if (normalizeDocumentInstitutionLabel(alias) === normalized) {
      return DOCUMENT_LABEL_ALIASES[alias] ?? null;
    }
  }

  // A label made only of the market infrastructure name is not custody.
  const b3 = getCanonicalInstitution('B3');
  if (b3 && b3.aliases.some((alias) => normalizeDocumentInstitutionLabel(alias) === normalized)) {
    return null;
  }
  return null;
}

export interface DocumentCustodyIdentity {
  /** Canonical custody code when the document identified a custodian. */
  readonly institutionCode: CanonicalInstitutionCode | null;
  /** Human label preserved verbatim from the document (trimmed). */
  readonly label: string | null;
  /** True when a label existed but did not map to a canonical custodian. */
  readonly unresolvedLabel: boolean;
  /** True when the label was market infrastructure (B3), never a custodian. */
  readonly marketInfrastructureOnly: boolean;
}

export function resolveDocumentCustody(
  rawLabel: string | null | undefined,
): DocumentCustodyIdentity {
  const label = rawLabel?.trim() ? rawLabel.trim() : null;
  const institutionCode = resolveCustodyInstitution(label);
  const normalized = normalizeDocumentInstitutionLabel(label);
  const b3 = getCanonicalInstitution('B3');
  const isB3Label =
    normalized !== '' &&
    (b3?.aliases ?? []).some((alias) => normalizeDocumentInstitutionLabel(alias) === normalized);

  return {
    institutionCode,
    label,
    unresolvedLabel: institutionCode === null && label !== null && !isB3Label,
    marketInfrastructureOnly: institutionCode === null && isB3Label,
  };
}

/** Display name for a canonical code (UI/diagnostic helper). */
export function custodyInstitutionDisplayName(
  code: CanonicalInstitutionCode | null,
): string | null {
  return code ? (getCanonicalInstitution(code)?.displayName ?? null) : null;
}
