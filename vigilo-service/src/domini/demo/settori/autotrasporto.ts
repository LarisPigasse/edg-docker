// =============================================================================
// Demo — settore Autotrasporto merci (fase 4, ADR117)
// =============================================================================
// Un'azienda di trasporti con due sedi (Nereto e Pescara), sette persone, tre
// trattori stradali, due semirimorchi, un furgone con sponda, un'auto e due
// furgoncini. Ripresa dagli script della demo costruita a mano (strumenti/
// prove/demo, costo, rifornimenti), con le date tutte relative a oggi.
// Alla fine: 4 scadute, 2 in tolleranza, 2 entro 8 giorni, 2 entro 32.
// =============================================================================
import type { DefinizioneSettore, Piano, VoceSoggetto } from '../tipi';

const TRATTORI = 'Autocarri oltre 3,5 t e trattori stradali';
const SEMI = 'Rimorchi e semirimorchi oltre 3,5 t';
const FURGONI = 'Furgoni e autocarri fino a 3,5 t';

const SOGGETTI: readonly VoceSoggetto[] = [
  // sedi (prima di tutto: gli altri vi fanno riferimento)
  { k: 'ner', tipo: 'sede', nome: 'Sede di Nereto', categoria: 'Uffici', identificativo: 'NER', dati: c => ({ indirizzo: 'Via Roma 128', comune: 'Nereto', cap: '64015', provincia: 'TE', conformitaImpianto: c.annoFa(7, 3, 15) }) },
  { k: 'pes', tipo: 'sede', nome: 'Magazzino di Pescara', categoria: 'Magazzini e capannoni', identificativo: 'PES', dati: c => ({ indirizzo: 'Via Tiburtina 512', comune: 'Pescara', cap: '65129', provincia: 'PE', conformitaImpianto: c.annoFa(5, 6, 10) }) },
  // persone
  { k: 'demo', tipo: 'persona', nome: 'Demo Utente', categoria: 'Autisti', sede: 'ner', addetto: true, costoOrario: 28, dati: c => ({ nascita: c.annoFa(41, 4, 12), assunzione: c.annoFa(7, 3, 1), mansione: 'Autista' }) },
  { k: 'luca', tipo: 'persona', nome: 'Luca Ferretti', categoria: 'Autisti', sede: 'ner', costoOrario: 30, dati: c => ({ nascita: c.annoFa(48, 9, 23), assunzione: c.annoFa(11, 6, 1), mansione: 'Autista', telefono: '333 1024512' }) },
  { k: 'paolo', tipo: 'persona', nome: 'Paolo Marini', categoria: 'Autisti', sede: 'ner', costoOrario: 30, dati: c => ({ nascita: c.annoFa(44, 1, 17), assunzione: c.annoFa(9, 2, 15), mansione: 'Autista', telefono: '333 2048256' }) },
  { k: 'andrea', tipo: 'persona', nome: 'Andrea Di Sabatino', categoria: 'Autisti', sede: 'pes', costoOrario: 28, dati: c => ({ nascita: c.annoFa(36, 11, 5), assunzione: c.annoFa(5, 9, 1), mansione: 'Autista', telefono: '347 4096128' }) },
  { k: 'marco', tipo: 'persona', nome: 'Marco Pompei', categoria: 'Autisti', sede: 'pes', costoOrario: 30, dati: c => ({ nascita: c.annoFa(54, 6, 30), assunzione: c.annoFa(14, 4, 1), mansione: 'Autista', telefono: '349 8192064' }) },
  { k: 'giulia', tipo: 'persona', nome: 'Giulia Mancini', categoria: "Personale d'ufficio", sede: 'ner', costoOrario: 24, dati: c => ({ nascita: c.annoFa(38, 2, 14), assunzione: c.annoFa(8, 10, 1), mansione: 'Impiegata amministrativa' }) },
  { k: 'stefano', tipo: 'persona', nome: 'Stefano Rossi', categoria: 'Personale operativo', sede: 'ner', costoOrario: 32, dati: c => ({ nascita: c.annoFa(46, 8, 8), assunzione: c.annoFa(12, 1, 7), mansione: 'Meccanico e magazziniere' }) },
  // veicoli
  { k: 'sway1', tipo: 'veicolo', nome: 'Iveco S-Way 01', categoria: TRATTORI, identificativo: 'GH128KM', sede: 'ner', uso: { unita: 'km', iniziale: 245000, mensile: 10500 }, possesso: { modo: 'acquisto', prezzo: 128000, anni: 8, valoreFinale: 32000, dal: c => c.annoFa(3, 3, 1) }, dati: c => ({ marca: 'Iveco', modello: 'S-Way 490', immatricolazione: c.annoFa(4, 3, 10), alimentazione: 'gasolio' }) },
  { k: 'sway2', tipo: 'veicolo', nome: 'Iveco S-Way 02', categoria: TRATTORI, identificativo: 'GH256KN', sede: 'ner', uso: { unita: 'km', iniziale: 160000, mensile: 11200 }, possesso: { modo: 'leasing', canone: 1890, dal: c => c.annoFa(2, 6, 1) }, dati: c => ({ marca: 'Iveco', modello: 'S-Way 490', immatricolazione: c.annoFa(3, 5, 12), alimentazione: 'gasolio' }) },
  { k: 'daf', tipo: 'veicolo', nome: 'DAF XF 01', categoria: TRATTORI, identificativo: 'GF064ZR', sede: 'pes', uso: { unita: 'km', iniziale: 410000, mensile: 9600 }, possesso: { modo: 'acquisto', prezzo: 112000, anni: 8, valoreFinale: 24000, dal: c => c.annoFa(4, 9, 1) }, dati: c => ({ marca: 'DAF', modello: 'XF 480', immatricolazione: c.annoFa(5, 9, 20), alimentazione: 'gasolio' }) },
  { k: 'schmitz', tipo: 'veicolo', nome: 'Semirimorchio Schmitz 01', categoria: SEMI, identificativo: 'XA512BC', sede: 'ner', possesso: { modo: 'acquisto', prezzo: 42000, anni: 10, valoreFinale: 6000 }, dati: c => ({ marca: 'Schmitz Cargobull', modello: 'S.KO Cool', immatricolazione: c.annoFa(6, 4, 1) }) },
  { k: 'krone', tipo: 'veicolo', nome: 'Semirimorchio Krone 02', categoria: SEMI, identificativo: 'XA128CD', sede: 'pes', possesso: { modo: 'acquisto', prezzo: 38000, anni: 10, valoreFinale: 6000 }, dati: c => ({ marca: 'Krone', modello: 'Profi Liner', immatricolazione: c.annoFa(4, 2, 15) }) },
  { k: 'ducato', tipo: 'veicolo', nome: 'Fiat Ducato 02', categoria: FURGONI, identificativo: 'GJ512AB', sede: 'pes', uso: { unita: 'km', iniziale: 98000, mensile: 3200 }, possesso: { modo: 'acquisto', prezzo: 36000, anni: 6, valoreFinale: 8000 }, dati: c => ({ marca: 'Fiat', modello: 'Ducato Maxi 2.2', immatricolazione: c.annoFa(5, 7, 1), alimentazione: 'gasolio' }) },
  { k: 'panda', tipo: 'veicolo', nome: 'Fiat Panda aziendale', categoria: 'Autovetture', identificativo: 'GK032PN', sede: 'ner', uso: { unita: 'km', iniziale: 21000, mensile: 1400 }, possesso: { modo: 'noleggio', canone: 420 }, dati: c => ({ marca: 'Fiat', modello: 'Panda Hybrid', immatricolazione: c.annoFa(3, 1, 20), alimentazione: 'ibrido' }) },
  { k: 'fdemo', tipo: 'veicolo', nome: 'Furgone Demo', categoria: FURGONI, identificativo: 'GE016FD', sede: 'ner', uso: { unita: 'km', iniziale: 72000, mensile: 1600 }, possesso: { modo: 'leasing', canone: 512 }, dati: c => ({ marca: 'Renault', modello: 'Kangoo', immatricolazione: c.annoFa(6, 6, 15), alimentazione: 'gasolio' }) },
  // il Furgone Ufficio resta senza costo di possesso: si vede il costo "parziale"
  { k: 'fuff', tipo: 'veicolo', nome: 'Furgone Ufficio', categoria: FURGONI, identificativo: 'GH032FU', sede: 'pes', uso: { unita: 'km', iniziale: 38000, mensile: 1100 }, dati: c => ({ marca: 'Citroën', modello: 'Berlingo', immatricolazione: c.annoFa(4, 9, 1), alimentazione: 'gasolio' }) },
  // attrezzature
  { k: 'est1', tipo: 'attrezzatura', nome: 'Estintore a polvere 6 kg', categoria: 'Estintori a polvere', identificativo: 'EST-0128', sede: 'pes', dati: c => ({ marca: 'Gloria', modello: 'PD6GA', fabbricazione: c.annoFa(7, 5, 10), messaInServizio: c.annoFa(7, 6, 1), ubicazione: 'Magazzino, ingresso carico' }) },
  { k: 'est2', tipo: 'attrezzatura', nome: 'Estintore a CO2 5 kg', categoria: 'Estintori a CO2', identificativo: 'EST-0256', sede: 'ner', dati: c => ({ marca: 'Gloria', modello: 'KS5ST', fabbricazione: c.annoFa(5, 2, 18), messaInServizio: c.annoFa(5, 3, 1), ubicazione: 'Uffici, sala server' }) },
  { k: 'sponda', tipo: 'attrezzatura', nome: 'Sponda idraulica Dhollandia', categoria: 'Sponde idrauliche caricatrici', identificativo: 'SP-1024', sede: 'pes', possesso: { modo: 'acquisto', prezzo: 8200, anni: 8 }, dati: c => ({ marca: 'Dhollandia', modello: 'DH-LM.15', fabbricazione: c.annoFa(4, 3, 1), messaInServizio: c.annoFa(4, 3, 10), ubicazione: 'Montata sul Fiat Ducato 02' }) },
];

const pesante = (k: string) => ['sway1', 'sway2', 'daf'].includes(k);
const semi = (k: string) => ['schmitz', 'krone'].includes(k);

export const autotrasporto: DefinizioneSettore = {
  chiave: 'trasporto',
  nome: 'Autotrasporto merci',
  seme: 1103,
  modelli: ['base', 'trasporto'],
  azienda: {
    categoria: 'Azienda',
    identificativo: '01234567890',
    dati: { codiceFiscale: '01234567890', pec: 'amministrazione@pec.demo.example.it', indirizzo: 'Via Roma 128, Nereto (TE)' },
  },
  fornitori: [
    { k: 'dimarco', nome: 'Officina Di Marco Veicoli Industriali', tipo: 'officina', telefono: '0861 721456', referente: 'Sandro Di Marco', indirizzo: "Zona Industriale, Sant'Egidio alla Vibrata (TE)" },
    { k: 'giuliani', nome: 'Autofficina Giuliani', tipo: 'officina', telefono: '0861 803120', referente: 'Marco Giuliani', indirizzo: 'Via Nazionale 64, Nereto (TE)' },
    { k: 'carrozzeria', nome: 'Carrozzeria Vibrata', tipo: 'carrozzeria', telefono: '0861 750318', referente: 'Franco Ciarrocchi', indirizzo: 'Via Piane 12, Corropoli (TE)' },
    { k: 'gomme', nome: 'Pneumatici Adriatica', tipo: 'gommista', telefono: '085 4471209', referente: 'Davide Mancini', indirizzo: 'Via Tiburtina 210, Pescara' },
    { k: 'revisioni', nome: 'Centro Revisioni Val Vibrata', tipo: 'centro-revisioni', telefono: '0861 812044', indirizzo: 'Via Bonifica 8, Nereto (TE)' },
    { k: 'mctc', nome: 'Motorizzazione Civile di Teramo', tipo: 'ente', telefono: '0861 248100', indirizzo: 'Via Cona, Teramo' },
    { k: 'aci', nome: 'ACI — Delegazione di Nereto', tipo: 'ente', telefono: '0861 856032', indirizzo: 'Piazza Cavour 3, Nereto (TE)' },
    { k: 'generali', nome: 'Generali — Agenzia di Giulianova', tipo: 'assicurazione', telefono: '085 8003416', referente: 'Laura Di Felice', indirizzo: 'Lungomare Zara 40, Giulianova (TE)' },
    { k: 'tachi', nome: 'Tachi Service Abruzzo', tipo: 'officina', telefono: '085 9358812', referente: 'Roberto Pace', indirizzo: 'Zona Industriale, Montesilvano (PE)' },
    { k: 'medico', nome: 'Studio Medico del Lavoro Teramo', tipo: 'medico-competente', telefono: '0861 245566', referente: 'Dott.ssa Elena Rapagnà', indirizzo: 'Corso De Michetti 18, Teramo' },
    { k: 'formazione', nome: 'Formazione Sicura', tipo: 'consulente', telefono: '0861 411902', referente: 'Ilaria Sacchetti', indirizzo: 'Via Po 7, Teramo' },
    { k: 'antincendio', nome: 'Antincendio Adriatica', tipo: 'altro', telefono: '085 4214470', referente: 'Giorgio Rossetti', indirizzo: 'Via Raiale 96, Pescara' },
    { k: 'termo', nome: 'Termoidraulica Pavone', tipo: 'altro', telefono: '0861 857741', referente: 'Luigi Pavone', indirizzo: 'Via Roma 210, Nereto (TE)' },
    { k: 'commercialista', nome: 'Studio Commercialista Marcozzi', tipo: 'consulente', telefono: '0861 852210', referente: 'Dott. Paolo Marcozzi', indirizzo: 'Viale Europa 5, Nereto (TE)' },
    { k: 'dhollandia', nome: 'Dhollandia Service Centro Italia', tipo: 'officina', telefono: '085 9771230', referente: 'Sergio Pompa', indirizzo: 'Via Aterno 120, San Giovanni Teatino (CH)' },
  ],
  distributore: { k: 'distributore', nome: 'Distributore Nereto', tipo: 'altro', indirizzo: 'Via Nazionale 12, Nereto (TE)' },
  soggetti: SOGGETTI,
  meccanico: 'stefano',
  assegnazioni: [
    ['demo', 'fdemo', 0],
    ['luca', 'sway1', 0],
    ['paolo', 'sway2', 0],
    ['marco', 'daf', 0, 0.125],
    ['andrea', 'daf', 0.13],
    ['marco', 'ducato', 0.13],
    ['giulia', 'fuff', 0],
    ['andrea', 'krone', 0.13],
    ['luca', 'schmitz', 0],
  ],
  manuali: [
    ['stefano', 'Addetto antincendio'],
    ['giulia', 'Addetto al primo soccorso'],
    ['paolo', 'RLS'],
    ['ner', 'Controllo della cassetta di primo soccorso'],
    ['pes', 'Controllo della cassetta di primo soccorso'],
    ['ner', "Manutenzione dell'impianto termico"],
    ['pes', "Manutenzione dell'impianto termico"],
    ['ner', 'Controllo di efficienza energetica'],
    ['pes', 'Rinnovo periodico di conformità antincendio (CPI)'],
    ['azienda', 'Polizza RC verso terzi e prestatori di lavoro'],
    ['azienda', 'Polizza merci trasportate'],
    ['azienda', 'PEC'],
    ['azienda', 'Firma digitale'],
    ['azienda', 'Rimborso accise sul gasolio'],
  ],
  piano(s, controllo, c, r): Piano {
    const k = s.k;
    const p: Piano = { storia: null, importo: 0, riferimento: true };
    const nellAnno = () => c.dopoInizio(r.tra(0, 300));
    switch (controllo) {
      case 'Revisione annuale':
        return { ...p, storia: nellAnno(), importo: semi(k) ? 150 : 190, fornitore: semi(k) ? 'revisioni' : 'mctc', ...(k === 'sway2' ? { negativo: 'Usura eccessiva dei tamburi freno: da ripresentare dopo la riparazione' } : {}) };
      case 'Revisione':
        return { ...p, storia: k === 'fdemo' ? c.dopoInizio(-124) : k === 'ducato' ? c.dopoInizio(272) : null, importo: 80, fornitore: 'revisioni' };
      case 'Tassa automobilistica (bollo)':
        return { ...p, storia: nellAnno(), importo: pesante(k) ? 720 : semi(k) ? 410 : k === 'ducato' ? 290 : 210, fornitore: 'aci', riferimento: false };
      case 'Assicurazione RCA':
        return { ...p, storia: nellAnno(), importo: pesante(k) ? 3300 : semi(k) ? 880 : k === 'ducato' ? 1280 : 640, fornitore: 'generali' };
      case 'Controllo periodico del tachigrafo':
        return { ...p, storia: c.dopoInizio(30 + r.tra(0, 200)), importo: 180, fornitore: 'tachi', ...(k === 'sway1' ? { rinvio: 'Officina autorizzata al completo fino a fine mese' } : {}) };
      case "Scarico dati dell'unità di bordo":
        return { ...p, storia: c.dopoInizio(92 + r.tra(0, 60)), manodopera: [['giulia', 0.5]], riferimento: false };
      case 'Tagliando':
        if (pesante(k)) return { ...p, tagliando: 64000, importo: 1100, fornitore: 'dimarco', misto: 0.25 };
        return { ...p, tagliando: k === 'ducato' ? 32000 : 16000, importo: k === 'ducato' ? 420 : 260, fornitore: 'giuliani', interno: 0.5 };
      case 'Visita medica periodica':
        return { ...p, storia: nellAnno(), importo: 70, fornitore: 'medico' };
      case 'Accertamento di assenza di tossicodipendenza':
        return { ...p, storia: nellAnno(), importo: 90, fornitore: 'medico' };
      case 'Scarico dati della carta del conducente':
        return { ...p, storia: c.daOggi(-157 + r.tra(0, 20)), manodopera: [['giulia', 0.25]], riferimento: false };
      case 'RLS':
        return { ...p, storia: c.dopoInizio(80), importo: 220, fornitore: 'formazione' };
      case 'Controllo periodico dei presidi antincendio':
        return { ...p, storia: c.dopoInizio(r.tra(0, 150)), importo: k === 'pes' ? 190 : 140, fornitore: 'antincendio' };
      case "Manutenzione dell'impianto termico":
        return { ...p, storia: c.dopoInizio(r.tra(30, 200)), importo: 180, fornitore: 'termo' };
      case 'Controllo della cassetta di primo soccorso':
        return { ...p, storia: c.dopoInizio(242 + r.tra(0, 50)), manodopera: [['stefano', 0.25]], riferimento: false };
      case 'Manutenzione e controllo':
        return { ...p, storia: c.dopoInizio(129), importo: 380, fornitore: 'dhollandia' };
      case 'Quota annuale Albo autotrasportatori':
        return { ...p, storia: c.dopoInizio(60), importo: 260 };
      case 'REN — dimostrazione della capacità finanziaria':
        return { ...p, storia: c.dopoInizio(180), importo: 600, fornitore: 'commercialista' };
      case 'Riunione periodica di prevenzione':
        return { ...p, storia: c.dopoInizio(111), importo: 400, fornitore: 'formazione' };
      case 'Polizza RC verso terzi e prestatori di lavoro':
        return { ...p, storia: c.dopoInizio(150), importo: 2600, fornitore: 'generali' };
      case 'Polizza merci trasportate':
        return { ...p, storia: c.dopoInizio(241), importo: 1800, fornitore: 'generali' };
      case 'PEC':
        return { ...p, storia: c.dopoInizio(75), importo: 48, riferimento: false };
      case 'Rimborso accise sul gasolio':
        return { ...p, storia: c.dopoInizio(91), importo: 120, fornitore: 'commercialista' };
      default:
        return p;
    }
  },
  futuro: {
    'CQC merci': (c, r) => c.daOggi(116 + r.tra(0, 900)),
    'Patente C / CE': (c, r) => c.daOggi(71 + r.tra(0, 1100)),
    'Carta tachigrafica del conducente': (c, r) => c.daOggi(177 + r.tra(0, 900)),
    'Formazione dei lavoratori': (c, r) => c.daOggi(88 + r.tra(0, 1000)),
    'Visita medica dei videoterminalisti': c => c.daOggi(709),
    'Controllo di efficienza energetica': c => c.daOggi(237),
    'Rinnovo periodico di conformità antincendio (CPI)': c => c.daOggi(695),
    'Addetto antincendio': c => c.daOggi(892),
    'Addetto al primo soccorso': c => c.daOggi(21),
    'Firma digitale': c => c.daOggi(98),
  },
  lascia: ['demo|Formazione dei lavoratori', 'stefano|Formazione dei lavoratori', 'azienda|Valutazione degli agenti fisici'],
  stati: {
    'fuff|Revisione': c => c.daOggi(-25), // scaduta
    'andrea|Visita medica periodica': c => c.daOggi(-12), // scaduta
    'pes|Controllo periodico dei presidi antincendio': c => c.daOggi(-40), // scaduta
    "daf|Scarico dati dell'unità di bordo": c => c.daOggi(-6), // scaduta
    'ducato|Assicurazione RCA': c => c.daOggi(-6), // in tolleranza
    'azienda|Polizza merci trasportate': c => c.daOggi(-3), // in tolleranza
    'sway2|Tassa automobilistica (bollo)': c => c.daOggi(5), // entro 8 giorni
    'luca|Scarico dati della carta del conducente': c => c.daOggi(3), // entro 8 giorni
    'fdemo|Tassa automobilistica (bollo)': c => c.daOggi(20), // entro 32 giorni
    'paolo|Carta tachigrafica del conducente': c => c.daOggi(27), // entro 32 giorni
  },
  guastiRiparati: [
    { k: 'sway1', titolo: 'Sostituzione frizione', descrizione: 'Slitta in salita a pieno carico', quando: 0.19, fornitore: 'dimarco', importo: 2850 },
    { k: 'daf', titolo: 'Perdita aria impianto frenante', descrizione: 'Calo di pressione a veicolo fermo', quando: 0.29, fornitore: 'dimarco', importo: 640, ore: 2 },
    { k: 'ducato', titolo: 'Specchietto destro rotto', descrizione: 'Urto in retromarcia nel piazzale', quando: 0.43, fornitore: 'carrozzeria', importo: 180 },
    { k: 'schmitz', titolo: 'Gruppo frigo in avaria', descrizione: 'Non mantiene la temperatura sotto i 4 °C', quando: 0.54, fornitore: 'dimarco', importo: 1450 },
    { k: 'sway2', titolo: 'Foratura pneumatico asse posteriore', descrizione: 'Pneumatico sostituito sul posto', quando: 0.65, fornitore: 'gomme', importo: 420 },
    { k: 'panda', titolo: 'Spia motore accesa', descrizione: 'Sensore di pressione sostituito internamente', quando: 0.76, importo: 64, ore: 1.5 },
    { k: 'sway1', titolo: 'Paraurti danneggiato in manovra', descrizione: 'Urto contro la colonnina in banchina', quando: 0.9, fornitore: 'carrozzeria', importo: 960 },
  ],
  guastiAperti: [
    { k: 'daf', titolo: 'Centralina del cambio in errore', descrizione: 'Il cambio resta in folle, codice errore sul cruscotto. Mezzo fermo in piazzale.', bloccaUso: true, entroGiorni: 2 },
    { k: 'ducato', titolo: 'Rumore dalle sospensioni anteriori', descrizione: 'Colpi sulle buche, lato destro', bloccaUso: false, entroGiorni: 6 },
  ],
  segnalazioni: [
    ['demo', 'Scarico dati della carta del conducente', -1, 'Scaricata in sede con il lettore, file salvato'],
    ['fdemo', 'Tagliando', -2, 'Fatto da Autofficina Giuliani, fattura consegnata in ufficio'],
  ],
  rifornimenti: {
    sway1: { consumo: 30, pieno: 420, prezzo: 1.72, adblue: true, pedaggi: [180, 320] },
    sway2: { consumo: 30, pieno: 420, prezzo: 1.72, adblue: true, pedaggi: [180, 320] },
    // il DAF consuma di più: l'Analisi lo segnala sulla sua categoria
    daf: { consumo: 39, pieno: 420, prezzo: 1.72, adblue: true, pedaggi: [180, 320] },
    ducato: { consumo: 9.5, pieno: 70, prezzo: 1.74, pedaggi: [24, 64], pedaggiOgni: 3 },
    fdemo: { consumo: 9.5, pieno: 70, prezzo: 1.74, pedaggi: [24, 64], pedaggiOgni: 3 },
    fuff: { consumo: 9.5, pieno: 70, prezzo: 1.74, pedaggi: [24, 64], pedaggiOgni: 3 },
    panda: { consumo: 6.2, pieno: 38, prezzo: 1.86 },
    schmitz: { lavaggi: true },
    krone: { lavaggi: true },
  },
  costi: [
    {
      anno: -1,
      stato: 'consuntivo',
      voci: { personale: 180000, struttura: 70000, servizi: 32000, consulenze: 11000, finanziari: 30000, altro: 8000 },
      oreServizio: 6200,
      kmAnnui: 389400,
      quotaMezzi: 82,
      ricavi: 448000,
    },
    {
      anno: 0,
      stato: 'preventivo',
      voci: { personale: 196000, struttura: 64000, servizi: 24000, consulenze: 12000, finanziari: 30000, altro: 10000 },
      oreServizio: 6400,
      kmAnnui: 400000,
      quotaMezzi: 80,
      ricavi: 480000,
    },
  ],
  stime: [
    { descrizione: 'Nereto → Monaco di Baviera', richiesta: { tipo: 'km', km: 870, kmAutostrada: 800, oreAggiuntive: 10, ritornoAVuoto: false, mezzo: 'sway1', persona: 'luca' }, prezzo: 2100, reale: 1980 },
    { descrizione: 'Distribuzione giornaliera Pescara', richiesta: { tipo: 'ore', oreLavoro: 9, km: 140, mezzo: 'ducato', persona: 'marco' }, prezzo: 420 },
    { descrizione: 'Nereto → Milano, bilico frigo', richiesta: { tipo: 'km', km: 560, kmAutostrada: 520, pernottamenti: 1, mezzo: 'daf', persona: 'andrea' } },
  ],
  documenti: ['sway1|Tagliando', 'daf|Revisione annuale', 'ducato|Assicurazione RCA'],
};
