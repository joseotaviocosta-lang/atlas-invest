import { describe, it, expect } from 'vitest';
import { sanitizeLogString } from '../../apps/atlas-app/src/lib/diagnostics';

describe('APP-17B: Pilot Operations Hardening - Redaction Audit', () => {
  it('masks plaintext passwords in logs and JSON payloads', () => {
    const raw = '{"user":"pilot@atlas.local","password":"StrongPilotPassword123!"}';
    const sanitized = sanitizeLogString(raw);
    expect(sanitized).not.toContain('StrongPilotPassword123!');
    expect(sanitized).toContain('"password":"[MASKED]"');
  });

  it('masks Bearer authorization tokens', () => {
    const raw = 'Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signature';
    const sanitized = sanitizeLogString(raw);
    expect(sanitized).not.toContain('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9');
    expect(sanitized).toContain('Bearer [MASKED_TOKEN]');
  });

  it('masks monetary currency values from sensitive portfolio outputs', () => {
    const raw = 'Saldo total da carteira: R$ 1.250.450,85';
    const sanitized = sanitizeLogString(raw);
    expect(sanitized).not.toContain('1.250.450,85');
    expect(sanitized).toContain('[MASKED_AMOUNT]');
  });

  it('masks individual CPF numbers in diagnostics', () => {
    const raw = 'CPF do investidor: 123.456.789-00 ou 12345678900';
    const sanitized = sanitizeLogString(raw);
    expect(sanitized).not.toContain('123.456.789-00');
    expect(sanitized).toContain('[MASKED_CPF]');
  });
});
