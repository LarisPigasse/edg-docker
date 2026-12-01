// Libreria per EDG Pro (fase 7, ADR117): parole delle voci, settori, uso presso i tenant
import {
  appartenenze,
  chiaveVoce,
  elencoParole,
  inUsoPerChiave,
  tenantReali,
  testoAutomatico,
  testoCampi,
  testoContatori,
  testoDestinatari,
  testoRegistrazione,
  testoRinnovo,
  testoRinvio,
} from '../../src/domini/libreria/libreria.presenta';
import { LIBRERIA } from '../../src/libreria';

describe('libreria per EDG Pro: parole', () => {
  test('elenco: a, a e b, a, b e c', () => {
    expect(elencoParole([])).toBe('');
    expect(elencoParole(['a'])).toBe('a');
    expect(elencoParole(['a', 'b'])).toBe('a e b');
    expect(elencoParole(['a', 'b', 'c'])).toBe('a, b e c');
  });

  test('destinatari: ruoli in ordine fisso, poi gli indirizzi in minuscolo', () => {
    expect(testoDestinatari([{ tipo: 'interessato' }, { tipo: 'email', email: ' Studio@Esempio.it ' }, { tipo: 'ufficio' }])).toBe(
      'ufficio, interessato e studio@esempio.it'
    );
    expect(testoDestinatari([])).toBe('nessuno');
    expect(testoDestinatari(null)).toBe('nessuno');
  });

  test('rinnovo, rinvio e scadenze automatiche', () => {
    expect(testoRinnovo('tacito')).toMatch(/^tacito/);
    expect(testoRinnovo('conferma')).toBe('da confermare a ogni scadenza');
    expect(testoRinvio(false)).toBe('non si può rinviare');
    expect(testoRinvio(true)).toBe('si può rinviare');
    expect(testoRinvio(undefined)).toBe('si può rinviare'); // il predefinito del modello
    expect(testoAutomatico(true)).toMatch(/da sole/);
    expect(testoAutomatico(false)).toMatch(/a mano/);
  });

  test('registrazione: chiede, facoltativi, non chiede; vuota = i dati di sempre', () => {
    expect(testoRegistrazione({ importo: 'obbligatorio', allegato: 'obbligatorio', fornitore: 'facoltativo', manodopera: 'nascosto' })).toBe(
      'chiede importo e documento · facoltativi fornitore · non chiede manodopera'
    );
    expect(testoRegistrazione({})).toBe('i dati di sempre');
    expect(testoRegistrazione(null)).toBe('i dati di sempre');
  });

  test('campi in ordine con gli obbligatori segnati; contatori', () => {
    const campi = [
      { chiave: 'b', etichetta: 'Portata', tipo: 'numero' as const, obbligatorio: false, ordine: 2 },
      { chiave: 'a', etichetta: 'Telaio', tipo: 'testo' as const, obbligatorio: true, ordine: 1 },
    ];
    expect(testoCampi(campi)).toBe('Telaio (obbligatorio) e Portata');
    expect(testoCampi([])).toBe('nessuno');
    expect(testoContatori(['km', 'ore'])).toBe('km e ore');
    expect(testoContatori(undefined)).toBe('nessuno');
  });

  test('ogni voce della libreria ha le sue parole (nessun valore lascia un testo vuoto)', () => {
    for (const c of LIBRERIA.controlli) {
      for (const t of [testoDestinatari(c.destinatari), testoRinnovo(c.rinnovo), testoRinvio(c.rinviabile), testoRegistrazione(c.registrazione)]) {
        expect(t.length).toBeGreaterThan(0);
      }
    }
    for (const c of LIBRERIA.categorie) expect(testoCampi(c.campi).length).toBeGreaterThan(0);
  });
});

describe('libreria per EDG Pro: settori e uso', () => {
  test('appartenenze per tipo e chiave, nell\'ordine dei settori', () => {
    const m = appartenenze(
      [
        { chiaveModello: 'edilizia', tipoVoce: 'controllo', chiaveVoce: 'x', preselezionata: false },
        { chiaveModello: 'base', tipoVoce: 'controllo', chiaveVoce: 'x', preselezionata: true },
        { chiaveModello: 'base', tipoVoce: 'categoria', chiaveVoce: 'x', preselezionata: null },
      ],
      ['base', 'trasporto', 'edilizia']
    );
    expect(m.get(chiaveVoce('controllo', 'x'))).toEqual([
      { chiave: 'base', preselezionata: true },
      { chiave: 'edilizia', preselezionata: false },
    ]);
    expect(m.get(chiaveVoce('categoria', 'x'))).toEqual([{ chiave: 'base', preselezionata: false }]);
  });

  test('i tenant demo non contano; i settori si contano sui tenant avviati', () => {
    const t = tenantReali([
      { idTenant: 1, avviatoIl: new Date(), modelliApplicati: [{ chiave: 'base' }, { chiave: 'trasporto' }], demo: null },
      { idTenant: 2, avviatoIl: new Date(), modelliApplicati: [{ chiave: 'base' }], demo: { creata: null, emailFino: null } },
      { idTenant: 3, avviatoIl: null, modelliApplicati: [], demo: null },
      { idTenant: 4, avviatoIl: '2026-11-01', modelliApplicati: [{ chiave: 'base' }, { chiave: 'base' }], demo: null },
    ]);
    expect([...t.reali].sort()).toEqual([1, 3, 4]);
    expect(t.avviati).toBe(2);
    expect(t.perSettore.get('base')).toBe(2); // il doppione dello stesso tenant conta una volta
    expect(t.perSettore.get('trasporto')).toBe(1);
  });

  test('uso per chiave: tenant distinti, solo quelli reali', () => {
    const m = inUsoPerChiave(
      [
        { chiave: 'a', idTenant: 1 },
        { chiave: 'a', idTenant: 1 },
        { chiave: 'a', idTenant: 2 },
        { chiave: 'a', idTenant: 4 },
        { chiave: 'b', idTenant: 2 },
      ],
      new Set([1, 4])
    );
    expect(m.get('a')).toBe(2);
    expect(m.has('b')).toBe(false);
  });
});
