/* APP-26L-HV01 post-approval artifacts (no promotion executed). */
const fs = require('fs');
const { execFileSync } = require('child_process');
const P = 'hv-logs/app-26l-hv01-';
const W = (n, o) => fs.writeFileSync(P + n + '.json', JSON.stringify(o, null, 2));
const now = new Date().toISOString();

// 1) Update live checklist with explicit global approval.
const checklistPath = P + 'human-checklist.json';
const checklist = JSON.parse(fs.readFileSync(checklistPath, 'utf8'));
checklist.ownerHumanAcceptance = 'PASS';
checklist.stableReleasePromotionAuthorization = 'PENDING';
checklist.globalApproval = {
  statement: 'Aprovo o release candidate para promoção estável.',
  recordedAt: now,
  source: 'manifestação explícita do proprietário em pergunta interativa (Aprovado via question tool, opção exata)',
};
fs.writeFileSync(checklistPath, JSON.stringify(checklist, null, 2));

// 2) Worktree inventory for future promotion (counts by status; no staging).
let statusOut = '';
try { statusOut = execFileSync('git', ['status', '--short'], { encoding: 'utf8' }); } catch (e) { statusOut = String(e.stdout || ''); }
const lines = statusOut.split(/\r?\n/).filter(Boolean);
const staged = lines.filter((l) => !l.startsWith('??') && l[0] !== ' ').length;
const unstaged = lines.filter((l) => l[1] === 'M' || l[1] === 'D').length;
const untracked = lines.filter((l) => l.startsWith('??')).length;
W('promotion-inventory', {
  schemaVersion: 'app-26l-hv01.promotion-inventory.v1',
  generatedAt: now,
  head: '053f6749efdc39b4bb22356b3d8003ba0c9bc99e',
  worktree: { totalStatusEntries: lines.length, staged, unstaged, untracked },
  candidateFilesDescription: 'Código consolidado APP-26B→APP-26L (apps/, packages/, scripts/), testes, migrations até 67, documentação de release (APP_26L_* manifests/reports) e artefatos finais permitidos pela política do repositório — inventário nominal apenas no momento da promoção autorizada.',
  excludedDescription: 'logs pesados (hv-logs exceto evidências finais selecionadas), dumps/backups, bancos, node_modules, artefatos scratch, arquivos temporários e alterações preexistentes não relacionadas (reconciliação no R1).',
  proposedCommitMessage: 'release(atlas): consolidate income analytics and planning stack',
  proposedVersion: '0.4.0 (inalterada, pendente de decisão explícita do proprietário; alternativa 0.4.1 não aplicada)',
  proposedTag: 'nenhuma sem autorização explícita separada',
  authorizationState: { schemaEvolution: 'EXPIRED', taxonomyApplication: 'EXPIRED', stablePromotion: 'PENDING', commit: 'NOT_GRANTED', push: 'NOT_GRANTED', tag: 'NOT_GRANTED' },
});
W('final-classification-hv01', {
  schemaVersion: 'app-26l-hv01.verdict.v1',
  generatedAt: now,
  verdicts: ['APP_26L_HV01_OWNER_HOMOLOGATION_PASS', 'OWNER_HUMAN_ACCEPTANCE=PASS', 'APP_26L_HV01_READY_FOR_EXPLICIT_STABLE_RELEASE_PROMOTION_AUTHORIZATION'],
  items: Object.fromEntries(checklist.items.map((i) => [i.id, i.status])),
  blockingObservations: [],
  flags: { STABLE_RELEASE_PROMOTION_AUTHORIZATION: 'PENDING', COMMIT_AUTHORIZATION: 'NOT_GRANTED', PUSH_AUTHORIZATION: 'NOT_GRANTED', TAG_AUTHORIZATION: 'NOT_GRANTED', OWNER_FINANCIAL_WRITE_AUTHORIZATION: 'NOT_GRANTED', AUTO_WRITE: 'DISABLED' },
});

const reportPath = 'APP_26L_HV01_OWNER_HUMAN_HOMOLOGATION_AND_STABLE_RELEASE_PROMOTION_GATE_REPORT.md';
let report = fs.readFileSync(reportPath, 'utf8');
if (!report.includes('Homologação concluída')) {
  report += `
---

## Homologação concluída (atualização pós-inspeção)

O proprietário inspecionou o RC aberto e respondeu interativamente item a item:

| Item | Status | Comentário registrado |
|---|---|---|
${checklist.items.map((i) => `| ${i.id} | ${i.status} | ${i.ownerObservation ?? ''} |`).join('\n')}

Declaração global explícita do proprietário: **"Aprovo o release candidate para promoção estável."**

Registro atualizado:
\`\`\`
OWNER_HUMAN_ACCEPTANCE=PASS
APP_26L_HV01_OWNER_HOMOLOGATION=PASS
STABLE_RELEASE_PROMOTION_AUTHORIZATION=PENDING
\`\`\`

Verificação pós-homologação (read-only): hashes do EXE/instalador RC e do instalador estável conferem com o preflight; Owner schema 67 com contagens baseline (193/291/206/11); nenhum arquivo de produto alterado durante a homologação (apenas registros HV01); guards permanecem bloqueados.

**Nenhuma promoção, commit, push ou tag foi executada.** A fase APP-26L-R1 (promoção estável) aguarda sua autorização explícita separada, com staging seletivo — nunca \`git add .\` sem inventário.

### Classificação final HV01
\`APP_26L_HV01_OWNER_HOMOLOGATION_PASS\` · \`OWNER_HUMAN_ACCEPTANCE=PASS\` · \`APP_26L_HV01_READY_FOR_EXPLICIT_STABLE_RELEASE_PROMOTION_AUTHORIZATION\`
`;
  fs.writeFileSync(reportPath, report);
}
console.log('HV01_FINALIZE_DONE');
