// =============================================================================
// Registrazioni — cosa e' successo a una scadenza (01-dominio 1.3)
// =============================================================================
//   esecuzione positiva  chiude la scadenza e apre la successiva dalla cadenza
//                        (data proposta, correggibile con `prossima`)
//   esecuzione negativa  la scadenza resta aperta, con nuova data se serve
//   rinvio               sposta la data con un motivo, senza chiudere
//   rinnovo tacito       il processo notturno rinnova da solo (controlli con
//                        rinnovo tacito, es. abbonamenti, rate domiciliate)
// La lettura del contatore registrata insieme diventa una lettura vera.
// I documenti caricati sulla scadenza dal modulo Registra passano alla
// registrazione; se il controllo li vuole obbligatori, senza non si registra (B9a).
// La segnalazione dell'addetto ("da-confermare", B9c) usa le stesse regole
// (datiEsecuzione, concludiEsecuzione): segnalazione.service.
// =============================================================================
import { literal, Op, type Transaction } from 'sequelize';
import { sequelize } from '../../config/database';
import { contestoDiProcesso, type Contesto } from '../../core/contesto';
import { trovaNelTenant } from '../../core/db/tenant';
import { collegaAllaRegistrazione } from '../allegati/allegati.service';
import { verificaAmbito } from '../ambito/ambito.service';
import { rimettiSeUltimo } from '../interventi/guasto.service';
import { costoOrarioDi, deduciEsecuzione, erroriManodopera, manodoperaPredefinita, naturaEffettiva } from '../interventi/interventi';
import { interventiEffettivi } from '../impostazioni/limiti';
import { snapshot } from '../../core/services/logger';
import { traccia } from '../../core/services/traccia';
import { conSoggetto, giornoConAnno, titoloScadenza } from '../testiAttivita';
import { ConflictError, ForbiddenError, ValidationError } from '../../core/utils/errors';
import type { Pagina } from '../../core/utils/lista';
import { confronta, parti, prossimaScadenza, type Giorno, type ImpostazioniEffettive } from '../../regole';
import { registraLettura } from '../contatori/contatore.service';
import { Contatore, Controllo, Fornitore, ImpostazioniTenant, Registrazione, Scadenza, Soggetto } from '../modelli';
import { effettiveDi, predefinitiDi, ricalcolaScadenze } from '../scadenze/ricalcolo.service';
import { segnalaModifica } from '../avvisi/generazione.service';
import type { DatoRegistrazione, Esecuzione, Richiesta, RigaManodopera } from '../valori';

const CON = [
  { model: Controllo, as: 'controllo' },
  { model: Contatore, as: 'contatore' },
  { model: Soggetto, as: 'soggetto' },
];

/** La scadenza aperta, per uuid o per id (404 fuori dal tenant, 409 se chiusa) */
/** I dati della registrazione in parole, per il messaggio dei dati mancanti */
const DATO_IN_PAROLE: Record<DatoRegistrazione, string> = {
  importo: "l'importo",
  fornitore: 'il fornitore',
  riferimento: 'il riferimento (fattura, verbale…)',
  lettura: 'la lettura del contatore',
  allegato: 'il documento',
  manodopera: 'la manodopera',
};

export async function scadenzaAperta(ctx: Contesto, uuid: string | { id: number }, transaction: Transaction): Promise<Scadenza> {
  const s =
    typeof uuid === 'string'
      ? await trovaNelTenant(Scadenza, 'uuidScadenza', uuid, ctx.idTenant, 'Scadenza', { include: CON, transaction })
      : await trovaNelTenant(Scadenza, 'idScadenza', uuid.id, ctx.idTenant, 'Scadenza', { include: CON, transaction });
  if (s.chiusaIl) throw new ConflictError('La scadenza è già chiusa');
  return s;
}

export async function effettive(s: Scadenza, transaction: Transaction): Promise<ImpostazioniEffettive> {
  const predefiniti = await predefinitiDi([s.idTenant], transaction);
  return effettiveDi(s, s.controllo, predefiniti.get(s.idTenant)!);
}

/**
 * Che cosa chiede la registrazione: dal controllo, con la lettura obbligatoria
 * se la cadenza e' a uso e la manodopera secondo la natura (passo 8)
 */
export function richiesteDi(s: Scadenza, eff: ImpostazioniEffettive): Record<DatoRegistrazione, Richiesta> {
  return {
    importo: 'facoltativo',
    fornitore: 'facoltativo',
    riferimento: 'facoltativo',
    allegato: 'facoltativo',
    lettura: eff.cadenza.uso ? 'obbligatorio' : 'facoltativo',
    manodopera: manodoperaPredefinita(naturaEffettiva(s, s.controllo)),
    ...(s.controllo?.registrazione ?? {}),
  };
}

/**
 * Chiude la scadenza e, se la serie continua, apre la successiva. Restituisce
 * la successiva (null se la serie e' finita).
 */
async function chiudiERinnova(
  s: Scadenza,
  eff: ImpostazioniEffettive,
  esec: { eseguitaIl: Giorno; lettura: number | null },
  correzione: { scadeIl?: Giorno; sogliaUso?: number } | undefined,
  reg: Registrazione,
  oggi: Giorno,
  transaction: Transaction
): Promise<Scadenza | null> {
  const p = prossimaScadenza(
    eff.cadenza,
    { scadeIl: s.scadeIl ?? null, sogliaUso: s.sogliaUso ?? null },
    esec,
    { fineIl: s.fineIl, ripetizioniRimaste: s.ripetizioniRimaste },
    s.giornoAncora ?? null,
    (s.soggetto?.dati ?? {}) as Record<string, unknown>
  );
  const haCadenza = !!(eff.cadenza.tempo || eff.cadenza.uso);
  await s.update({ chiusaIl: new Date(), motivoChiusura: p.finita ? (haCadenza ? 'fine-ricorrenza' : 'completata') : 'rinnovata' }, { transaction });
  // una serie finita non ricalcola niente: gli avvisi della scadenza chiusa si risolvono comunque poco dopo
  if (p.finita) {
    segnalaModifica(s.idTenant);
    return null;
  }

  const scadeIl = correzione?.scadeIl ?? p.scadeIl;
  const nuova = await Scadenza.create(
    {
      idTenant: s.idTenant,
      idSoggetto: s.idSoggetto,
      idControllo: s.idControllo,
      titolo: s.titolo,
      scadeIl,
      idContatore: s.idContatore,
      sogliaUso: correzione?.sogliaUso ?? p.sogliaUso,
      cadenza: s.cadenza,
      preavvisi: s.preavvisi,
      tolleranza: s.tolleranza,
      destinatari: s.destinatari,
      fineIl: s.fineIl,
      ripetizioniRimaste: p.ripetizioniRimaste,
      // la data corretta a mano diventa il nuovo giorno della serie (ADR071)
      giornoAncora: correzione?.scadeIl ? parti(correzione.scadeIl)[2] : (s.giornoAncora ?? (scadeIl ? parti(scadeIl)[2] : null)),
    },
    { transaction }
  );
  await nuova.reload({ transaction });
  await reg.update({ idScadenzaSuccessiva: nuova.idScadenza, dataNuova: nuova.scadeIl ?? null }, { transaction });
  await ricalcolaScadenze({ idScadenza: nuova.idScadenza }, oggi, transaction);
  return nuova.reload({ transaction });
}

export interface DatiEsecuzione {
  eseguitaIl: Giorno;
  esito: 'positivo' | 'negativo';
  lettura?: number | null;
  importo?: number | null;
  fornitore?: string | null;
  riferimento?: string | null;
  note?: string | null;
  /** Correzione della prossima scadenza proposta (esito positivo) */
  prossima?: { scadeIl?: Giorno; sogliaUso?: number };
  /** Nuova data della stessa scadenza (esito negativo) */
  dataNuova?: Giorno | null;
  /** uuid dei documenti già caricati sulla scadenza (B9a) */
  allegati?: string[];
  /** Guasto che bloccava il mezzo: se è l'ultimo, il mezzo sospeso torna in servizio (B10a) */
  rimettiInServizio?: boolean;
  /** Chi ha fatto il lavoro; senza, si deduce da manodopera e fornitore (passo 8) */
  esecuzione?: Esecuzione | null;
  /** Manodopera interna: persona (uuid, null = "dipendente") e ore (passo 8) */
  manodopera?: { persona: string | null; ore: number }[] | null;
}

/** I dati di un'esecuzione pronti per la registrazione, con la lettura e i documenti da collegare */
export interface DatiPronti {
  attributi: {
    eseguitaIl: Giorno;
    esito: 'positivo' | 'negativo';
    dataPrecedente: Giorno | null;
    idContatore: number | null;
    lettura: number | null;
    importo: number | null;
    idFornitore: number | null;
    riferimento: string | null;
    note: string | null;
    esecuzione: Esecuzione | null;
    manodopera: RigaManodopera[] | null;
  };
  lettura: number | null;
  allegati: string[];
}

/** Le righe di manodopera con nome e costo orario copiati (della persona, altrimenti il predefinito del tenant) */
async function righeManodopera(ctx: Contesto, righe: { persona: string | null; ore: number }[], transaction: Transaction): Promise<RigaManodopera[]> {
  if (!righe.length) return [];
  const uuids = [...new Set(righe.map(r => r.persona).filter((x): x is string => !!x))];
  const persone = uuids.length
    ? await Soggetto.findAll({ where: { idTenant: ctx.idTenant, tipo: 'persona', uuidSoggetto: uuids }, attributes: ['idSoggetto', 'uuidSoggetto', 'nome', 'costoOrario'], transaction })
    : [];
  if (persone.length !== uuids.length) throw new ValidationError('Una delle persone della manodopera non è fra quelle dell’azienda');
  const perUuid = new Map(persone.map(p => [p.uuidSoggetto, p]));
  const predefinito = interventiEffettivi((await ImpostazioniTenant.findByPk(ctx.idTenant, { attributes: ['idTenant', 'interventi'], transaction }))?.interventi).costoOrario;
  const pronte = righe.map(r => {
    const p = r.persona ? perUuid.get(r.persona)! : null;
    return { idPersona: p?.idSoggetto ?? null, nome: p?.nome ?? null, ore: r.ore, costoOrario: costoOrarioDi(p, predefinito) };
  });
  const errori = erroriManodopera(pronte);
  if (errori.length) throw new ValidationError(errori.join('. '));
  return pronte;
}

/**
 * Solo i dati che il controllo prevede; quelli obbligatori devono esserci
 * (per l'esito positivo). `obbligatori` restringe i dati da controllare
 * (l'addetto dà solo lettura e documento, B9c); `allegatiGia` conta i
 * documenti già sulla registrazione (conferma di una segnalazione).
 */
export async function datiEsecuzione(
  ctx: Contesto,
  s: Scadenza,
  eff: ImpostazioniEffettive,
  d: DatiEsecuzione,
  transaction: Transaction,
  opz: { obbligatori?: readonly DatoRegistrazione[]; allegatiGia?: number } = {}
): Promise<DatiPronti> {
  if (confronta(d.eseguitaIl, ctx.oggi) > 0) throw new ValidationError('La data di esecuzione non può essere nel futuro');
  const richieste = richiesteDi(s, eff);
  const valori: Partial<Record<DatoRegistrazione, unknown>> = {
    importo: d.importo,
    fornitore: d.fornitore,
    riferimento: d.riferimento,
    lettura: d.lettura,
    allegato: (d.allegati?.length ?? 0) + (opz.allegatiGia ?? 0) > 0 ? true : null,
    manodopera: d.manodopera?.length ? true : null,
  };
  const daControllare = opz.obbligatori ?? (Object.keys(valori) as DatoRegistrazione[]);
  const mancanti = daControllare.filter(k => richieste[k] === 'obbligatorio' && (valori[k] === undefined || valori[k] === null || valori[k] === ''));
  if (d.esito === 'positivo' && mancanti.length) throw new ValidationError(`${mancanti.length === 1 ? 'Manca' : 'Mancano'}: ${mancanti.map(k => DATO_IN_PAROLE[k]).join(', ')}`);
  const visibile = (k: DatoRegistrazione) => richieste[k] !== 'nascosto';
  const lettura = visibile('lettura') ? (d.lettura ?? null) : null;
  if (lettura !== null && !s.contatore) throw new ValidationError('La scadenza non ha un contatore a cui riferire la lettura');
  const fornitore =
    visibile('fornitore') && d.fornitore ? await trovaNelTenant(Fornitore, 'uuidFornitore', d.fornitore, ctx.idTenant, 'Fornitore', { transaction }) : null;
  const manodopera = visibile('manodopera') ? await righeManodopera(ctx, d.manodopera ?? [], transaction) : [];
  return {
    attributi: {
      eseguitaIl: d.eseguitaIl,
      esito: d.esito,
      dataPrecedente: s.scadeIl ?? null,
      idContatore: lettura !== null ? s.idContatore : null,
      lettura,
      importo: visibile('importo') ? (d.importo ?? null) : null,
      idFornitore: fornitore?.idFornitore ?? null,
      riferimento: visibile('riferimento') ? d.riferimento || null : null,
      note: d.note || null,
      esecuzione: deduciEsecuzione(d.esecuzione, manodopera.length, !!fornitore),
      manodopera: manodopera.length ? manodopera : null,
    },
    lettura,
    allegati: visibile('allegato') ? (d.allegati ?? []) : [],
  };
}

/** Che cosa ha prodotto un'esecuzione: la scadenza successiva e se il mezzo è tornato in servizio */
export interface EsitoConclusione {
  successiva: Scadenza | null;
  rimessoInServizio: boolean;
}

/**
 * Gli effetti di un'esecuzione già scritta in `reg`: i documenti passano alla
 * registrazione, la lettura diventa vera; esito positivo chiude e rinnova (e,
 * per l'ultimo guasto che bloccava il mezzo, lo rimette in servizio se
 * richiesto), negativo sposta la data se serve.
 */
export async function concludiEsecuzione(
  ctx: Contesto,
  s: Scadenza,
  eff: ImpostazioniEffettive,
  reg: Registrazione,
  dati: DatiPronti,
  d: Pick<DatiEsecuzione, 'esito' | 'eseguitaIl' | 'prossima' | 'dataNuova' | 'rimettiInServizio'>,
  transaction: Transaction
): Promise<EsitoConclusione> {
  if (dati.allegati.length) await collegaAllaRegistrazione(ctx.idTenant, dati.allegati, s.idScadenza, reg.idRegistrazione, transaction);
  if (dati.lettura !== null)
    await registraLettura(ctx, s.contatore!, { valore: dati.lettura, lettoIl: d.eseguitaIl, fonte: 'registrazione', idRegistrazione: reg.idRegistrazione }, transaction);
  if (d.esito === 'positivo') {
    const successiva = await chiudiERinnova(s, eff, { eseguitaIl: d.eseguitaIl, lettura: dati.lettura }, d.prossima, reg, ctx.oggi, transaction);
    const rimessoInServizio = d.rimettiInServizio ? await rimettiSeUltimo(ctx, s, transaction) : false;
    return { successiva, rimessoInServizio };
  }
  if (d.dataNuova) {
    await s.update({ scadeIl: d.dataNuova }, { transaction });
    await reg.update({ dataNuova: d.dataNuova }, { transaction });
    await ricalcolaScadenze({ idScadenza: s.idScadenza }, ctx.oggi, transaction);
  }
  return { successiva: null, rimessoInServizio: false };
}

// --- segnalazioni in attesa (B9c) ---

/** La segnalazione dell'addetto che aspetta conferma, se c'è (al massimo una per scadenza) */
export const inAttesaDi = (idScadenza: number, transaction?: Transaction): Promise<Registrazione | null> =>
  Registrazione.findOne({ where: { idScadenza, stato: 'da-confermare' }, transaction });

/** Fra queste scadenze, quelle con una segnalazione in attesa */
export async function conSegnalazione(idScadenze: number[]): Promise<Set<number>> {
  if (!idScadenze.length) return new Set();
  const righe = await Registrazione.findAll({ where: { idScadenza: idScadenze, stato: 'da-confermare' }, attributes: ['idScadenza'] });
  return new Set(righe.map(r => r.idScadenza));
}

/** Condizione su id_scadenza: le scadenze del tenant con una segnalazione in attesa */
export const scadenzeSegnalate = (idTenant: number) => ({
  [Op.in]: literal(`(SELECT id_scadenza FROM registrazioni WHERE id_tenant = ${Number(idTenant)} AND stato = 'da-confermare')`),
});

export async function registraEsecuzione(ctx: Contesto, uuid: string, d: DatiEsecuzione) {
  return sequelize.transaction(async transaction => {
    const s = await scadenzaAperta(ctx, uuid, transaction);
    // con una segnalazione in attesa si decide su quella: niente doppioni
    if (await inAttesaDi(s.idScadenza, transaction)) throw new ConflictError('C’è una segnalazione da confermare: confermala o respingila');
    const eff = await effettive(s, transaction);
    const dati = await datiEsecuzione(ctx, s, eff, d, transaction);
    const reg = await Registrazione.create({ idTenant: ctx.idTenant, idScadenza: s.idScadenza, tipo: 'esecuzione', ...dati.attributi }, { transaction });
    const conclusa = await concludiEsecuzione(ctx, s, eff, reg, dati, d, transaction);
    const cosa = `${titoloScadenza(s)} ${d.esito === 'negativo' ? 'con esito negativo' : 'eseguita'}`;
    traccia(ctx, 'vigilo.registrazione.esecuzione', conSoggetto(cosa, s.soggetto?.nome), null, reg, { scadenza: s.uuidScadenza });
    return { registrazione: await reg.reload({ transaction }), scadenza: await s.reload({ transaction }), ...conclusa };
  });
}

export async function registraRinvio(ctx: Contesto, uuid: string, d: { dataNuova: Giorno; motivo: string; note?: string | null }) {
  return sequelize.transaction(async transaction => {
    const s = await scadenzaAperta(ctx, uuid, transaction);
    if (s.controllo && !s.controllo.rinviabile) throw new ConflictError('Questo controllo non si può rinviare');
    if (s.scadeIl && d.dataNuova === s.scadeIl) throw new ValidationError('La nuova data è uguale a quella attuale');
    const reg = await Registrazione.create(
      {
        idTenant: ctx.idTenant,
        idScadenza: s.idScadenza,
        tipo: 'rinvio',
        eseguitaIl: ctx.oggi,
        dataPrecedente: s.scadeIl ?? null,
        dataNuova: d.dataNuova,
        motivo: d.motivo,
        note: d.note || null,
      },
      { transaction }
    );
    const prima = snapshot(s);
    await s.update({ scadeIl: d.dataNuova }, { transaction });
    await ricalcolaScadenze({ idScadenza: s.idScadenza }, ctx.oggi, transaction);
    traccia(ctx, 'vigilo.registrazione.rinvio', `${conSoggetto(`${titoloScadenza(s)} rinviata al ${giornoConAnno(d.dataNuova)}`, s.soggetto?.nome)}: ${d.motivo}`, prima, s);
    return { registrazione: await reg.reload({ transaction }), scadenza: await s.reload({ transaction }) };
  });
}

/**
 * Processo notturno: le scadenze aperte di controlli a rinnovo tacito gia'
 * passate si rinnovano da sole (una registrazione "rinnovo tacito" ciascuna).
 */
/**
 * Lo storico di un soggetto: le registrazioni di tutte le sue scadenze
 * (aperte e chiuse), le più recenti per prime, con il titolo della scadenza.
 */
/** Lo storico di un soggetto (anche per l'addetto, nel suo ambito) o di un fornitore (solo l'ufficio, F1) */
export async function elencaRegistrazioni(ctx: Contesto, query: Record<string, unknown>, p: Pagina) {
  let perSoggetto: { idSoggetto: number } | undefined;
  let perFornitore: { idFornitore: number } | undefined;
  if (query.fornitore) {
    if (!ctx.capacita.read) throw new ForbiddenError("Lo storico di un fornitore è dell'ufficio");
    const f = await trovaNelTenant(Fornitore, 'uuidFornitore', String(query.fornitore), ctx.idTenant, 'Fornitore');
    perFornitore = { idFornitore: f.idFornitore };
  } else {
    const soggetto = await trovaNelTenant(Soggetto, 'uuidSoggetto', String(query.soggetto), ctx.idTenant, 'Soggetto');
    await verificaAmbito(ctx, soggetto.idSoggetto, 'Soggetto');
    perSoggetto = { idSoggetto: soggetto.idSoggetto };
  }
  const { rows, count } = await Registrazione.findAndCountAll({
    where: { idTenant: ctx.idTenant, ...(perFornitore ?? {}) },
    include: [
      {
        model: Scadenza,
        as: 'scadenza',
        ...(perSoggetto ? { where: perSoggetto } : {}),
        required: true,
        attributes: ['uuidScadenza', 'titolo', 'idControllo', 'idSoggetto'],
        include: [
          { model: Controllo, as: 'controllo', attributes: ['nome'] },
          ...(perFornitore ? [{ model: Soggetto, as: 'soggetto', attributes: ['uuidSoggetto', 'nome', 'identificativo'] }] : []),
        ],
      },
      { model: Fornitore, as: 'fornitore' },
    ],
    order: [
      ['eseguitaIl', p.verso],
      ['idRegistrazione', p.verso],
    ],
    limit: p.righe,
    offset: p.offset,
    distinct: true,
  });
  return { righe: rows, totale: count };
}

export async function rinnoviTaciti(oggi: Giorno): Promise<number> {
  let fatti = 0;
  // un giro rinnova un periodo per scadenza: si ripete per quelle rimaste
  // indietro di piu' periodi (es. una rata inserita mesi dopo)
  for (let giro = 0; giro < 64; giro++) {
    const dovute = await Scadenza.findAll({
      where: { chiusaIl: null, scadeIl: { [Op.lt]: oggi } },
      include: [{ model: Controllo, as: 'controllo', where: { rinnovo: 'tacito', attivo: true } }],
      attributes: ['idScadenza', 'idTenant', 'uuidScadenza'],
    });
    if (!dovute.length) break;
    for (const d of dovute) {
      await sequelize.transaction(async transaction => {
        const ctx = { ...contestoDiProcesso(d.idTenant), oggi };
        const s = await scadenzaAperta(ctx, d.uuidScadenza, transaction);
        const eff = await effettive(s, transaction);
        const reg = await Registrazione.create(
          { idTenant: s.idTenant, idScadenza: s.idScadenza, tipo: 'rinnovo-tacito', eseguitaIl: s.scadeIl!, dataPrecedente: s.scadeIl ?? null },
          { transaction }
        );
        await chiudiERinnova(s, eff, { eseguitaIl: s.scadeIl!, lettura: null }, undefined, reg, oggi, transaction);
        fatti++;
      });
    }
  }
  return fatti;
}
