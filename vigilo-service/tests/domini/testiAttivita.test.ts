// Testi delle attività: il registro letto dal cliente (ADR134)
import { cambioStato, conSoggetto, giornoConAnno, misura, nomeContatore, parolaStato, testoDecisione, titoloScadenza } from '../../src/domini/testiAttivita';

describe('testi delle attività (ADR134)', () => {
  test('stati con le parole dell’app, accordati al tipo', () => {
    expect(parolaStato('in-servizio', 'veicolo')).toBe('attivo');
    expect(parolaStato('dismesso', 'sede')).toBe('archiviata');
    expect(cambioStato('Fiat Ducato 01', 'veicolo', 'in-servizio', 'dismesso')).toBe('Fiat Ducato 01: ora archiviato (prima attivo)');
    expect(cambioStato('Mario Rossi', 'persona', undefined, 'fermo')).toBe('Mario Rossi: ora sospesa');
  });
  test('scadenza, soggetto, date e misure', () => {
    expect(titoloScadenza({ titolo: null, controllo: { nome: 'Revisione' } })).toBe('Revisione');
    expect(titoloScadenza({ titolo: 'Cambio gomme', controllo: { nome: 'X' } })).toBe('Cambio gomme');
    expect(titoloScadenza(null)).toBe('Scadenza');
    expect(conSoggetto('Revisione eseguita', 'Furgone consegne 02')).toBe('Revisione eseguita · Furgone consegne 02');
    expect(conSoggetto('Revisione eseguita', null)).toBe('Revisione eseguita');
    expect(giornoConAnno('2026-12-20')).toBe('20 dic 2026');
    expect(misura(123456, 'km')).toBe('123.456 km');
    expect(misura(1024, 'ore')).toBe('1.024 ore');
    expect(nomeContatore('km')).toBe('Contatore dei km');
    expect(nomeContatore('ore')).toBe('Contatore delle ore');
  });
  test('decisioni sulla libreria', () => {
    expect(testoDecisione(false, 'accettato', 'Revisione')).toBe('Aggiornamento della libreria accettato: Revisione');
    expect(testoDecisione(false, 'parziale', 'Revisione')).toBe('Aggiornamento della libreria accettato in parte: Revisione');
    expect(testoDecisione(false, 'rifiutato', 'Revisione')).toBe('Aggiornamento della libreria rifiutato: Revisione');
    expect(testoDecisione(true, 'accettato', 'X')).toBe('Voce tolta dalla libreria, disattivata: X');
    expect(testoDecisione(true, 'rifiutato', 'X')).toBe('Voce tolta dalla libreria, tenuta come propria: X');
  });
});
