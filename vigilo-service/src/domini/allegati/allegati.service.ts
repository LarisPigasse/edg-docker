// =============================================================================
// Documenti (allegati) di soggetti, scadenze e registrazioni (B9a, ADR099)
// =============================================================================
//   elencaAllegati       i documenti di un soggetto (con quelli delle sue
//                        scadenze e registrazioni), di una scadenza (con le sue
//                        registrazioni) o di una registrazione
//   caricaAllegato       multipart a flusso (busboy): il file va su disco senza
//                        passare dalla memoria e si ferma oltre il limite; il
//                        tipo si riconosce dai primi byte (allegati.ts)
//   leggiFile            per scaricarlo o aprirlo
//   eliminaAllegato      la riga e poi il file
//   eliminaAllegatiDi    quando si elimina ciò a cui appartengono (soggetto o
//                        scadenza senza storico): i file dopo il commit
//   collegaAllaRegistrazione  i documenti caricati sulla scadenza dal modulo
//                        Registra passano alla registrazione
// L'addetto (own, B9b) vede e carica i documenti delle cose del suo ambito ed
// elimina solo quelli caricati da lui; `tuo` lo dice all'interfaccia.
// Sul disco: <cartella>/<idTenant>/<uuid>, senza nome né estensione; i file in
// arrivo stanno in <cartella>/.in-arrivo (stesso volume: lo spostamento è
// atomico). La cartella è VIGILO_ALLEGATI_DIR (nel container /app/uploads,
// volume vigilo-uploads, nel backup).
// =============================================================================
import { randomUUID } from 'crypto';
import fs from 'fs';
import { mkdir, rename, rm, writeFile } from 'fs/promises';
import path from 'path';
import busboy from 'busboy';
import type { Request } from 'express';
import Joi from 'joi';
import { Op, type Transaction } from 'sequelize';
import type { Contesto } from '../../core/contesto';
import { trovaNelTenant } from '../../core/db/tenant';
import { PARAMETRI } from '../../core/parametri';
import { logger, snapshot } from '../../core/services/logger';
import { traccia } from '../../core/services/traccia';
import { ConflictError, ValidationError } from '../../core/utils/errors';
import { verificaAmbito } from '../ambito/ambito.service';
import { indirizziDi } from '../avvisi/email';
import { Allegato, Controllo, Registrazione, Rifornimento, Scadenza, Soggetto } from '../modelli';
import { NOMI_VOCI } from '../rifornimenti/rifornimenti';
import { ENTITA_ALLEGATO, type EntitaAllegato } from '../valori';
import { LIMITI_ALLEGATI, TIPI_ALLEGATO, byteMassimi, nomeDaMacchina, nomeFoto, nomePulito, tipoDaFirma, type TipoAllegato } from './allegati';

const CARTELLA = path.resolve(process.env.VIGILO_ALLEGATI_DIR || '/app/uploads');
const IN_ARRIVO = path.join(CARTELLA, '.in-arrivo');

/** La cartella dei documenti di un tenant (eliminazione dei dati, fase 3) */
export const cartellaDelTenant = (idTenant: number): string => path.join(CARTELLA, String(idTenant));

const ETICHETTA: Record<EntitaAllegato, string> = { soggetto: 'soggetto', scadenza: 'scadenza', registrazione: 'registrazione', rifornimento: 'rifornimento' };

/** Il percorso sul disco; mai fuori dalla cartella degli allegati */
function assoluto(relativo: string): string {
  const p = path.resolve(CARTELLA, relativo);
  if (!p.startsWith(CARTELLA + path.sep)) throw new Error(`Percorso fuori dalla cartella degli allegati: ${relativo}`);
  return p;
}

/** Toglie i file dal disco; un file che non c'è non è un errore */
function rimuoviFile(percorsi: string[]): void {
  for (const p of percorsi)
    rm(assoluto(p), { force: true }).catch(err => logger.warn('vigilo.allegati', `File non rimosso (${p}): ${String(err)}`));
}

const ETICHETTA_RISORSA: Record<EntitaAllegato, string> = { soggetto: 'Soggetto', scadenza: 'Scadenza', registrazione: 'Registrazione', rifornimento: 'Rifornimento' };

/** L'id nel tenant della cosa a cui appartiene un documento, dentro l'ambito dell'utente (404 altrimenti) */
async function idEntitaDi(ctx: Contesto, entita: EntitaAllegato, uuid: string, transaction?: Transaction): Promise<number> {
  let id: number;
  let idSoggetto: number | null;
  if (entita === 'soggetto') {
    id = idSoggetto = (await trovaNelTenant(Soggetto, 'uuidSoggetto', uuid, ctx.idTenant, 'Soggetto', { transaction })).idSoggetto;
  } else if (entita === 'scadenza') {
    const s = await trovaNelTenant(Scadenza, 'uuidScadenza', uuid, ctx.idTenant, 'Scadenza', { transaction });
    id = s.idScadenza;
    idSoggetto = s.idSoggetto ?? null;
  } else if (entita === 'rifornimento') {
    const r = await trovaNelTenant(Rifornimento, 'uuidRifornimento', uuid, ctx.idTenant, 'Rifornimento', { transaction });
    id = r.idRifornimento;
    idSoggetto = r.idSoggetto;
  } else {
    const r = await trovaNelTenant(Registrazione, 'uuidRegistrazione', uuid, ctx.idTenant, 'Registrazione', {
      include: [{ model: Scadenza, as: 'scadenza', attributes: ['idSoggetto'] }],
      transaction,
    });
    id = r.idRegistrazione;
    idSoggetto = r.scadenza?.idSoggetto ?? null;
  }
  await verificaAmbito(ctx, idSoggetto, ETICHETTA_RISORSA[entita]);
  return id;
}

/** Di che cosa parla un documento: il titolo della scadenza (anche per una sua registrazione), il soggetto, la voce del rifornimento */
async function cosaDi(idTenant: number, entita: EntitaAllegato, idEntita: number): Promise<string | null> {
  const conControllo = { include: [{ model: Controllo, as: 'controllo', attributes: ['nome'] }], attributes: ['idScadenza', 'titolo'] };
  const titolo = (s: Scadenza | null | undefined): string | null => (s ? s.titolo || s.controllo?.nome || null : null);
  if (entita === 'scadenza') return titolo(await Scadenza.findOne({ where: { idTenant, idScadenza: idEntita }, ...conControllo }));
  if (entita === 'registrazione') {
    const r = await Registrazione.findOne({ where: { idTenant, idRegistrazione: idEntita }, attributes: ['idRegistrazione'], include: [{ model: Scadenza, as: 'scadenza', ...conControllo }] });
    return titolo(r?.scadenza);
  }
  if (entita === 'soggetto') {
    const s = await Soggetto.findOne({ where: { idTenant, idSoggetto: idEntita }, attributes: ['nome', 'identificativo'] });
    return s ? [s.nome, s.identificativo].filter(Boolean).join(' ') : null;
  }
  const r = await Rifornimento.findOne({ where: { idTenant, idRifornimento: idEntita }, attributes: ['voce'] });
  return r ? NOMI_VOCI[r.voce] : null;
}

/**
 * Il nome da salvare: quello del file, ma una foto con un nome da macchina
 * (fotocamera, galleria) prende il nome del suo contenuto e dell'ora
 * (ADR130); con più foto nello stesso minuto, un progressivo.
 */
async function nomeDaSalvare(idTenant: number, entita: EntitaAllegato, idEntita: number, nome: string, tipo: TipoAllegato): Promise<string> {
  if (!tipo.mime.startsWith('image/') || !nomeDaMacchina(nome)) return nomePulito(nome, tipo);
  const cosa = await cosaDi(idTenant, entita, idEntita);
  const quando = new Date();
  const presi = new Set(
    (await Allegato.findAll({ where: { idTenant, entita, idEntita }, attributes: ['nomeFile'] })).map(a => a.nomeFile)
  );
  let progressivo = 1;
  while (progressivo < LIMITI_ALLEGATI.perEntita && presi.has(nomePulito(nomeFoto(cosa, quando, tipo.estensione, progressivo), tipo))) progressivo++;
  return nomePulito(nomeFoto(cosa, quando, tipo.estensione, progressivo), tipo);
}

/** Il soggetto a cui appartiene un documento (per l'ambito dell'addetto) */
/** id del soggetto a cui appartiene un documento (anche per i nomi delle consultazioni) */
export async function soggettoDellAllegato(a: Allegato): Promise<number | null> {
  if (a.entita === 'soggetto') return a.idEntita;
  if (a.entita === 'scadenza') return (await Scadenza.findByPk(a.idEntita, { attributes: ['idSoggetto'] }))?.idSoggetto ?? null;
  if (a.entita === 'rifornimento') return (await Rifornimento.findByPk(a.idEntita, { attributes: ['idSoggetto'] }))?.idSoggetto ?? null;
  const r = await Registrazione.findByPk(a.idEntita, { attributes: ['idScadenza'], include: [{ model: Scadenza, as: 'scadenza', attributes: ['idSoggetto'] }] });
  return r?.scadenza?.idSoggetto ?? null;
}

// --- presentazione ---

/** A che cosa appartiene: per raggruppare nella scheda del soggetto */
export interface AppartenenzaAllegato {
  entita: EntitaAllegato;
  uuid: string;
  /** Titolo della scadenza (anche per una registrazione), voce del rifornimento; null per il soggetto */
  titolo: string | null;
  /** Solo per una registrazione o un rifornimento: il giorno */
  eseguitaIl: string | null;
}

export interface VoceAllegato {
  uuid: string;
  nome: string;
  tipo: string;
  dimensione: number;
  descrizione: string | null;
  /** Il browser lo mostra da sé; altrimenti si scarica */
  apribile: boolean;
  caricatoIl: Date;
  /** Nome di chi l'ha caricato; null se non si è potuto leggere */
  caricatoDa: string | null;
  /** L'ha caricato chi chiede (l'addetto elimina solo i suoi) */
  tuo: boolean;
  di: AppartenenzaAllegato;
}

async function presenta(ctx: Contesto, righe: Allegato[], di: (a: Allegato) => AppartenenzaAllegato): Promise<VoceAllegato[]> {
  let nomi = new Map<number, { nome: string }>();
  const ids = righe.map(a => a.creatoDa).filter((id): id is number => id != null);
  try {
    if (ids.length) nomi = await indirizziDi(ids);
  } catch (err) {
    logger.warn('vigilo.allegati', `Nomi di chi ha caricato non letti: ${String(err)}`);
  }
  return righe.map(a => ({
    uuid: a.uuidAllegato,
    nome: a.nomeFile,
    tipo: a.tipoMime,
    dimensione: a.dimensione,
    descrizione: a.descrizione ?? null,
    apribile: TIPI_ALLEGATO[a.tipoMime]?.apribile ?? false,
    caricatoIl: a.createdAt,
    caricatoDa: a.creatoDa != null ? (nomi.get(a.creatoDa)?.nome ?? null) : null,
    tuo: a.creatoDa === ctx.utente.id,
    di: di(a),
  }));
}

// --- elenco ---

export async function elencaAllegati(ctx: Contesto, entita: EntitaAllegato, uuid: string): Promise<VoceAllegato[]> {
  const gruppi: { entita: EntitaAllegato; idEntita: number[] }[] = [];
  const appartenenza = new Map<string, AppartenenzaAllegato>();
  const segna = (e: EntitaAllegato, id: number, a: AppartenenzaAllegato) => appartenenza.set(`${e}:${id}`, a);

  const scadenzeE = async (scadenze: Scadenza[]) => {
    if (!scadenze.length) return;
    gruppi.push({ entita: 'scadenza', idEntita: scadenze.map(s => s.idScadenza) });
    const titolo = new Map(scadenze.map(s => [s.idScadenza, s.titolo || s.controllo?.nome || null]));
    for (const s of scadenze) segna('scadenza', s.idScadenza, { entita: 'scadenza', uuid: s.uuidScadenza, titolo: titolo.get(s.idScadenza) ?? null, eseguitaIl: null });
    const regs = await Registrazione.findAll({
      where: { idTenant: ctx.idTenant, idScadenza: scadenze.map(s => s.idScadenza) },
      attributes: ['idRegistrazione', 'uuidRegistrazione', 'idScadenza', 'eseguitaIl'],
    });
    if (!regs.length) return;
    gruppi.push({ entita: 'registrazione', idEntita: regs.map(r => r.idRegistrazione) });
    for (const r of regs)
      segna('registrazione', r.idRegistrazione, { entita: 'registrazione', uuid: r.uuidRegistrazione, titolo: titolo.get(r.idScadenza) ?? null, eseguitaIl: r.eseguitaIl });
  };
  const conControllo = { include: [{ model: Controllo, as: 'controllo', attributes: ['nome'] }], attributes: ['idScadenza', 'uuidScadenza', 'titolo'] };

  if (entita === 'soggetto') {
    const s = await trovaNelTenant(Soggetto, 'uuidSoggetto', uuid, ctx.idTenant, 'Soggetto');
    await verificaAmbito(ctx, s.idSoggetto, 'Soggetto');
    gruppi.push({ entita: 'soggetto', idEntita: [s.idSoggetto] });
    segna('soggetto', s.idSoggetto, { entita: 'soggetto', uuid: s.uuidSoggetto, titolo: null, eseguitaIl: null });
    await scadenzeE(await Scadenza.findAll({ where: { idTenant: ctx.idTenant, idSoggetto: s.idSoggetto }, ...conControllo }));
    // gli scontrini dei rifornimenti, con la voce come titolo
    const rif = await Rifornimento.findAll({ where: { idTenant: ctx.idTenant, idSoggetto: s.idSoggetto }, attributes: ['idRifornimento', 'uuidRifornimento', 'voce', 'fattoIl'] });
    if (rif.length) gruppi.push({ entita: 'rifornimento', idEntita: rif.map(r => r.idRifornimento) });
    for (const r of rif) segna('rifornimento', r.idRifornimento, { entita: 'rifornimento', uuid: r.uuidRifornimento, titolo: NOMI_VOCI[r.voce], eseguitaIl: r.fattoIl });
  } else if (entita === 'rifornimento') {
    const r = await trovaNelTenant(Rifornimento, 'uuidRifornimento', uuid, ctx.idTenant, 'Rifornimento');
    await verificaAmbito(ctx, r.idSoggetto, 'Rifornimento');
    gruppi.push({ entita: 'rifornimento', idEntita: [r.idRifornimento] });
    segna('rifornimento', r.idRifornimento, { entita: 'rifornimento', uuid: r.uuidRifornimento, titolo: NOMI_VOCI[r.voce], eseguitaIl: r.fattoIl });
  } else if (entita === 'scadenza') {
    const s = await trovaNelTenant(Scadenza, 'uuidScadenza', uuid, ctx.idTenant, 'Scadenza', { ...conControllo, attributes: [...conControllo.attributes, 'idSoggetto'] });
    await verificaAmbito(ctx, s.idSoggetto, 'Scadenza');
    await scadenzeE([s]);
  } else {
    const r = await trovaNelTenant(Registrazione, 'uuidRegistrazione', uuid, ctx.idTenant, 'Registrazione', {
      include: [{ model: Scadenza, as: 'scadenza', ...conControllo, attributes: [...conControllo.attributes, 'idSoggetto'] }],
    });
    gruppi.push({ entita: 'registrazione', idEntita: [r.idRegistrazione] });
    const s = r.scadenza;
    await verificaAmbito(ctx, s?.idSoggetto, 'Registrazione');
    segna('registrazione', r.idRegistrazione, { entita: 'registrazione', uuid: r.uuidRegistrazione, titolo: s ? s.titolo || s.controllo?.nome || null : null, eseguitaIl: r.eseguitaIl });
  }

  const righe = await Allegato.findAll({
    where: { idTenant: ctx.idTenant, [Op.or]: gruppi.map(g => ({ entita: g.entita, idEntita: g.idEntita })) },
    order: [['createdAt', 'DESC']],
  });
  return presenta(ctx, righe, a => appartenenza.get(`${a.entita}:${a.idEntita}`)!);
}

// --- caricamento ---

interface Arrivo {
  campi: Record<string, string>;
  file: { tmp: string; nome: string; testa: Buffer; byte: number } | null;
  troppoGrande: boolean;
}

/** Legge il multipart: i campi in memoria, il file a flusso su disco (al massimo uno) */
function ricevi(req: Request, arrivo: Arrivo): Promise<void> {
  return new Promise((resolve, reject) => {
    let bb: busboy.Busboy;
    try {
      bb = busboy({
        headers: req.headers,
        limits: { files: 1, fields: 8, parts: 16, fieldSize: 1024, fileSize: byteMassimi(PARAMETRI.allegatoMb) },
      });
    } catch {
      reject(new ValidationError('Il documento va inviato come modulo multipart'));
      return;
    }
    let scrittura: Promise<void> = Promise.resolve();
    bb.on('field', (nome, valore) => {
      arrivo.campi[nome] = valore;
    });
    bb.on('file', (_nome, flusso, info) => {
      if (arrivo.file) {
        flusso.resume();
        return;
      }
      const file = { tmp: path.join(IN_ARRIVO, randomUUID()), nome: info.filename ?? '', testa: Buffer.alloc(0), byte: 0 };
      arrivo.file = file;
      const uscita = fs.createWriteStream(file.tmp);
      flusso.on('data', (pezzo: Buffer) => {
        if (file.testa.length < LIMITI_ALLEGATI.byteFirma) file.testa = Buffer.concat([file.testa, pezzo.subarray(0, LIMITI_ALLEGATI.byteFirma - file.testa.length)]);
        file.byte += pezzo.length;
      });
      flusso.on('limit', () => {
        arrivo.troppoGrande = true;
      });
      scrittura = new Promise((ok, ko) => {
        uscita.on('finish', ok);
        uscita.on('error', ko);
        flusso.on('error', ko);
      });
      flusso.pipe(uscita);
    });
    bb.on('error', err => reject(new ValidationError(`Caricamento non riuscito: ${String(err)}`)));
    bb.on('close', () => scrittura.then(resolve, reject));
    req.on('aborted', () => reject(new ValidationError('Caricamento interrotto')));
    req.pipe(bb);
  });
}

const CAMPI = Joi.object({
  entita: Joi.string()
    .valid(...ENTITA_ALLEGATO)
    .required(),
  id: Joi.string().guid({ version: 'uuidv4' }).required(),
  descrizione: Joi.string().trim().max(LIMITI_ALLEGATI.descrizione).allow(''),
});

export async function caricaAllegato(ctx: Contesto, req: Request): Promise<VoceAllegato> {
  await mkdir(IN_ARRIVO, { recursive: true });
  const arrivo: Arrivo = { campi: {}, file: null, troppoGrande: false };
  let spostato: string | null = null;
  try {
    await ricevi(req, arrivo);
    const { value, error } = CAMPI.validate(arrivo.campi, { stripUnknown: true });
    if (error) throw new ValidationError(`Dati del documento non validi: ${error.details.map(d => d.path.join('.')).join(', ')}`);
    const { entita, id, descrizione } = value as { entita: EntitaAllegato; id: string; descrizione?: string };
    const file = arrivo.file;
    if (!file) throw new ValidationError('Manca il file');
    if (arrivo.troppoGrande) throw new ValidationError(`Il file supera ${PARAMETRI.allegatoMb} MB`);
    if (!file.byte) throw new ValidationError('Il file è vuoto');
    const tipo: TipoAllegato | null = tipoDaFirma(file.testa);
    if (!tipo) throw new ValidationError('Si possono caricare solo PDF e immagini (JPEG, PNG, WEBP, HEIC)');

    const idEntita = await idEntitaDi(ctx, entita, id);
    if ((await Allegato.count({ where: { idTenant: ctx.idTenant, entita, idEntita } })) >= LIMITI_ALLEGATI.perEntita)
      throw new ConflictError(`Al massimo ${LIMITI_ALLEGATI.perEntita} documenti per ${ETICHETTA[entita]}`);

    const uuidAllegato = randomUUID();
    const percorso = `${ctx.idTenant}/${uuidAllegato}`;
    await mkdir(path.dirname(assoluto(percorso)), { recursive: true });
    await rename(file.tmp, assoluto(percorso));
    spostato = percorso;
    const a = await Allegato.create({
      uuidAllegato,
      idTenant: ctx.idTenant,
      entita,
      idEntita,
      nomeFile: await nomeDaSalvare(ctx.idTenant, entita, idEntita, file.nome, tipo),
      percorso,
      tipoMime: tipo.mime,
      dimensione: file.byte,
      descrizione: descrizione || null,
    });
    spostato = null;
    traccia(ctx, 'vigilo.allegato.caricato', `Documento caricato: ${a.nomeFile}`, null, a, { entita, id });
    const di: AppartenenzaAllegato = { entita, uuid: id, titolo: null, eseguitaIl: null };
    return (await presenta(ctx, [a], () => di))[0];
  } catch (err) {
    if (spostato) rimuoviFile([spostato]);
    throw err;
  } finally {
    if (arrivo.file) await rm(arrivo.file.tmp, { force: true });
  }
}

/**
 * Salva un documento già in memoria (es. i PDF di prova della demo, ADR117
 * fase 4): stesse regole del caricamento (tipo dalla firma, limiti), senza
 * passare da una richiesta HTTP.
 */
export async function salvaAllegato(
  ctx: Contesto,
  d: { entita: EntitaAllegato; uuid: string; nome: string; contenuto: Buffer; descrizione?: string | null }
): Promise<VoceAllegato> {
  const tipo = tipoDaFirma(d.contenuto.subarray(0, 16));
  if (!tipo) throw new ValidationError('Si possono salvare solo PDF e immagini (JPEG, PNG, WEBP, HEIC)');
  if (!d.contenuto.length) throw new ValidationError('Il file è vuoto');
  if (d.contenuto.length > byteMassimi(PARAMETRI.allegatoMb)) throw new ValidationError(`Il file supera ${PARAMETRI.allegatoMb} MB`);
  const idEntita = await idEntitaDi(ctx, d.entita, d.uuid);
  if ((await Allegato.count({ where: { idTenant: ctx.idTenant, entita: d.entita, idEntita } })) >= LIMITI_ALLEGATI.perEntita)
    throw new ConflictError(`Al massimo ${LIMITI_ALLEGATI.perEntita} documenti per ${ETICHETTA[d.entita]}`);
  const uuidAllegato = randomUUID();
  const percorso = `${ctx.idTenant}/${uuidAllegato}`;
  await mkdir(path.dirname(assoluto(percorso)), { recursive: true });
  await writeFile(assoluto(percorso), d.contenuto);
  try {
    const a = await Allegato.create({
      uuidAllegato,
      idTenant: ctx.idTenant,
      entita: d.entita,
      idEntita,
      nomeFile: nomePulito(d.nome, tipo),
      percorso,
      tipoMime: tipo.mime,
      dimensione: d.contenuto.length,
      descrizione: d.descrizione || null,
    });
    traccia(ctx, 'vigilo.allegato.caricato', `Documento caricato: ${a.nomeFile}`, null, a, { entita: d.entita, id: d.uuid });
    return (await presenta(ctx, [a], () => ({ entita: d.entita, uuid: d.uuid, titolo: null, eseguitaIl: null })))[0];
  } catch (err) {
    rimuoviFile([percorso]);
    throw err;
  }
}

// --- lettura ed eliminazione ---

export async function leggiFile(ctx: Contesto, uuid: string): Promise<{ allegato: Allegato; percorso: string; tipo: TipoAllegato | null }> {
  const allegato = await trovaNelTenant(Allegato, 'uuidAllegato', uuid, ctx.idTenant, 'Documento');
  await verificaAmbito(ctx, await soggettoDellAllegato(allegato), 'Documento');
  return { allegato, percorso: assoluto(allegato.percorso), tipo: TIPI_ALLEGATO[allegato.tipoMime] ?? null };
}

export async function eliminaAllegato(ctx: Contesto, uuid: string): Promise<void> {
  const a = await trovaNelTenant(Allegato, 'uuidAllegato', uuid, ctx.idTenant, 'Documento');
  if (!ctx.capacita.write) {
    // l'addetto: dentro il suo ambito e solo i documenti che ha caricato lui
    await verificaAmbito(ctx, await soggettoDellAllegato(a), 'Documento');
    if (a.creatoDa !== ctx.utente.id) throw new ConflictError('Puoi eliminare solo i documenti che hai caricato tu');
  }
  const prima = snapshot(a);
  await a.destroy();
  rimuoviFile([a.percorso]);
  traccia(ctx, 'vigilo.allegato.eliminato', `Documento eliminato: ${a.nomeFile}`, prima, null);
}

/** I documenti di ciò che si sta eliminando: le righe nella transazione, i file dopo il commit */
export async function eliminaAllegatiDi(idTenant: number, gruppi: { entita: EntitaAllegato; idEntita: number[] }[], transaction: Transaction): Promise<number> {
  const validi = gruppi.filter(g => g.idEntita.length);
  if (!validi.length) return 0;
  const righe = await Allegato.findAll({ where: { idTenant, [Op.or]: validi.map(g => ({ entita: g.entita, idEntita: g.idEntita })) }, attributes: ['idAllegato', 'percorso'], transaction });
  if (!righe.length) return 0;
  await Allegato.destroy({ where: { idAllegato: righe.map(a => a.idAllegato) }, transaction });
  const percorsi = righe.map(a => a.percorso);
  transaction.afterCommit(() => rimuoviFile(percorsi));
  return righe.length;
}

/** I documenti di una segnalazione ritirata tornano sulla scadenza: chi riprova li ritrova (B9c) */
export async function riportaSullaScadenza(idTenant: number, idRegistrazione: number, idScadenza: number, transaction: Transaction): Promise<number> {
  const [n] = await Allegato.update(
    { entita: 'scadenza', idEntita: idScadenza },
    { where: { idTenant, entita: 'registrazione', idEntita: idRegistrazione }, transaction, validate: false } // L054
  );
  return n;
}

/** Quanti documenti ha già una registrazione (conferma di una segnalazione, B9c) */
export const allegatiDi = (idTenant: number, idRegistrazione: number, transaction?: Transaction): Promise<number> =>
  Allegato.count({ where: { idTenant, entita: 'registrazione', idEntita: idRegistrazione }, transaction });

/** I documenti caricati sulla scadenza dal modulo Registra passano alla registrazione */
export async function collegaAllaRegistrazione(idTenant: number, uuids: string[], idScadenza: number, idRegistrazione: number, transaction: Transaction): Promise<number> {
  const unici = [...new Set(uuids)];
  if (!unici.length) return 0;
  const righe = await Allegato.findAll({ where: { idTenant, uuidAllegato: unici, entita: 'scadenza', idEntita: idScadenza }, attributes: ['idAllegato'], transaction });
  if (righe.length !== unici.length) throw new ValidationError('Uno dei documenti non è più su questa scadenza: ricaricalo');
  await Allegato.update({ entita: 'registrazione', idEntita: idRegistrazione }, { where: { idAllegato: righe.map(a => a.idAllegato) }, transaction, validate: false }); // L054
  return righe.length;
}
