// Accesso assistito in sola lettura (ADR106): capacità effettive senza write e config
import { capacitaEffettive, inSolaLettura } from '../../src/core/middleware/permessi';

describe('capacità effettive in sola lettura', () => {
  const tutto = { permissions: ['vigilo.*'] };
  test('fuori dall\'assistenza e in preparazione: quelle dei permessi', () => {
    expect(capacitaEffettive(tutto)).toEqual({ config: true, write: true, read: true, costi: true, own: true });
    expect(capacitaEffettive({ ...tutto, assistenza: { modo: 'preparazione' } }).write).toBe(true);
    expect(inSolaLettura({ assistenza: null })).toBe(false);
  });
  test('in sola lettura: niente write né config, resta tutto ciò che si vede', () => {
    const c = capacitaEffettive({ ...tutto, assistenza: { modo: 'assistenza' } });
    expect(c).toEqual({ config: false, write: false, read: true, costi: true, own: true });
    expect(inSolaLettura({ assistenza: { modo: 'assistenza' } })).toBe(true);
  });
  test('un addetto in sola lettura resta addetto (own), senza lettura del tenant', () => {
    expect(capacitaEffettive({ permissions: ['vigilo.own'], assistenza: { modo: 'assistenza' } })).toEqual({ config: false, write: false, read: false, costi: false, own: true });
  });
});
