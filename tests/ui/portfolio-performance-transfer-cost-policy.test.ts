import { describe, it, expect } from 'vitest';
import { mapTransferCostPreview, mapEvidenceGaps, mapTransferEvidence } from '@atlas/ui';
import { costPreviewRawFixture } from '../fixtures/r3b-r1-cost-preview.fixture';

describe('APP-23D-R3B-R2: transfer cost policy view model', () => {
  it('maps the selected policy, dimensions and future workbench labels', () => {
    const vm = mapTransferCostPreview(costPreviewRawFixture())!;
    expect(vm.policy).not.toBeNull();
    expect(vm.policy!.selectedPolicyLabel).toBe(
      'Política C — persistência condicional com proveniência permanente',
    );
    expect(vm.policy!.eligibilityLabel).toBe('Elegível sob condições (gate humano pendente)');
    expect(vm.policy!.dimensions).toHaveLength(4);
    expect(vm.policy!.dimensions[0]!.label).toBe('Confiança de cálculo de custo');
    expect(vm.policy!.dimensions[0]!.before).toContain('Parcial');
    expect(vm.policy!.dimensions[0]!.afterOperational).toContain('Declaração do titular');
    expect(vm.policy!.dimensions[1]!.afterOperational).toContain('documento primário ausente');
    expect(vm.policy!.dimensions[3]!.afterOperational).toContain('Parcial');
    expect(vm.policy!.futureAppliedLabel).toBe('Custo aplicado por declaração do titular');
    expect(vm.policy!.futureDocumentaryLabel).toBe('Documento primário pendente');
    expect(vm.policy!.gapCurrentLabel).toBe('Evidência pendente');
    expect(vm.policy!.gapOperationalLabel).toBe('Custo aplicado por declaração do titular');
    expect(vm.policy!.gapDocumentaryLabel).toBe('Documento primário pendente');
    expect(vm.policy!.humanGateLabel).toContain('confirmação humana');
    expect(vm.confirmation.confirmButtonLabel).toBe('Confirmar custo declarado');
    expect(vm.confirmation.enabled).toBe(true);
    expect(vm.confirmation.alreadyApplied).toBe(false);
    expect(vm.policy!.acknowledgements).toHaveLength(3);
    expect(vm.policy!.acknowledgements[0]).toContain(
      'documento primário de comprovação não está disponível no momento',
    );
    expect(vm.policy!.auditReference).toBe('OWNER_DECLARATION_COST_POLICY_V1');
    expect(vm.policy!.priorInstitutionLabel).toContain('desconhecida');
    expect(vm.persistenceAllowed).toBe(true);
  });

  it('degrades gracefully when the policy block is absent', () => {
    const raw = costPreviewRawFixture();
    raw.policy = null;
    const vm = mapTransferCostPreview(raw)!;
    expect(vm.policy).toBeNull();
    expect(vm.ownerDeclarationLabel).toBe('Declaração do titular');
    expect(vm.documentaryStatusLabel).toBe('Documento primário: ausente');
  });

  it('disables confirmation when persistence is not allowed or already applied', () => {
    const blockedRaw = costPreviewRawFixture();
    blockedRaw.persistenceAllowed = false;
    const blocked = mapTransferCostPreview(blockedRaw)!;
    expect(blocked.confirmation.enabled).toBe(false);
    expect(blocked.confirmation.disabledReason).toContain('atualizada');

    const appliedRaw = costPreviewRawFixture();
    appliedRaw.reconstruction = {
      exists: true,
      eventId: 'tcr_1',
      appliedCost: '9700.3632',
      appliedUnitCost: '8.08',
      appliedAcquisitionDate: '2018-10-10',
      evidenceStrength: 'OWNER_DECLARATION_ONLY',
      documentaryStatus: 'PRIMARY_DOCUMENT_ABSENT',
      policyVersion: 'OWNER_DECLARATION_COST_POLICY_V1',
      recordedAt: '2026-11-25T23:00:00.000Z',
      status: 'ACTIVE',
    };
    const applied = mapTransferCostPreview(appliedRaw)!;
    expect(applied.confirmation.enabled).toBe(false);
    expect(applied.confirmation.alreadyApplied).toBe(true);
    expect(applied.reconstruction?.appliedLabel).toBe(
      'Custo aplicado por declaração do titular',
    );
    expect(applied.reconstruction?.documentaryStatusLabel).toBe('Documento primário pendente');
  });

  it('never labels operational cost as documentary proof', () => {
    const vm = mapTransferCostPreview(costPreviewRawFixture())!;
    const policy = vm.policy!;
    expect(policy.documentaryPromotionNote).toContain('nunca será promovida');
    expect(policy.dimensions[0]!.note).toContain('não se torna prova documental');
    expect(policy.dimensions[1]!.note).toContain('continua registrada');
    expect(JSON.stringify(policy)).not.toContain('PRIMARY_DOCUMENT_VERIFIED');
    expect(JSON.stringify(policy)).not.toContain('BROKER_VERIFIED');
    expect(JSON.stringify(policy)).not.toContain('TAX_DOCUMENTED');
  });
});
