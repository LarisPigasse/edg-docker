// =============================================================================
// Demo — settore Agricoltura (fase 5, ADR117)
// =============================================================================
// Un'azienda vitivinicola e frutticola in Val Vibrata: cantina con uffici e
// magazzino attrezzi, sei persone, tre trattori (uno veloce), un atomizzatore,
// un carrello telescopico, un pick-up e un furgone. Trattori e telescopico
// lavorano a ore motore, con la stagione: trattamenti in primavera-estate,
// vendemmia e raccolta a settembre-ottobre, poco d'inverno. Gasolio agricolo.
// Alla fine: 4 scadute, 2 in tolleranza, 2 entro 8 giorni, 2 entro 32.
// =============================================================================
import type { DefinizioneSettore, Piano, VoceSoggetto } from '../tipi';

/** Ore dei trattori mese per mese (gennaio…dicembre): trattamenti, sfalci, vendemmia */
const STAGIONE_TRATTORI = [1, 1, 2, 4, 6, 8, 8, 6, 8, 6, 2, 1];
/** Ore del telescopico: picco con la raccolta e la vendemmia */
const STAGIONE_RACCOLTA = [1, 1, 1, 2, 2, 4, 4, 4, 8, 8, 2, 1];

const SOGGETTI: readonly VoceSoggetto[] = [
  // sedi
  { k: 'cantina', tipo: 'sede', nome: 'Cantina e uffici', categoria: 'Uffici', identificativo: 'CAN', dati: c => ({ indirizzo: 'Contrada Colle San Giovanni 16', comune: 'Nereto', cap: '64015', provincia: 'TE', conformitaImpianto: c.annoFa(9, 4, 20) }) },
  { k: 'magazzino', tipo: 'sede', nome: 'Magazzino attrezzi', categoria: 'Magazzini e capannoni', identificativo: 'MAG', dati: c => ({ indirizzo: 'Contrada Colle San Giovanni 18', comune: 'Nereto', cap: '64015', provincia: 'TE', conformitaImpianto: c.annoFa(6, 9, 2) }) },
  // persone
  { k: 'titolare', tipo: 'persona', nome: 'Giovanni Rossetti', categoria: 'Personale operativo', sede: 'cantina', costoOrario: 36, dati: c => ({ nascita: c.annoFa(58, 3, 9), assunzione: c.annoFa(26, 1, 1), mansione: 'Titolare' }) },
  { k: 'franco', tipo: 'persona', nome: 'Franco Di Febo', categoria: 'Personale operativo', sede: 'magazzino', costoOrario: 30, dati: c => ({ nascita: c.annoFa(49, 7, 21), assunzione: c.annoFa(18, 3, 1), mansione: 'Capo operaio e trattorista', telefono: '333 4096512' }) },
  { k: 'demo', tipo: 'persona', nome: 'Demo Utente', categoria: 'Personale operativo', sede: 'magazzino', addetto: true, costoOrario: 26, dati: c => ({ nascita: c.annoFa(34, 5, 30), assunzione: c.annoFa(6, 2, 15), mansione: 'Trattorista' }) },
  { k: 'nicola', tipo: 'persona', nome: 'Nicola Ciarrocchi', categoria: 'Personale operativo', sede: 'magazzino', costoOrario: 26, dati: c => ({ nascita: c.annoFa(41, 10, 3), assunzione: c.annoFa(9, 4, 1), mansione: 'Trattorista', telefono: '347 2048016' }) },
  { k: 'luigi', tipo: 'persona', nome: 'Luigi Marcozzi', categoria: 'Personale operativo', sede: 'magazzino', costoOrario: 22, dati: c => ({ nascita: c.annoFa(27, 12, 12), assunzione: c.annoFa(1, 5, 2), mansione: 'Operaio agricolo stagionale' }) },
  { k: 'sara', tipo: 'persona', nome: 'Sara Pompei', categoria: "Personale d'ufficio", sede: 'cantina', costoOrario: 24, dati: c => ({ nascita: c.annoFa(36, 6, 8), assunzione: c.annoFa(7, 9, 1), mansione: 'Impiegata amministrativa' }) },
  // trattori (ore motore, con la stagione)
  { k: 'nh1', tipo: 'veicolo', nome: 'New Holland T5.120', categoria: 'Trattori agricoli', identificativo: 'AG512TE', sede: 'magazzino', uso: { unita: 'ore', iniziale: 3200, mensile: 64, stagione: STAGIONE_TRATTORI }, possesso: { modo: 'acquisto', prezzo: 92000, anni: 10, valoreFinale: 18000, dal: c => c.annoFa(5, 3, 1) }, dati: c => ({ marca: 'New Holland', modello: 'T5.120', immatricolazione: c.annoFa(5, 3, 20), alimentazione: 'gasolio' }) },
  { k: 'land', tipo: 'veicolo', nome: 'Landini Rex 4-090 da frutteto', categoria: 'Trattori agricoli', identificativo: 'AG256TE', sede: 'magazzino', uso: { unita: 'ore', iniziale: 2100, mensile: 48, stagione: STAGIONE_TRATTORI }, possesso: { modo: 'acquisto', prezzo: 58000, anni: 10, valoreFinale: 9000, dal: c => c.annoFa(7, 2, 1) }, dati: c => ({ marca: 'Landini', modello: 'Rex 4-090 F', immatricolazione: c.annoFa(7, 2, 14), alimentazione: 'gasolio' }) },
  { k: 'fendt', tipo: 'veicolo', nome: 'Fendt 516 Vario', categoria: 'Trattori agricoli veloci', identificativo: 'AG128TE', sede: 'magazzino', uso: { unita: 'ore', iniziale: 1400, mensile: 56, stagione: STAGIONE_TRATTORI }, possesso: { modo: 'leasing', canone: 1450, dal: c => c.annoFa(2, 4, 1) }, dati: c => ({ marca: 'Fendt', modello: '516 Vario', immatricolazione: c.annoFa(2, 4, 10), alimentazione: 'gasolio' }) },
  // macchine
  { k: 'atom', tipo: 'macchina', nome: 'Atomizzatore Nobili Oktopus', categoria: 'Irroratrici e atomizzatori', identificativo: 'AT-1024', sede: 'magazzino', possesso: { modo: 'acquisto', prezzo: 16000, anni: 8, valoreFinale: 2000 }, dati: c => ({ marca: 'Nobili', modello: 'Oktopus 1000', fabbricazione: c.annoFa(6, 3, 1), messaInServizio: c.annoFa(6, 4, 1) }) },
  { k: 'tele', tipo: 'macchina', nome: 'Merlo TF35.7 telescopico', categoria: 'Carrelli a braccio telescopico', identificativo: 'TL-0512', sede: 'magazzino', uso: { unita: 'ore', iniziale: 2600, mensile: 32, stagione: STAGIONE_RACCOLTA }, possesso: { modo: 'acquisto', prezzo: 74000, anni: 10, valoreFinale: 16000, dal: c => c.annoFa(4, 6, 1) }, dati: c => ({ marca: 'Merlo', modello: 'TF35.7', fabbricazione: c.annoFa(4, 5, 1), messaInServizio: c.annoFa(4, 6, 1) }) },
  // veicoli su strada (km)
  { k: 'pickup', tipo: 'veicolo', nome: 'Toyota Hilux pick-up', categoria: 'Furgoni e autocarri fino a 3,5 t', identificativo: 'GF128PK', sede: 'cantina', uso: { unita: 'km', iniziale: 64000, mensile: 2048 }, possesso: { modo: 'acquisto', prezzo: 42000, anni: 8, valoreFinale: 12000 }, dati: c => ({ marca: 'Toyota', modello: 'Hilux 2.4 D-4D', immatricolazione: c.annoFa(4, 10, 5), alimentazione: 'gasolio' }) },
  // il furgone resta senza costo di possesso: si vede il costo "parziale"
  { k: 'furgone', tipo: 'veicolo', nome: 'Fiat Doblò Cargo', categoria: 'Furgoni e autocarri fino a 3,5 t', identificativo: 'GD064DC', sede: 'cantina', uso: { unita: 'km', iniziale: 41000, mensile: 1400 }, dati: c => ({ marca: 'Fiat', modello: 'Doblò Cargo 1.6', immatricolazione: c.annoFa(6, 5, 12), alimentazione: 'gasolio' }) },
  // attrezzature
  { k: 'est1', tipo: 'attrezzatura', nome: 'Estintore a polvere 6 kg', categoria: 'Estintori a polvere', identificativo: 'EST-0064', sede: 'magazzino', dati: c => ({ marca: 'Gloria', modello: 'PD6GA', fabbricazione: c.annoFa(4, 3, 10), messaInServizio: c.annoFa(4, 4, 1), ubicazione: 'Magazzino, vicino al gasolio' }) },
];

const trattore = (k: string) => ['nh1', 'land', 'fendt'].includes(k);

export const agricoltura: DefinizioneSettore = {
  chiave: 'agricoltura',
  nome: 'Agricoltura',
  seme: 2203,
  modelli: ['base', 'agricoltura'],
  azienda: {
    categoria: 'Azienda',
    identificativo: '01928374650',
    dati: { codiceFiscale: '01928374650', pec: 'amministrazione@pec.agricola.example.it', indirizzo: 'Contrada Colle San Giovanni 16, Nereto (TE)' },
  },
  fornitori: [
    { k: 'concessionario', nome: 'Agrimacchine Vibrata', tipo: 'officina', telefono: '0861 788210', referente: 'Paolo Di Giacomo', indirizzo: "Via Metella Nuova 40, Sant'Omero (TE)" },
    { k: 'officina', nome: 'Officina Fratelli Di Matteo', tipo: 'officina', telefono: '0861 851427', referente: 'Mario Di Matteo', indirizzo: 'Via Nazionale 112, Nereto (TE)' },
    { k: 'gomme', nome: 'Gomme Agricole Adriatica', tipo: 'gommista', telefono: '085 4479012', referente: 'Davide Mancini', indirizzo: 'Via Tiburtina 210, Pescara' },
    { k: 'cristalli', nome: 'Cristalli Auto Teramo', tipo: 'carrozzeria', telefono: '0861 240912', indirizzo: 'Via De Gasperi 22, Teramo' },
    { k: 'mctc', nome: 'Motorizzazione Civile di Teramo', tipo: 'ente', telefono: '0861 248100', indirizzo: 'Via Cona, Teramo' },
    { k: 'revisioni', nome: 'Centro Revisioni Val Vibrata', tipo: 'centro-revisioni', telefono: '0861 812044', indirizzo: 'Via Bonifica 8, Nereto (TE)' },
    { k: 'assicurazione', nome: 'Cattolica Assicurazioni — Agenzia di Nereto', tipo: 'assicurazione', telefono: '0861 856190', referente: 'Elisa Ferretti', indirizzo: 'Corso Vittorio Emanuele 31, Nereto (TE)' },
    { k: 'verifiche', nome: 'Eurocert Verifiche Abruzzo', tipo: 'altro', telefono: '085 4310256', referente: 'Ing. Carlo Mattucci', indirizzo: 'Via Nazionale Adriatica 64, Montesilvano (PE)' },
    { k: 'irroratrici', nome: 'Centro Prova Irroratrici Abruzzo', tipo: 'altro', telefono: '085 8211640', referente: 'Dott. Agr. Luca Paolini', indirizzo: 'Zona Artigianale, Mosciano Sant’Angelo (TE)' },
    { k: 'medico', nome: 'Studio Medico del Lavoro Teramo', tipo: 'medico-competente', telefono: '0861 245566', referente: 'Dott.ssa Elena Rapagnà', indirizzo: 'Corso De Michetti 18, Teramo' },
    { k: 'formazione', nome: 'Formazione Agricola Teramo', tipo: 'consulente', telefono: '0861 413277', referente: 'Ilaria Sacchetti', indirizzo: 'Viale Crispi 64, Teramo' },
    { k: 'antincendio', nome: 'Antincendio Adriatica', tipo: 'altro', telefono: '085 4214470', referente: 'Giorgio Rossetti', indirizzo: 'Via Raiale 96, Pescara' },
    { k: 'termo', nome: 'Termoidraulica Pavone', tipo: 'altro', telefono: '0861 857741', referente: 'Luigi Pavone', indirizzo: 'Via Roma 210, Nereto (TE)' },
    { k: 'commercialista', nome: 'Studio Commercialista Marcozzi', tipo: 'consulente', telefono: '0861 852210', referente: 'Dott. Paolo Marcozzi', indirizzo: 'Viale Europa 5, Nereto (TE)' },
    { k: 'leasing', nome: 'Agrileasing — Banca di Credito Cooperativo', tipo: 'altro', telefono: '0861 856001', indirizzo: 'Piazza Cavour 9, Nereto (TE)' },
  ],
  distributore: { k: 'distributore', nome: 'Consorzio Agrario di Teramo', tipo: 'altro', indirizzo: 'Via Po 32, Teramo' },
  soggetti: SOGGETTI,
  meccanico: 'franco',
  assegnazioni: [
    ['demo', 'nh1', 0],
    ['nicola', 'land', 0],
    ['franco', 'fendt', 0],
    ['luigi', 'tele', 0.6],
    ['titolare', 'pickup', 0],
    ['sara', 'furgone', 0],
  ],
  manuali: [
    ['demo', 'Abilitazione trattori agricoli o forestali'],
    ['franco', 'Abilitazione trattori agricoli o forestali'],
    ['nicola', 'Abilitazione trattori agricoli o forestali'],
    ['demo', 'Patentino per i prodotti fitosanitari'],
    ['franco', 'Patentino per i prodotti fitosanitari'],
    ['franco', 'Abilitazione carrelli elevatori'],
    ['luigi', 'Abilitazione carrelli elevatori'],
    ['franco', 'Preposto'],
    ['franco', 'Addetto antincendio'],
    ['sara', 'Addetto al primo soccorso'],
    ['nicola', 'RLS'],
    ['titolare', 'Datore di lavoro'],
    ['cantina', "Manutenzione dell'impianto termico"],
    ['cantina', 'Controllo di efficienza energetica'],
    ['azienda', 'Polizza RC verso terzi e prestatori di lavoro'],
    ['azienda', 'PEC'],
    ['azienda', 'Firma digitale'],
    ['azienda', 'Rata di mutuo o leasing'],
    ['azienda', 'DURC'],
  ],
  piano(s, controllo, c, r): Piano {
    const k = s.k;
    const p: Piano = { storia: null, importo: 0, riferimento: true };
    const nellAnno = () => c.dopoInizio(r.tra(0, 300));
    switch (controllo) {
      case 'Assicurazione RCA':
        return { ...p, storia: nellAnno(), importo: k === 'fendt' ? 640 : trattore(k) ? 420 : k === 'pickup' ? 980 : 720, fornitore: 'assicurazione' };
      case 'Revisione':
        return { ...p, storia: k === 'furgone' ? c.dopoInizio(-60) : k === 'pickup' ? c.dopoInizio(200) : null, importo: 80, fornitore: 'revisioni' };
      case 'Tassa automobilistica (bollo)':
        return { ...p, storia: nellAnno(), importo: k === 'pickup' ? 380 : 210, riferimento: false };
      case 'Tagliando':
        return { ...p, tagliando: 32000, importo: 380, fornitore: 'officina', interno: 0.25 };
      case 'Manutenzione programmata':
        // trattori: ogni 512 ore o un anno; olio, filtri, ingrassaggio
        return { ...p, tagliando: 512, importo: k === 'fendt' ? 880 : 640, fornitore: 'concessionario', interno: 0.25, misto: 0.25 };
      case 'Revisione macchine agricole':
        return { ...p, storia: k === 'nh1' ? c.dopoInizio(150) : null, importo: 120, fornitore: 'mctc', ...(k === 'nh1' ? { negativo: 'Freno di stazionamento poco efficace: da ripresentare dopo la regolazione' } : {}) };
      case 'Revisione trattori veloci':
        return { ...p, storia: c.dopoInizio(240), importo: 120, fornitore: 'mctc', rinvio: 'Motorizzazione senza posti liberi fino al mese prossimo' };
      case 'Verifica periodica carrelli telescopici':
        return { ...p, storia: nellAnno(), importo: 220, fornitore: 'verifiche' };
      case 'Manutenzione e controllo periodico':
        return { ...p, tagliando: 512, importo: 480, fornitore: 'concessionario' };
      case 'Controllo funzionale':
        return { ...p, storia: c.dopoInizio(100), importo: 160, fornitore: 'irroratrici' };
      case 'Controllo periodico dei presidi antincendio':
        return { ...p, storia: c.dopoInizio(r.tra(0, 150)), importo: k === 'magazzino' ? 140 : 110, fornitore: 'antincendio' };
      case "Manutenzione dell'impianto termico":
        return { ...p, storia: c.dopoInizio(r.tra(30, 200)), importo: 160, fornitore: 'termo' };
      case 'Controllo della cassetta di primo soccorso':
        return { ...p, storia: c.dopoInizio(242 + r.tra(0, 50)), manodopera: [['sara', 0.25]], riferimento: false };
      case 'Visita medica periodica':
        return { ...p, storia: nellAnno(), importo: 70, fornitore: 'medico' };
      case 'Preposto':
        return { ...p, storia: c.dopoInizio(60), importo: 180, fornitore: 'formazione' };
      case 'RLS':
        return { ...p, storia: c.dopoInizio(80), importo: 220, fornitore: 'formazione' };
      case 'Riunione periodica di prevenzione':
        return { ...p, storia: c.dopoInizio(111), importo: 320, fornitore: 'formazione' };
      case 'Polizza RC verso terzi e prestatori di lavoro':
        return { ...p, storia: c.dopoInizio(150), importo: 1900, fornitore: 'assicurazione' };
      case 'PEC':
        return { ...p, storia: c.dopoInizio(75), importo: 48, riferimento: false };
      case 'Rata di mutuo o leasing':
        // la rata del leasing del Fendt, ogni mese
        return { ...p, storia: c.dopoInizio(10), importo: 1450, fornitore: 'leasing', riferimento: false };
      case 'DURC':
        return { ...p, storia: c.dopoInizio(20), manodopera: [['sara', 0.25]], riferimento: false };
      default:
        return p;
    }
  },
  futuro: {
    'Formazione dei lavoratori': (c, r) => c.daOggi(88 + r.tra(0, 1000)),
    'Visita medica dei videoterminalisti': c => c.daOggi(709),
    'Abilitazione trattori agricoli o forestali': (c, r) => c.daOggi(64 + r.tra(0, 1024)),
    'Patentino per i prodotti fitosanitari': (c, r) => c.daOggi(128 + r.tra(0, 1024)),
    'Abilitazione carrelli elevatori': (c, r) => c.daOggi(256 + r.tra(0, 1024)),
    'Controllo di efficienza energetica': c => c.daOggi(237),
    'Addetto antincendio': c => c.daOggi(892),
    'Addetto al primo soccorso': c => c.daOggi(412),
    'Datore di lavoro': c => c.daOggi(640),
    'Firma digitale': c => c.daOggi(98),
  },
  lascia: ['titolare|Formazione dei lavoratori', 'azienda|Valutazione degli agenti fisici'],
  stati: {
    'pickup|Revisione': c => c.daOggi(-18), // scaduta
    'nicola|Visita medica periodica': c => c.daOggi(-9), // scaduta
    'magazzino|Controllo periodico dei presidi antincendio': c => c.daOggi(-30), // scaduta
    'tele|Verifica periodica carrelli telescopici': c => c.daOggi(-5), // scaduta
    'furgone|Assicurazione RCA': c => c.daOggi(-4), // in tolleranza
    'azienda|Polizza RC verso terzi e prestatori di lavoro': c => c.daOggi(-3), // in tolleranza
    'fendt|Assicurazione RCA': c => c.daOggi(5), // entro 8 giorni
    'franco|Patentino per i prodotti fitosanitari': c => c.daOggi(7), // entro 8 giorni
    'nicola|Abilitazione trattori agricoli o forestali': c => c.daOggi(20), // entro 32 giorni
    'atom|Controllo funzionale': c => c.daOggi(27), // entro 32 giorni
  },
  guastiRiparati: [
    { k: 'land', titolo: 'Batteria scarica, non parte', descrizione: 'Batteria sostituita in azienda', quando: 0.08, importo: 140, ore: 0.5 },
    { k: 'nh1', titolo: 'Perdita olio dal sollevatore', descrizione: 'Guarnizione del cilindro del sollevatore posteriore', quando: 0.31, fornitore: 'concessionario', importo: 380, ore: 1 },
    { k: 'atom', titolo: 'Ugelli otturati e pompa rumorosa', descrizione: 'Pulizia degli ugelli e revisione della pompa', quando: 0.47, fornitore: 'irroratrici', importo: 260 },
    { k: 'fendt', titolo: 'Foratura pneumatico anteriore', descrizione: 'Pneumatico sostituito in campo', quando: 0.62, fornitore: 'gomme', importo: 310 },
    { k: 'pickup', titolo: 'Parabrezza scheggiato', descrizione: 'Sasso sulla provinciale, parabrezza sostituito', quando: 0.7, fornitore: 'cristalli', importo: 290 },
    { k: 'tele', titolo: 'Tubo idraulico del braccio rotto', descrizione: 'Rottura durante la vendemmia, sostituito in giornata', quando: 0.86, fornitore: 'concessionario', importo: 520 },
  ],
  guastiAperti: [
    { k: 'land', titolo: 'Frizione della presa di forza che slitta', descrizione: 'La PTO perde giri sotto carico: trattore fermo in magazzino', bloccaUso: true, entroGiorni: 4 },
    { k: 'furgone', titolo: 'Spia dei freni accesa', descrizione: 'Si accende a tratti, pastiglie da controllare', bloccaUso: false, entroGiorni: 8 },
  ],
  segnalazioni: [
    ['nh1', 'Manutenzione programmata', -2, 'Fatta in azienda: olio motore, filtri e ingrassaggio'],
    ['demo', 'Visita medica periodica', -1, 'Visita fatta dal medico competente: idoneo'],
  ],
  rifornimenti: {
    // gasolio agricolo agevolato: l/h per i mezzi a ore
    nh1: { consumo: 9.5, pieno: 160, prezzo: 1.08 },
    land: { consumo: 6.5, pieno: 90, prezzo: 1.08 },
    fendt: { consumo: 12, pieno: 240, prezzo: 1.08, adblue: true },
    tele: { consumo: 6, pieno: 120, prezzo: 1.08 },
    pickup: { consumo: 9, pieno: 80, prezzo: 1.76, pedaggi: [12, 32], pedaggiOgni: 2 },
    furgone: { consumo: 7.2, pieno: 60, prezzo: 1.76 },
  },
  costi: [
    {
      anno: -1,
      stato: 'consuntivo',
      voci: { personale: 210000, struttura: 48000, servizi: 26000, consulenze: 9000, finanziari: 14000, altro: 12000 },
      oreServizio: 4096,
      kmAnnui: 38000,
      quotaMezzi: 64,
      ricavi: 520000,
    },
    {
      anno: 0,
      stato: 'preventivo',
      voci: { personale: 218000, struttura: 46000, servizi: 24000, consulenze: 9000, finanziari: 16000, altro: 12000 },
      oreServizio: 4096,
      kmAnnui: 40000,
      quotaMezzi: 64,
      ricavi: 544000,
    },
  ],
  stime: [
    { descrizione: 'Trattamento vigneto conto terzi, 8 ettari', richiesta: { tipo: 'ore', oreLavoro: 6, km: 18, mezzo: 'fendt', persona: 'franco' }, prezzo: 540 },
    { descrizione: 'Trinciatura sarmenti conto terzi', richiesta: { tipo: 'ore', oreLavoro: 4, km: 12, mezzo: 'land', persona: 'nicola' }, prezzo: 280, reale: 250 },
    { descrizione: 'Consegna uve alla cantina sociale', richiesta: { tipo: 'km', km: 64, oreAggiuntive: 2, mezzo: 'pickup', persona: 'demo' } },
  ],
  documenti: ['nh1|Manutenzione programmata', 'fendt|Revisione trattori veloci', 'atom|Controllo funzionale'],
};
