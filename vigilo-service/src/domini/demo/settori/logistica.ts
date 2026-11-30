// =============================================================================
// Demo — settore Logistica e magazzino (fase 5, ADR117)
// =============================================================================
// Un polo logistico in Val Vibrata: magazzino grande, deposito di transito e
// uffici; otto persone, quattro carrelli elevatori (tre elettrici e uno diesel
// per il piazzale), tre furgoni per l'ultimo miglio, una motrice per le navette
// fra i due magazzini, l'auto del responsabile e le scaffalature porta-pallet.
// I carrelli lavorano a ore con la stagione della logistica: punta da ottobre a
// dicembre (Black Friday e Natale), calma ad agosto.
// Alla fine: 4 scadute, 2 in tolleranza, 2 entro 8 giorni, 2 entro 32.
// =============================================================================
import type { DefinizioneSettore, Piano, VoceSoggetto } from '../tipi';

/** Ore dei carrelli mese per mese (gennaio…dicembre): punta in autunno, calma ad agosto */
const STAGIONE_LOGISTICA = [4, 4, 4, 4, 4, 4, 4, 2, 4, 8, 8, 8];

const SOGGETTI: readonly VoceSoggetto[] = [
  // sedi
  { k: 'uffici', tipo: 'sede', nome: 'Uffici', categoria: 'Uffici', identificativo: 'UFF', dati: c => ({ indirizzo: 'Via Metella Nuova 128', comune: 'Nereto', cap: '64015', provincia: 'TE', conformitaImpianto: c.annoFa(10, 4, 2) }) },
  { k: 'polo', tipo: 'sede', nome: 'Polo logistico', categoria: 'Magazzini e capannoni', identificativo: 'POL', dati: c => ({ indirizzo: 'Via Metella Nuova 130', comune: 'Nereto', cap: '64015', provincia: 'TE', conformitaImpianto: c.annoFa(10, 4, 2) }) },
  { k: 'transito', tipo: 'sede', nome: 'Deposito di transito', categoria: 'Magazzini e capannoni', identificativo: 'TRA', dati: c => ({ indirizzo: 'Via dell’Industria 16', comune: 'Alba Adriatica', cap: '64011', provincia: 'TE', conformitaImpianto: c.annoFa(6, 9, 20) }) },
  // persone
  { k: 'titolare', tipo: 'persona', nome: 'Giulia Santarelli', categoria: "Personale d'ufficio", sede: 'uffici', costoOrario: 40, dati: c => ({ nascita: c.annoFa(48, 5, 17), assunzione: c.annoFa(18, 1, 1), mansione: 'Titolare' }) },
  { k: 'roberto', tipo: 'persona', nome: 'Roberto Di Marco', categoria: 'Personale operativo', sede: 'polo', costoOrario: 32, dati: c => ({ nascita: c.annoFa(46, 3, 28), assunzione: c.annoFa(15, 2, 1), mansione: 'Responsabile di magazzino', telefono: '335 2048064' }) },
  { k: 'demo', tipo: 'persona', nome: 'Demo Utente', categoria: 'Personale operativo', sede: 'polo', addetto: true, costoOrario: 24, dati: c => ({ nascita: c.annoFa(31, 7, 9), assunzione: c.annoFa(5, 3, 1), mansione: 'Carrellista' }) },
  { k: 'simone', tipo: 'persona', nome: 'Simone Ciaffoni', categoria: 'Personale operativo', sede: 'polo', costoOrario: 24, dati: c => ({ nascita: c.annoFa(36, 10, 2), assunzione: c.annoFa(9, 5, 1), mansione: 'Carrellista', telefono: '347 1024512' }) },
  { k: 'kevin', tipo: 'persona', nome: 'Kevin Marozzi', categoria: 'Personale operativo', sede: 'transito', costoOrario: 22, dati: c => ({ nascita: c.annoFa(24, 1, 21), assunzione: c.annoFa(1, 9, 1), mansione: 'Carrellista' }) },
  { k: 'dario', tipo: 'persona', nome: 'Dario Pompetti', categoria: 'Autisti', sede: 'polo', costoOrario: 27, dati: c => ({ nascita: c.annoFa(52, 6, 6), assunzione: c.annoFa(13, 4, 1), mansione: 'Autista della motrice' }) },
  { k: 'fabio', tipo: 'persona', nome: 'Fabio Rastelli', categoria: 'Autisti', sede: 'transito', costoOrario: 24, dati: c => ({ nascita: c.annoFa(33, 12, 15), assunzione: c.annoFa(4, 6, 1), mansione: 'Autista delle consegne' }) },
  { k: 'chiara', tipo: 'persona', nome: 'Chiara Bonaduce', categoria: "Personale d'ufficio", sede: 'uffici', costoOrario: 24, dati: c => ({ nascita: c.annoFa(37, 2, 3), assunzione: c.annoFa(8, 9, 1), mansione: 'Impiegata della logistica' }) },
  // carrelli a ore, con la stagione della logistica
  { k: 'carrd', tipo: 'macchina', nome: 'Carrello diesel da piazzale', categoria: 'Carrelli elevatori frontali', identificativo: 'CD-35', sede: 'polo', uso: { unita: 'ore', iniziale: 5200, mensile: 96, stagione: STAGIONE_LOGISTICA }, possesso: { modo: 'acquisto', prezzo: 32000, anni: 8, valoreFinale: 6000, dal: c => c.annoFa(6, 3, 1) }, dati: c => ({ marca: 'Linde', modello: 'H35D', fabbricazione: c.annoFa(6, 2, 1), messaInServizio: c.annoFa(6, 3, 1) }) },
  { k: 'carr1', tipo: 'macchina', nome: 'Carrello elettrico 01', categoria: 'Carrelli elevatori frontali', identificativo: 'CE-01', sede: 'polo', uso: { unita: 'ore', iniziale: 3100, mensile: 128, stagione: STAGIONE_LOGISTICA }, possesso: { modo: 'noleggio', canone: 640 }, dati: c => ({ marca: 'Still', modello: 'RX 20-16', fabbricazione: c.annoFa(3, 5, 1), messaInServizio: c.annoFa(3, 6, 1) }) },
  { k: 'carr2', tipo: 'macchina', nome: 'Carrello elettrico 02', categoria: 'Carrelli elevatori frontali', identificativo: 'CE-02', sede: 'polo', uso: { unita: 'ore', iniziale: 2800, mensile: 128, stagione: STAGIONE_LOGISTICA }, possesso: { modo: 'noleggio', canone: 640 }, dati: c => ({ marca: 'Still', modello: 'RX 20-16', fabbricazione: c.annoFa(3, 5, 1), messaInServizio: c.annoFa(3, 6, 1) }) },
  { k: 'carr3', tipo: 'macchina', nome: 'Carrello elettrico 03', categoria: 'Carrelli elevatori frontali', identificativo: 'CE-03', sede: 'transito', uso: { unita: 'ore', iniziale: 1200, mensile: 64, stagione: STAGIONE_LOGISTICA }, possesso: { modo: 'acquisto', prezzo: 24000, anni: 8, valoreFinale: 4000, dal: c => c.annoFa(2, 2, 1) }, dati: c => ({ marca: 'Jungheinrich', modello: 'EFG 216', fabbricazione: c.annoFa(2, 1, 1), messaInServizio: c.annoFa(2, 2, 1) }) },
  // veicoli su strada (km)
  { k: 'motrice', tipo: 'veicolo', nome: 'Motrice delle navette', categoria: 'Autocarri oltre 3,5 t e trattori stradali', identificativo: 'GL512MT', sede: 'polo', uso: { unita: 'km', iniziale: 214000, mensile: 6144 }, possesso: { modo: 'leasing', canone: 1650, dal: c => c.annoFa(3, 4, 1) }, dati: c => ({ marca: 'Volvo', modello: 'FL 250', immatricolazione: c.annoFa(4, 4, 18), alimentazione: 'gasolio', massa: 16 }) },
  { k: 'furg1', tipo: 'veicolo', nome: 'Furgone consegne 01', categoria: 'Furgoni e autocarri fino a 3,5 t', identificativo: 'GM064FC', sede: 'transito', uso: { unita: 'km', iniziale: 96000, mensile: 4096 }, possesso: { modo: 'acquisto', prezzo: 42000, anni: 6, valoreFinale: 10000, dal: c => c.annoFa(3, 2, 1) }, dati: c => ({ marca: 'Iveco', modello: 'Daily 35S', immatricolazione: c.annoFa(3, 2, 10), alimentazione: 'gasolio' }) },
  { k: 'furg2', tipo: 'veicolo', nome: 'Furgone consegne 02', categoria: 'Furgoni e autocarri fino a 3,5 t', identificativo: 'GD128FC', sede: 'transito', uso: { unita: 'km', iniziale: 124000, mensile: 3072 }, possesso: { modo: 'acquisto', prezzo: 38000, anni: 6, valoreFinale: 8000, dal: c => c.annoFa(5, 6, 1) }, dati: c => ({ marca: 'Fiat', modello: 'Ducato 35', immatricolazione: c.annoFa(5, 6, 4), alimentazione: 'gasolio' }) },
  { k: 'furg3', tipo: 'veicolo', nome: 'Furgone consegne 03', categoria: 'Furgoni e autocarri fino a 3,5 t', identificativo: 'GN256FC', sede: 'polo', uso: { unita: 'km', iniziale: 48000, mensile: 4096 }, possesso: { modo: 'noleggio', canone: 890 }, dati: c => ({ marca: 'Renault', modello: 'Master', immatricolazione: c.annoFa(2, 3, 22), alimentazione: 'gasolio' }) },
  // l'auto resta senza costo di possesso: si vede il costo "parziale"
  { k: 'auto', tipo: 'veicolo', nome: 'Auto del responsabile', categoria: 'Autovetture', identificativo: 'GC032AR', sede: 'polo', uso: { unita: 'km', iniziale: 64000, mensile: 2048 }, dati: c => ({ marca: 'Volkswagen', modello: 'Golf 2.0 TDI', immatricolazione: c.annoFa(5, 1, 30), alimentazione: 'gasolio' }) },
  // attrezzature
  { k: 'scaff1', tipo: 'attrezzatura', nome: 'Scaffalature porta-pallet, corsie A–H', categoria: 'Scaffalature metalliche', identificativo: 'SC-POL', sede: 'polo', dati: c => ({ marca: 'Metalsistem', modello: 'Porta-pallet 8 corsie', fabbricazione: c.annoFa(10, 2, 1), messaInServizio: c.annoFa(10, 4, 1), ubicazione: 'Polo logistico, corsie A–H' }) },
  { k: 'scaff2', tipo: 'attrezzatura', nome: 'Scaffalature del deposito', categoria: 'Scaffalature metalliche', identificativo: 'SC-TRA', sede: 'transito', dati: c => ({ marca: 'Metalsistem', modello: 'Porta-pallet 4 corsie', fabbricazione: c.annoFa(6, 8, 1), messaInServizio: c.annoFa(6, 9, 20), ubicazione: 'Deposito di transito' }) },
  { k: 'est1', tipo: 'attrezzatura', nome: 'Estintore a polvere 6 kg', categoria: 'Estintori a polvere', identificativo: 'EST-0256', sede: 'polo', dati: c => ({ marca: 'Gloria', modello: 'PD6GA', fabbricazione: c.annoFa(3, 2, 10), messaInServizio: c.annoFa(3, 3, 1), ubicazione: 'Polo, vicino alla zona di ricarica' }) },
];

const elettrico = (k: string) => ['carr1', 'carr2', 'carr3'].includes(k);
const furgone = (k: string) => ['furg1', 'furg2', 'furg3'].includes(k);

export const logistica: DefinizioneSettore = {
  chiave: 'logistica',
  nome: 'Logistica e magazzino',
  seme: 4409,
  modelli: ['base', 'logistica'],
  azienda: {
    categoria: 'Azienda',
    identificativo: '02560128409',
    dati: { codiceFiscale: '02560128409', pec: 'logistica@pec.polo.example.it', indirizzo: 'Via Metella Nuova 128, Nereto (TE)' },
  },
  fornitori: [
    { k: 'carrelli', nome: 'Carrelli Elevatori Adriatica', tipo: 'officina', telefono: '085 4460128', referente: 'Marco Di Censo', indirizzo: 'Via Tiburtina 512, Pescara' },
    { k: 'officina', nome: 'Officina Veicoli Commerciali Vibrata', tipo: 'officina', telefono: '0861 857512', referente: 'Gianni Taraschi', indirizzo: 'Zona Industriale, Nereto (TE)' },
    { k: 'gomme', nome: 'Gommista Val Vibrata', tipo: 'gommista', telefono: '0861 856432', referente: 'Luca Ripani', indirizzo: 'Via Nazionale 64, Corropoli (TE)' },
    { k: 'carrozzeria', nome: 'Carrozzeria Adriatica', tipo: 'carrozzeria', telefono: '0861 712096', indirizzo: 'Via Roma 32, Alba Adriatica (TE)' },
    { k: 'scaffali', nome: 'Verifiche Scaffalature Abruzzo', tipo: 'altro', telefono: '085 4310256', referente: 'Ing. Carlo Mattucci', indirizzo: 'Via Nazionale Adriatica 64, Montesilvano (PE)' },
    { k: 'mctc', nome: 'Motorizzazione Civile di Teramo', tipo: 'ente', telefono: '0861 248100', indirizzo: 'Via Cona, Teramo' },
    { k: 'revisioni', nome: 'Centro Revisioni Val Vibrata', tipo: 'centro-revisioni', telefono: '0861 812044', indirizzo: 'Via Bonifica 8, Nereto (TE)' },
    { k: 'assicurazione', nome: 'Agenzia Assicurazioni Corso Teramo', tipo: 'assicurazione', telefono: '0861 245980', referente: 'Elisa Ferretti', indirizzo: 'Corso San Giorgio 64, Teramo' },
    { k: 'medico', nome: 'Studio Medico del Lavoro Teramo', tipo: 'medico-competente', telefono: '0861 245566', referente: 'Dott.ssa Elena Rapagnà', indirizzo: 'Corso De Michetti 18, Teramo' },
    { k: 'formazione', nome: 'Formazione Sicurezza Logistica', tipo: 'consulente', telefono: '0861 413277', referente: 'Ilaria Sacchetti', indirizzo: 'Viale Crispi 64, Teramo' },
    { k: 'antincendio', nome: 'Antincendio Adriatica', tipo: 'altro', telefono: '085 4214470', referente: 'Giorgio Rossetti', indirizzo: 'Via Raiale 96, Pescara' },
    { k: 'termo', nome: 'Termoidraulica Pavone', tipo: 'altro', telefono: '0861 857741', referente: 'Luigi Pavone', indirizzo: 'Via Roma 210, Nereto (TE)' },
    { k: 'vvf', nome: 'Comando Provinciale Vigili del Fuoco di Teramo', tipo: 'ente', telefono: '0861 242222', indirizzo: 'Via Cona, Teramo' },
    { k: 'commercialista', nome: 'Studio Commercialista Marcozzi', tipo: 'consulente', telefono: '0861 852210', referente: 'Dott. Paolo Marcozzi', indirizzo: 'Viale Europa 5, Nereto (TE)' },
    { k: 'leasing', nome: 'Leasing Veicoli Industriali — Banca del Territorio', tipo: 'altro', telefono: '0861 856001', indirizzo: 'Piazza Cavour 9, Nereto (TE)' },
  ],
  distributore: { k: 'distributore', nome: 'Carburanti Vibrata', tipo: 'altro', indirizzo: 'Via Bonifica 2, Nereto (TE)' },
  soggetti: SOGGETTI,
  meccanico: 'roberto',
  assegnazioni: [
    ['demo', 'carrd', 0],
    ['simone', 'carr1', 0],
    ['kevin', 'carr3', 0.5],
    ['dario', 'motrice', 0],
    ['fabio', 'furg1', 0],
    ['roberto', 'auto', 0],
  ],
  manuali: [
    ['demo', 'Abilitazione carrelli elevatori'],
    ['roberto', 'Abilitazione carrelli elevatori'],
    ['simone', 'Abilitazione carrelli elevatori'],
    ['kevin', 'Abilitazione carrelli elevatori'],
    ['roberto', 'Preposto'],
    ['roberto', 'Addetto antincendio'],
    ['chiara', 'Addetto al primo soccorso'],
    ['simone', 'RLS'],
    ['titolare', 'Datore di lavoro'],
    ['polo', 'Rinnovo periodico di conformità antincendio (CPI)'],
    ['uffici', "Manutenzione dell'impianto termico"],
    ['uffici', 'Controllo di efficienza energetica'],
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
        return { ...p, storia: nellAnno(), importo: k === 'motrice' ? 2200 : furgone(k) ? 1100 : 640, fornitore: 'assicurazione' };
      case 'Revisione annuale':
        return { ...p, storia: nellAnno(), importo: 190, fornitore: 'mctc', negativo: 'Dispositivo di sicurezza della sponda non conforme: da ripresentare' };
      case 'Revisione':
        return { ...p, storia: k === 'furg2' ? c.dopoInizio(200) : k === 'furg1' ? c.dopoInizio(100) : null, importo: 80, fornitore: 'revisioni' };
      case 'Tassa automobilistica (bollo)':
        return { ...p, storia: nellAnno(), importo: k === 'motrice' ? 480 : 260, riferimento: false };
      case 'Tagliando':
        if (k === 'motrice') return { ...p, tagliando: 64000, importo: 1100, fornitore: 'officina', misto: 0.25 };
        return { ...p, tagliando: furgone(k) ? 32000 : 16000, importo: furgone(k) ? 380 : 260, fornitore: 'officina', interno: 0.25 };
      case 'Manutenzione e controllo periodico':
        // carrelli: ogni 512 ore o un anno; il primo elettrico rinviato una volta
        return { ...p, tagliando: 512, importo: elettrico(k) ? 360 : 480, fornitore: 'carrelli', interno: 0.25, ...(k === 'carr1' ? { rinvio: 'Tecnico dei carrelli disponibile solo la settimana prossima' } : {}) };
      case 'Ispezione da persona competente':
        return { ...p, storia: nellAnno(), importo: k === 'scaff1' ? 480 : 320, fornitore: 'scaffali' };
      case 'Controllo periodico dei presidi antincendio':
        return { ...p, storia: c.dopoInizio(r.tra(0, 150)), importo: k === 'polo' ? 220 : 120, fornitore: 'antincendio' };
      case "Manutenzione dell'impianto termico":
        return { ...p, storia: c.dopoInizio(r.tra(30, 200)), importo: 160, fornitore: 'termo' };
      case 'Controllo della cassetta di primo soccorso':
        return { ...p, storia: c.dopoInizio(242 + r.tra(0, 50)), manodopera: [[k === 'uffici' ? 'chiara' : 'roberto', 0.25]], riferimento: false };
      case 'Visita medica periodica':
        return { ...p, storia: nellAnno(), importo: 70, fornitore: 'medico' };
      case 'Accertamento di assenza di tossicodipendenza':
        return { ...p, storia: nellAnno(), importo: 90, fornitore: 'medico' };
      case 'Preposto':
        return { ...p, storia: c.dopoInizio(60), importo: 180, fornitore: 'formazione' };
      case 'RLS':
        return { ...p, storia: c.dopoInizio(80), importo: 220, fornitore: 'formazione' };
      case 'Riunione periodica di prevenzione':
        return { ...p, storia: c.dopoInizio(111), importo: 320, fornitore: 'formazione' };
      case 'Polizza RC verso terzi e prestatori di lavoro':
        return { ...p, storia: c.dopoInizio(150), importo: 2600, fornitore: 'assicurazione' };
      case 'PEC':
        return { ...p, storia: c.dopoInizio(75), importo: 48, riferimento: false };
      case 'Rata di mutuo o leasing':
        // la rata del leasing della motrice, ogni mese
        return { ...p, storia: c.dopoInizio(10), importo: 1650, fornitore: 'leasing', riferimento: false };
      default:
        return p;
    }
  },
  futuro: {
    'Formazione dei lavoratori': (c, r) => c.daOggi(88 + r.tra(0, 1000)),
    'Visita medica dei videoterminalisti': c => c.daOggi(709),
    'Abilitazione carrelli elevatori': (c, r) => c.daOggi(64 + r.tra(0, 1024)),
    'CQC merci': (c, r) => c.daOggi(116 + r.tra(0, 900)),
    'Patente C / CE': (c, r) => c.daOggi(71 + r.tra(0, 1100)),
    'Rinnovo periodico di conformità antincendio (CPI)': c => c.daOggi(540),
    'Controllo di efficienza energetica': c => c.daOggi(237),
    'Addetto antincendio': c => c.daOggi(892),
    'Addetto al primo soccorso': c => c.daOggi(412),
    'Datore di lavoro': c => c.daOggi(640),
    'Firma digitale': c => c.daOggi(98),
    'Contratto o abbonamento con disdetta': c => c.daOggi(156),
  },
  lascia: ['titolare|Formazione dei lavoratori', 'azienda|Valutazione degli agenti fisici'],
  stati: {
    'scaff2|Ispezione da persona competente': c => c.daOggi(-14), // scaduta
    'fabio|Visita medica periodica': c => c.daOggi(-9), // scaduta
    'furg2|Revisione': c => c.daOggi(-18), // scaduta
    'polo|Controllo periodico dei presidi antincendio': c => c.daOggi(-30), // scaduta
    'furg3|Assicurazione RCA': c => c.daOggi(-4), // in tolleranza
    'azienda|Polizza RC verso terzi e prestatori di lavoro': c => c.daOggi(-3), // in tolleranza
    'motrice|Assicurazione RCA': c => c.daOggi(5), // entro 8 giorni
    'kevin|Abilitazione carrelli elevatori': c => c.daOggi(7), // entro 8 giorni
    'scaff1|Ispezione da persona competente': c => c.daOggi(20), // entro 32 giorni
    'dario|Accertamento di assenza di tossicodipendenza': c => c.daOggi(27), // entro 32 giorni
  },
  guastiRiparati: [
    { k: 'carr1', titolo: 'Batteria di trazione che non tiene la carica', descrizione: 'Celle sostituite dal noleggiatore', quando: 0.1, fornitore: 'carrelli', importo: 1600 },
    { k: 'furg1', titolo: 'Specchietto laterale rotto', descrizione: 'Urto in fase di consegna, specchietto sostituito', quando: 0.25, fornitore: 'carrozzeria', importo: 180 },
    { k: 'carrd', titolo: 'Perdita dal circuito idraulico del montante', descrizione: 'Raccordo sostituito in magazzino', quando: 0.4, fornitore: 'carrelli', importo: 420, ore: 1 },
    { k: 'motrice', titolo: 'Sponda idraulica bloccata', descrizione: 'Elettrovalvola della sponda sostituita', quando: 0.55, fornitore: 'officina', importo: 540 },
    { k: 'furg3', titolo: 'Pneumatico forato', descrizione: 'Riparato dal gommista', quando: 0.7, fornitore: 'gomme', importo: 64 },
    { k: 'carr2', titolo: 'Forche piegate', descrizione: 'Coppia di forche sostituita', quando: 0.88, fornitore: 'carrelli', importo: 460 },
  ],
  guastiAperti: [
    { k: 'carr3', titolo: 'Freno di stazionamento che non tiene', descrizione: 'Carrello fermo al deposito in attesa del tecnico', bloccaUso: true, entroGiorni: 4 },
    { k: 'furg1', titolo: 'Spia AdBlue accesa', descrizione: 'Si accende a tratti: sensore da controllare', bloccaUso: false, entroGiorni: 8 },
  ],
  segnalazioni: [
    ['carrd', 'Manutenzione e controllo periodico', -2, 'Livelli e catene del montante controllati a fine turno'],
    ['demo', 'Visita medica periodica', -1, 'Visita fatta dal medico competente: idoneo'],
  ],
  rifornimenti: {
    // i carrelli elettrici non fanno rifornimento: solo quello diesel, a l/h
    carrd: { consumo: 3, pieno: 64, prezzo: 1.72 },
    motrice: { consumo: 24, pieno: 200, prezzo: 1.72, adblue: true, pedaggi: [16, 64], pedaggiOgni: 2, lavaggi: true },
    furg1: { consumo: 10, pieno: 80, prezzo: 1.72, adblue: true },
    furg2: { consumo: 10.5, pieno: 80, prezzo: 1.72 },
    furg3: { consumo: 9.5, pieno: 80, prezzo: 1.72 },
    auto: { consumo: 5.5, pieno: 48, prezzo: 1.72, pedaggi: [8, 32], pedaggiOgni: 4 },
  },
  costi: [
    {
      anno: -1,
      stato: 'consuntivo',
      voci: { personale: 296000, struttura: 128000, servizi: 52000, consulenze: 12000, finanziari: 18000, altro: 14000 },
      oreServizio: 8192,
      kmAnnui: 128000,
      quotaMezzi: 64,
      ricavi: 760000,
    },
    {
      anno: 0,
      stato: 'preventivo',
      voci: { personale: 312000, struttura: 128000, servizi: 50000, consulenze: 12000, finanziari: 20000, altro: 14000 },
      oreServizio: 8192,
      kmAnnui: 128000,
      quotaMezzi: 64,
      ricavi: 812000,
    },
  ],
  stime: [
    { descrizione: 'Stoccaggio e movimentazione di 64 pallet per un mese', richiesta: { tipo: 'ore', oreLavoro: 16, km: 0, mezzo: 'carr1', persona: 'simone' }, prezzo: 1280 },
    { descrizione: 'Consegne in città, giro di una giornata', richiesta: { tipo: 'km', km: 128, oreAggiuntive: 4, mezzo: 'furg1', persona: 'fabio' }, prezzo: 320, reale: 296 },
    { descrizione: 'Navetta straordinaria fra i due magazzini', richiesta: { tipo: 'km', km: 64, oreAggiuntive: 2, mezzo: 'motrice', persona: 'dario' } },
  ],
  documenti: ['carrd|Manutenzione e controllo periodico', 'scaff1|Ispezione da persona competente', 'motrice|Revisione annuale'],
};
