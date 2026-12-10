// Email del tenant sospese: le regole pure (domini/invii/invii.ts)
import { MOTIVI_SOSPENSIONE, motivoSospensione, statoInvii } from '../../src/domini/invii/invii';

const s = { il: '2026-12-10T09:00:00.000Z', da: 9, email: 'prova@example.com' };

describe('email del tenant sospese', () => {
  it('mai sospese: partono', () => {
    expect(motivoSospensione(null)).toBeNull();
    expect(motivoSospensione({})).toBeNull();
    expect(motivoSospensione({ cliente: null, edg: null })).toBeNull();
  });

  it('basta una sospensione per fermarle', () => {
    expect(motivoSospensione({ cliente: s })).toBe(MOTIVI_SOSPENSIONE.cliente);
    expect(motivoSospensione({ edg: s })).toBe(MOTIVI_SOSPENSIONE.edg);
  });

  it('se sospese da tutti e due, il motivo è quello di EDG', () => {
    expect(motivoSospensione({ cliente: s, edg: s })).toBe(MOTIVI_SOSPENSIONE.edg);
  });

  it('stato: attive solo se nessuno le ha sospese e il tenant demo non le ha spente', () => {
    expect(statoInvii(null)).toEqual({ attive: true, cliente: null, edg: null });
    expect(statoInvii({ cliente: s }).attive).toBe(false);
    expect(statoInvii({ edg: s })).toEqual({ attive: false, cliente: null, edg: s });
    expect(statoInvii(null, true).attive).toBe(false);
  });
});
