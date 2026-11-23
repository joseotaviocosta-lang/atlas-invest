/**
 * Manual corporate-action entry helpers (owner-controlled SPLIT / REVERSE_SPLIT).
 *
 * Re-exports canonical contracts, validation and helpers from @atlas/ui.
 */

export {
  CORPORATE_ACTION_TYPE_OPTIONS,
  CORPORATE_ACTION_TYPE_LABELS,
  CORPORATE_ACTION_TAX_MESSAGE,
  isPositiveDecimal,
  validateCorporateActionDraft,
  canProjectEffects,
  describeCorporateActionLeg,
  type ManualCorporateActionType,
  type CorporateActionAccount,
  type CorporateActionAsset,
  type CorporateActionLegDraft,
  type PreviewCorporateActionLeg,
  type PreviewCorporateActionData,
} from '@atlas/ui';
