// =============================================================================
// Demo — settore Movimento terra ed edilizia (fase 5, ADR117)
// =============================================================================
// Un'impresa edile e di movimento terra in Val Vibrata: sede con uffici, deposito
// mezzi e due cantieri aperti (una scuola e una lottizzazione), sette persone,
// escavatori, pala, telescopico, gru a torre, gru su autocarro, piattaforma
// aerea, due autocarri, un pick-up e un'auto di cantiere. Le macchine lavorano a
// ore motore, con la stagione dei cantieri: poco a gennaio, fermi ad agosto.
// Alla fine: 4 scadute, 2 in tolleranza, 2 entro 8 giorni, 2 entro 32.
// =============================================================================
import type { DefinizioneSettore, Piano, VoceSoggetto } from '../tipi';

/** Ore delle macchine mese per mese (gennaio…dicembre): cantieri chiusi ad agosto */
const STAGIONE_CANTIERI = [2, 4, 6, 8, 8, 8, 8, 2, 8, 8, 6, 2];

const SOGGETTI: readonly VoceSoggetto[] = [
  // sedi
  { k: 'sede', tipo: 'sede', nome: 'Sede e uffici', categoria: 'Uffici', identificativo: 'SED', dati: c => ({ indirizzo: 'Via Bonifica 64', comune: 'Nereto', cap: '64015', provincia: 'TE', conformitaImpianto: c.annoFa(11, 2, 18) }) },
  { k: 'deposito', tipo: 'sede', nome: 'Deposito mezzi', categoria: 'Magazzini e capannoni', identificativo: 'DEP', dati: c => ({ indirizzo: 'Zona Industriale, Via Vibrata 32', comune: 'Nereto', cap: '64015', provincia: 'TE', conformitaImpianto: c.annoFa(8, 5, 6) }) },
  { k: 'scuola', tipo: 'sede', nome: 'Cantiere scuola di Corropoli', categoria: 'Cantieri', identificativo: 'C-SCU', dati: () => ({ indirizzo: 'Via delle Scuole 4', comune: 'Corropoli', cap: '64013', provincia: 'TE' }) },
  { k: 'lotti', tipo: 'sede', nome: "Cantiere lottizzazione Sant'Omero", categoria: 'Cantieri', identificativo: 'C-LOT', dati: () => ({ indirizzo: 'Contrada Case Alte', comune: "Sant'Omero", cap: '64027', provincia: 'TE' }) },
  // persone
  { k: 'titolare', tipo: 'persona', nome: 'Marco Di Sabatino', categoria: 'Personale operativo', sede: 'sede', costoOrario: 40, dati: c => ({ nascita: c.annoFa(55, 6, 2), assunzione: c.annoFa(24, 1, 1), mansione: 'Titolare e direttore tecnico' }) },
  { k: 'antonio', tipo: 'persona', nome: 'Antonio Cichetti', categoria: 'Personale operativo', sede: 'scuola', costoOrario: 34, dati: c => ({ nascita: c.annoFa(47, 9, 14), assunzione: c.annoFa(16, 3, 1), mansione: 'Capocantiere', telefono: '348 1024096' }) },
  { k: 'demo', tipo: 'persona', nome: 'Demo Utente', categoria: 'Personale operativo', sede: 'lotti', addetto: true, costoOrario: 30, dati: c => ({ nascita: c.annoFa(38, 2, 25), assunzione: c.annoFa(8, 4, 1), mansione: 'Escavatorista' }) },
  { k: 'paolo', tipo: 'persona', nome: 'Paolo Ferretti', categoria: 'Personale operativo', sede: 'scuola', costoOrario: 32, dati: c => ({ nascita: c.annoFa(44, 11, 7), assunzione: c.annoFa(12, 6, 1), mansione: 'Gruista', telefono: '339 2560128' }) },
  { k: 'enzo', tipo: 'persona', nome: 'Enzo Marinelli', categoria: 'Personale operativo', sede: 'deposito', costoOrario: 28, dati: c => ({ nascita: c.annoFa(51, 4, 19), assunzione: c.annoFa(14, 9, 1), mansione: 'Autista di autocarro' }) },
  { k: 'mirko', tipo: 'persona', nome: 'Mirko Censori', categoria: 'Personale operativo', sede: 'lotti', costoOrario: 25, dati: c => ({ nascita: c.annoFa(29, 8, 30), assunzione: c.annoFa(3, 3, 1), mansione: 'Operaio edile' }) },
  { k: 'laura', tipo: 'persona', nome: 'Laura Di Giacomo', categoria: "Personale d'ufficio", sede: 'sede', costoOrario: 25, dati: c => ({ nascita: c.annoFa(39, 1, 11), assunzione: c.annoFa(10, 2, 1), mansione: 'Impiegata tecnico-amministrativa' }) },
  // macchine a ore, con la stagione dei cantieri
  { k: 'escav', tipo: 'macchina', nome: 'Escavatore cingolato 22 t', categoria: 'Macchine movimento terra', identificativo: 'EC-220', sede: 'lotti', uso: { unita: 'ore', iniziale: 6400, mensile: 96, stagione: STAGIONE_CANTIERI }, possesso: { modo: 'leasing', canone: 2100, dal: c => c.annoFa(3, 2, 1) }, dati: c => ({ marca: 'Komatsu', modello: 'PC210LC', fabbricazione: c.annoFa(4, 1, 1), messaInServizio: c.annoFa(3, 2, 1) }) },
  { k: 'mini', tipo: 'macchina', nome: 'Miniescavatore 5 t', categoria: 'Macchine movimento terra', identificativo: 'ME-057', sede: 'scuola', uso: { unita: 'ore', iniziale: 2100, mensile: 64, stagione: STAGIONE_CANTIERI }, possesso: { modo: 'acquisto', prezzo: 64000, anni: 8, valoreFinale: 16000, dal: c => c.annoFa(4, 4, 1) }, dati: c => ({ marca: 'Kubota', modello: 'KX057-5', fabbricazione: c.annoFa(4, 3, 1), messaInServizio: c.annoFa(4, 4, 1) }) },
  { k: 'pala', tipo: 'macchina', nome: 'Pala gommata', categoria: 'Macchine movimento terra', identificativo: 'PG-060', sede: 'lotti', uso: { unita: 'ore', iniziale: 4800, mensile: 48, stagione: STAGIONE_CANTIERI }, possesso: { modo: 'acquisto', prezzo: 96000, anni: 10, valoreFinale: 20000, dal: c => c.annoFa(6, 5, 1) }, dati: c => ({ marca: 'Volvo', modello: 'L60H', fabbricazione: c.annoFa(6, 4, 1), messaInServizio: c.annoFa(6, 5, 1) }) },
  { k: 'tele', tipo: 'macchina', nome: 'Telescopico da cantiere', categoria: 'Carrelli a braccio telescopico', identificativo: 'TL-1024', sede: 'scuola', uso: { unita: 'ore', iniziale: 1800, mensile: 32, stagione: STAGIONE_CANTIERI }, possesso: { modo: 'noleggio', canone: 1280 }, dati: c => ({ marca: 'Manitou', modello: 'MT 1440', fabbricazione: c.annoFa(3, 6, 1), messaInServizio: c.annoFa(2, 3, 1) }) },
  { k: 'gru', tipo: 'macchina', nome: 'Gru a torre', categoria: 'Gru a torre', identificativo: 'GT-0032', sede: 'scuola', possesso: { modo: 'acquisto', prezzo: 128000, anni: 16, valoreFinale: 16000, dal: c => c.annoFa(9, 3, 1) }, dati: c => ({ marca: 'Potain', modello: 'MDT 219', fabbricazione: c.annoFa(9, 2, 1), messaInServizio: c.annoFa(9, 3, 1) }) },
  { k: 'grua', tipo: 'macchina', nome: 'Gru su autocarro', categoria: 'Gru su autocarro', identificativo: 'GA-0165', sede: 'deposito', uso: { unita: 'ore', iniziale: 1500, mensile: 24, stagione: STAGIONE_CANTIERI }, dati: c => ({ marca: 'Fassi', modello: 'F165A', fabbricazione: c.annoFa(5, 7, 1), messaInServizio: c.annoFa(5, 9, 1) }) },
  { k: 'ple', tipo: 'macchina', nome: 'Piattaforma aerea a pantografo', categoria: 'Piattaforme di lavoro mobili elevabili (PLE)', identificativo: 'PLE-012', sede: 'scuola', uso: { unita: 'ore', iniziale: 900, mensile: 16, stagione: STAGIONE_CANTIERI }, possesso: { modo: 'acquisto', prezzo: 24000, anni: 8, valoreFinale: 4000, dal: c => c.annoFa(4, 10, 1) }, dati: c => ({ marca: 'Genie', modello: 'GS-3246', fabbricazione: c.annoFa(4, 9, 1), messaInServizio: c.annoFa(4, 10, 1) }) },
  // veicoli su strada (km)
  { k: 'camion', tipo: 'veicolo', nome: 'Autocarro ribaltabile 4 assi', categoria: 'Autocarri oltre 3,5 t e trattori stradali', identificativo: 'GK512RB', sede: 'deposito', uso: { unita: 'km', iniziale: 182000, mensile: 3072 }, possesso: { modo: 'acquisto', prezzo: 148000, anni: 10, valoreFinale: 32000, dal: c => c.annoFa(5, 2, 1) }, dati: c => ({ marca: 'Iveco', modello: 'Trakker 410', immatricolazione: c.annoFa(5, 2, 20), alimentazione: 'gasolio', massa: 32 }) },
  { k: 'camion2', tipo: 'veicolo', nome: 'Autocarro con gru', categoria: 'Autocarri oltre 3,5 t e trattori stradali', identificativo: 'GE256GR', sede: 'deposito', uso: { unita: 'km', iniziale: 96000, mensile: 1536 }, possesso: { modo: 'acquisto', prezzo: 112000, anni: 10, valoreFinale: 24000, dal: c => c.annoFa(5, 9, 1) }, dati: c => ({ marca: 'Mercedes-Benz', modello: 'Arocs 2636', immatricolazione: c.annoFa(5, 9, 12), alimentazione: 'gasolio', massa: 26 }) },
  { k: 'pickup', tipo: 'veicolo', nome: 'Pick-up di cantiere', categoria: 'Furgoni e autocarri fino a 3,5 t', identificativo: 'GG064PK', sede: 'sede', uso: { unita: 'km', iniziale: 72000, mensile: 2560 }, possesso: { modo: 'acquisto', prezzo: 38000, anni: 8, valoreFinale: 10000 }, dati: c => ({ marca: 'Ford', modello: 'Ranger 2.0', immatricolazione: c.annoFa(4, 3, 8), alimentazione: 'gasolio' }) },
  // l'auto resta senza costo di possesso: si vede il costo "parziale"
  { k: 'auto', tipo: 'veicolo', nome: 'Auto del capocantiere', categoria: 'Autovetture', identificativo: 'GB128AU', sede: 'scuola', uso: { unita: 'km', iniziale: 58000, mensile: 2048 }, dati: c => ({ marca: 'Fiat', modello: 'Panda 4x4', immatricolazione: c.annoFa(5, 6, 3), alimentazione: 'benzina' }) },
  // attrezzature
  { k: 'imbr', tipo: 'attrezzatura', nome: 'Imbracature anticaduta (kit da 4)', categoria: 'DPI anticaduta', identificativo: 'DPI-004', sede: 'scuola', dati: c => ({ marca: 'Kong', modello: 'Ventura', fabbricazione: c.annoFa(2, 2, 1), messaInServizio: c.annoFa(2, 3, 1), ubicazione: 'Baracca di cantiere' }) },
  { k: 'est1', tipo: 'attrezzatura', nome: 'Estintore a polvere 6 kg', categoria: 'Estintori a polvere', identificativo: 'EST-0128', sede: 'deposito', dati: c => ({ marca: 'Gloria', modello: 'PD6GA', fabbricazione: c.annoFa(3, 5, 10), messaInServizio: c.annoFa(3, 6, 1), ubicazione: 'Deposito, vicino alla cisterna' }) },
];

const terra = (k: string) => ['escav', 'mini', 'pala'].includes(k);
const pesante = (k: string) => k === 'camion' || k === 'camion2';

export const edilizia: DefinizioneSettore = {
  chiave: 'edilizia',
  nome: 'Movimento terra ed edilizia',
  seme: 3307,
  modelli: ['base', 'edilizia'],
  azienda: {
    categoria: 'Azienda',
    identificativo: '02048163264',
    dati: { codiceFiscale: '02048163264', pec: 'impresa@pec.costruzioni.example.it', indirizzo: 'Via Bonifica 64, Nereto (TE)' },
  },
  fornitori: [
    { k: 'concessionario', nome: 'Movimento Terra Service Adriatica', tipo: 'officina', telefono: '085 4472180', referente: 'Stefano Pace', indirizzo: 'Via Aterno 256, San Giovanni Teatino (CH)' },
    { k: 'officina', nome: 'Officina Veicoli Industriali Vibrata', tipo: 'officina', telefono: '0861 857320', referente: 'Gianni Taraschi', indirizzo: 'Zona Industriale, Nereto (TE)' },
    { k: 'gomme', nome: 'Pneumatici Industriali Teramani', tipo: 'gommista', telefono: '0861 210448', referente: 'Fabio Quaranta', indirizzo: 'Via Po 128, Teramo' },
    { k: 'sollevamento', nome: 'Assistenza Gru e Piattaforme Abruzzo', tipo: 'officina', telefono: '085 9067312', referente: 'Ing. Michele Rapino', indirizzo: 'Via Nazionale 16, Montesilvano (PE)' },
    { k: 'verifiche', nome: 'Organismo Verifiche Adriatico', tipo: 'altro', telefono: '085 4310512', referente: 'Ing. Carlo Mattucci', indirizzo: 'Via Nazionale Adriatica 64, Montesilvano (PE)' },
    { k: 'mctc', nome: 'Motorizzazione Civile di Teramo', tipo: 'ente', telefono: '0861 248100', indirizzo: 'Via Cona, Teramo' },
    { k: 'revisioni', nome: 'Centro Revisioni Val Vibrata', tipo: 'centro-revisioni', telefono: '0861 812044', indirizzo: 'Via Bonifica 8, Nereto (TE)' },
    { k: 'assicurazione', nome: 'Agenzia Assicurazioni Corso Teramo', tipo: 'assicurazione', telefono: '0861 245980', referente: 'Elisa Ferretti', indirizzo: 'Corso San Giorgio 64, Teramo' },
    { k: 'medico', nome: 'Studio Medico del Lavoro Teramo', tipo: 'medico-competente', telefono: '0861 245566', referente: 'Dott.ssa Elena Rapagnà', indirizzo: 'Corso De Michetti 18, Teramo' },
    { k: 'formazione', nome: 'Centro Formazione Sicurezza Cantieri', tipo: 'consulente', telefono: '0861 413512', referente: 'Ilaria Sacchetti', indirizzo: 'Viale Crispi 64, Teramo' },
    { k: 'sicurezza', nome: 'DPI Service Abruzzo', tipo: 'altro', telefono: '085 4214096', referente: 'Roberto Del Papa', indirizzo: 'Via Tiburtina 320, Pescara' },
    { k: 'antincendio', nome: 'Antincendio Adriatica', tipo: 'altro', telefono: '085 4214470', referente: 'Giorgio Rossetti', indirizzo: 'Via Raiale 96, Pescara' },
    { k: 'termo', nome: 'Termoidraulica Pavone', tipo: 'altro', telefono: '0861 857741', referente: 'Luigi Pavone', indirizzo: 'Via Roma 210, Nereto (TE)' },
    { k: 'commercialista', nome: 'Studio Commercialista Marcozzi', tipo: 'consulente', telefono: '0861 852210', referente: 'Dott. Paolo Marcozzi', indirizzo: 'Viale Europa 5, Nereto (TE)' },
    { k: 'leasing', nome: 'Leasing Macchine Edili — Banca del Territorio', tipo: 'altro', telefono: '0861 856001', indirizzo: 'Piazza Cavour 9, Nereto (TE)' },
  ],
  distributore: { k: 'distributore', nome: 'Carburanti Vibrata', tipo: 'altro', indirizzo: 'Via Bonifica 2, Nereto (TE)' },
  soggetti: SOGGETTI,
  meccanico: 'enzo',
  assegnazioni: [
    ['demo', 'escav', 0],
    ['mirko', 'mini', 0.5],
    ['antonio', 'auto', 0],
    ['enzo', 'camion', 0],
    ['paolo', 'camion2', 0],
    ['titolare', 'pickup', 0],
  ],
  manuali: [
    ['demo', 'Abilitazione macchine movimento terra'],
    ['antonio', 'Abilitazione macchine movimento terra'],
    ['mirko', 'Abilitazione macchine movimento terra'],
    ['paolo', 'Abilitazione gru per autocarro'],
    ['paolo', 'Abilitazione gru a torre'],
    ['paolo', 'Abilitazione PLE'],
    ['mirko', 'Abilitazione PLE'],
    ['paolo', "Addestramento all'uso dei DPI anticaduta"],
    ['mirko', "Addestramento all'uso dei DPI anticaduta"],
    ['antonio', 'Montaggio e smontaggio ponteggi'],
    ['mirko', 'Montaggio e smontaggio ponteggi'],
    ['antonio', 'Preposto'],
    ['antonio', 'Addetto antincendio'],
    ['laura', 'Addetto al primo soccorso'],
    ['enzo', 'RLS'],
    ['titolare', 'Datore di lavoro'],
    ['sede', "Manutenzione dell'impianto termico"],
    ['sede', 'Controllo di efficienza energetica'],
    ['azienda', 'Polizza RC verso terzi e prestatori di lavoro'],
    ['azienda', 'PEC'],
    ['azienda', 'Firma digitale'],
    ['azienda', 'Rata di mutuo o leasing'],
    ['azienda', 'Contratto o abbonamento con disdetta'],
  ],
  piano(s, controllo, c, r): Piano {
    const k = s.k;
    const p: Piano = { storia: null, importo: 0, riferimento: true };
    const nellAnno = () => c.dopoInizio(r.tra(0, 300));
    switch (controllo) {
      case 'Assicurazione RCA':
        return { ...p, storia: nellAnno(), importo: k === 'camion' ? 2400 : k === 'camion2' ? 2200 : k === 'pickup' ? 980 : 640, fornitore: 'assicurazione' };
      case 'Revisione annuale':
        return { ...p, storia: nellAnno(), importo: 190, fornitore: 'mctc', ...(k === 'camion2' ? { negativo: 'Luci di ingombro non funzionanti: da ripresentare dopo la riparazione' } : {}) };
      case 'Revisione':
        return { ...p, storia: k === 'pickup' ? c.dopoInizio(180) : null, importo: 80, fornitore: 'revisioni' };
      case 'Tassa automobilistica (bollo)':
        return { ...p, storia: nellAnno(), importo: k === 'camion' ? 560 : k === 'camion2' ? 520 : 240, riferimento: false };
      case 'Tagliando':
        if (pesante(k)) return { ...p, tagliando: 64000, importo: 1100, fornitore: 'officina', misto: 0.25 };
        return { ...p, tagliando: k === 'pickup' ? 32000 : 16000, importo: k === 'pickup' ? 420 : 260, fornitore: 'officina', interno: 0.25 };
      case 'Manutenzione programmata':
        // movimento terra: ogni 512 ore o un anno; gru e piattaforma: una volta l'anno
        if (terra(k)) return { ...p, tagliando: 512, importo: k === 'escav' ? 980 : k === 'pala' ? 860 : 520, fornitore: 'concessionario', interno: 0.25, misto: 0.25 };
        return { ...p, storia: nellAnno(), importo: k === 'gru' ? 640 : 420, fornitore: 'sollevamento' };
      case 'Verifica periodica — sollevamento mobile, edilizia':
        return { ...p, storia: nellAnno(), importo: 260, fornitore: 'verifiche' };
      case 'Verifica periodica gru a torre':
        return { ...p, storia: c.dopoInizio(120), importo: 380, fornitore: 'verifiche' };
      case 'Verifica periodica PLE':
        return { ...p, storia: c.dopoInizio(90), importo: 180, fornitore: 'verifiche', rinvio: 'Verificatore senza date libere fino al mese prossimo' };
      case 'Verifica periodica carrelli telescopici':
        return { ...p, storia: nellAnno(), importo: 220, fornitore: 'verifiche' };
      case 'Controllo trimestrale di funi e catene':
        // lo fa il gruista, a vista
        return { ...p, storia: c.dopoInizio(r.tra(0, 60)), manodopera: [['paolo', 0.5]], riferimento: false };
      case 'Ispezione periodica':
        return { ...p, storia: c.dopoInizio(60), importo: 120, fornitore: 'sicurezza' };
      case 'Controllo periodico dei presidi antincendio':
        return { ...p, storia: c.dopoInizio(r.tra(0, 150)), importo: k === 'deposito' ? 140 : 110, fornitore: 'antincendio' };
      case "Manutenzione dell'impianto termico":
        return { ...p, storia: c.dopoInizio(r.tra(30, 200)), importo: 160, fornitore: 'termo' };
      case 'Controllo della cassetta di primo soccorso':
        return { ...p, storia: c.dopoInizio(242 + r.tra(0, 50)), manodopera: [[k === 'scuola' || k === 'lotti' ? 'antonio' : 'laura', 0.25]], riferimento: false };
      case 'Visita medica periodica':
        return { ...p, storia: nellAnno(), importo: 70, fornitore: 'medico' };
      case 'Preposto':
        return { ...p, storia: c.dopoInizio(60), importo: 180, fornitore: 'formazione' };
      case 'RLS':
        return { ...p, storia: c.dopoInizio(80), importo: 220, fornitore: 'formazione' };
      case 'Riunione periodica di prevenzione':
        return { ...p, storia: c.dopoInizio(111), importo: 320, fornitore: 'formazione' };
      case 'Polizza RC verso terzi e prestatori di lavoro':
        return { ...p, storia: c.dopoInizio(150), importo: 3800, fornitore: 'assicurazione' };
      case 'PEC':
        return { ...p, storia: c.dopoInizio(75), importo: 48, riferimento: false };
      case 'Rata di mutuo o leasing':
        // la rata del leasing dell'escavatore, ogni mese
        return { ...p, storia: c.dopoInizio(10), importo: 2100, fornitore: 'leasing', riferimento: false };
      default:
        return p;
    }
  },
  futuro: {
    'Formazione dei lavoratori': (c, r) => c.daOggi(88 + r.tra(0, 1000)),
    'Visita medica dei videoterminalisti': c => c.daOggi(709),
    'Abilitazione macchine movimento terra': (c, r) => c.daOggi(64 + r.tra(0, 1024)),
    'Abilitazione gru per autocarro': (c, r) => c.daOggi(128 + r.tra(0, 1024)),
    'Abilitazione gru a torre': (c, r) => c.daOggi(128 + r.tra(0, 1024)),
    'Abilitazione PLE': (c, r) => c.daOggi(256 + r.tra(0, 1024)),
    "Addestramento all'uso dei DPI anticaduta": (c, r) => c.daOggi(64 + r.tra(0, 256)),
    'Montaggio e smontaggio ponteggi': (c, r) => c.daOggi(256 + r.tra(0, 1024)),
    'Controllo di efficienza energetica': c => c.daOggi(301),
    'Addetto antincendio': c => c.daOggi(892),
    'Addetto al primo soccorso': c => c.daOggi(412),
    'Datore di lavoro': c => c.daOggi(640),
    'Firma digitale': c => c.daOggi(98),
    'Contratto o abbonamento con disdetta': c => c.daOggi(156),
  },
  lascia: ['titolare|Formazione dei lavoratori', 'azienda|Valutazione degli agenti fisici'],
  stati: {
    'camion|Revisione annuale': c => c.daOggi(-12), // scaduta
    'gru|Verifica periodica gru a torre': c => c.daOggi(-6), // scaduta
    'mirko|Visita medica periodica': c => c.daOggi(-9), // scaduta
    'imbr|Ispezione periodica': c => c.daOggi(-20), // scaduta
    'pickup|Assicurazione RCA': c => c.daOggi(-4), // in tolleranza
    'azienda|Polizza RC verso terzi e prestatori di lavoro': c => c.daOggi(-3), // in tolleranza
    'grua|Verifica periodica — sollevamento mobile, edilizia': c => c.daOggi(5), // entro 8 giorni
    'paolo|Abilitazione gru per autocarro': c => c.daOggi(7), // entro 8 giorni
    "scuola|Verifica dell'impianto di messa a terra — biennale": c => c.daOggi(20), // entro 32 giorni
    'ple|Verifica periodica PLE': c => c.daOggi(27), // entro 32 giorni
  },
  guastiRiparati: [
    { k: 'escav', titolo: 'Tubo idraulico del braccio scoppiato', descrizione: 'Tubo sostituito in cantiere dal concessionario', quando: 0.12, fornitore: 'concessionario', importo: 640, ore: 1 },
    { k: 'pala', titolo: 'Pneumatico anteriore tagliato', descrizione: 'Taglio sul fianco, pneumatico sostituito', quando: 0.3, fornitore: 'gomme', importo: 1180 },
    { k: 'mini', titolo: 'Cingolo allentato e rullo usurato', descrizione: 'Tensionamento del cingolo e rullo inferiore sostituito', quando: 0.44, fornitore: 'concessionario', importo: 860 },
    { k: 'camion', titolo: 'Pompa del ribaltabile che perde', descrizione: 'Guarnizioni della pompa sostituite', quando: 0.58, fornitore: 'officina', importo: 720, ore: 1 },
    { k: 'ple', titolo: 'Sensore di inclinazione in allarme', descrizione: 'Sensore ricalibrato, piattaforma ricollaudata', quando: 0.71, fornitore: 'sollevamento', importo: 380 },
    { k: 'pickup', titolo: 'Batteria scarica, non parte', descrizione: 'Batteria sostituita in deposito', quando: 0.85, importo: 160, ore: 0.5 },
  ],
  guastiAperti: [
    { k: 'grua', titolo: "Perdita d'olio dal cilindro di sfilo", descrizione: 'Gru ferma in deposito in attesa del tecnico', bloccaUso: true, entroGiorni: 4 },
    { k: 'tele', titolo: 'Cicalino di retromarcia guasto', descrizione: 'Funziona a tratti: da controllare il contatto', bloccaUso: false, entroGiorni: 8 },
  ],
  segnalazioni: [
    ['escav', 'Manutenzione programmata', -2, 'Ingrassaggio e controllo dei livelli fatti in cantiere'],
    ['demo', 'Visita medica periodica', -1, 'Visita fatta dal medico competente: idoneo'],
  ],
  rifornimenti: {
    // gasolio per autotrazione: l/h per le macchine a ore
    escav: { consumo: 14, pieno: 320, prezzo: 1.72 },
    mini: { consumo: 5, pieno: 64, prezzo: 1.72 },
    pala: { consumo: 10, pieno: 160, prezzo: 1.72 },
    tele: { consumo: 6, pieno: 128, prezzo: 1.72 },
    camion: { consumo: 38, pieno: 300, prezzo: 1.72, adblue: true, lavaggi: true },
    camion2: { consumo: 34, pieno: 256, prezzo: 1.72, adblue: true },
    pickup: { consumo: 9, pieno: 80, prezzo: 1.72, pedaggi: [8, 32], pedaggiOgni: 4 },
    auto: { consumo: 6.5, pieno: 32, prezzo: 1.84 },
  },
  costi: [
    {
      anno: -1,
      stato: 'consuntivo',
      voci: { personale: 352000, struttura: 64000, servizi: 48000, consulenze: 16000, finanziari: 26000, altro: 16000 },
      oreServizio: 8192,
      kmAnnui: 64000,
      quotaMezzi: 64,
      ricavi: 1120000,
    },
    {
      anno: 0,
      stato: 'preventivo',
      voci: { personale: 364000, struttura: 64000, servizi: 46000, consulenze: 16000, finanziari: 28000, altro: 16000 },
      oreServizio: 8192,
      kmAnnui: 64000,
      quotaMezzi: 64,
      ricavi: 1180000,
    },
  ],
  stime: [
    { descrizione: 'Scavo di sbancamento per una villetta', richiesta: { tipo: 'ore', oreLavoro: 16, km: 24, mezzo: 'escav', persona: 'demo' }, prezzo: 2400 },
    { descrizione: 'Sollevamento con autogru, mezza giornata', richiesta: { tipo: 'ore', oreLavoro: 4, km: 32, mezzo: 'camion2', persona: 'paolo' }, prezzo: 520, reale: 480 },
    { descrizione: 'Trasporto inerti in discarica, 4 viaggi', richiesta: { tipo: 'km', km: 128, oreAggiuntive: 4, mezzo: 'camion', persona: 'enzo' } },
  ],
  documenti: ['escav|Manutenzione programmata', 'gru|Verifica periodica gru a torre', 'grua|Verifica periodica — sollevamento mobile, edilizia'],
};
