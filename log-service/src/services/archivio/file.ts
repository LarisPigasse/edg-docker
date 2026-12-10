// =============================================================================
// Archivio dei log (ADR137): i file
// =============================================================================
//   <ARCHIVIO_DIR>/<tenant>/<anno>/<anno-mese>.jsonl.gz   un evento per riga (JSON)
//   <ARCHIVIO_DIR>/<tenant>/<anno>/<anno-mese>.json       scheda: eventi, byte, sha256, date
// Si scrive sempre in un file .tmp, si rilegge e si conta, poi si rinomina: un
// file finale è sempre completo. Se il file del mese c'è già (un giro
// interrotto, o eventi arrivati dopo) il nuovo contiene quelli di prima più i
// nuovi, senza doppioni (stesso _id).
// =============================================================================
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import readline from 'readline';
import zlib from 'zlib';
import { ARCHIVIO_DIR } from '../../config/parametri';
import { RE_CHIAVE_TENANT, RE_MESE, type ChiaveTenant } from './mesi';

export interface SchedaArchivio {
  tenant: ChiaveTenant;
  mese: string;
  eventi: number;
  byte: number;
  sha256: string;
  /** Primo e ultimo evento (ISO) */
  dal: string | null;
  al: string | null;
  creatoIl: string;
  aggiornatoIl: string;
}

/** Percorsi del file e della scheda; null se tenant o mese non sono validi (niente percorsi inventati) */
export function percorsi(tenant: ChiaveTenant, mese: string): { dati: string; scheda: string; cartella: string } | null {
  if (!RE_CHIAVE_TENANT.test(String(tenant)) || !RE_MESE.test(mese)) return null;
  const cartella = path.join(ARCHIVIO_DIR, String(tenant), mese.slice(0, 4));
  return { cartella, dati: path.join(cartella, `${mese}.jsonl.gz`), scheda: path.join(cartella, `${mese}.json`) };
}

/** Le righe di un file .jsonl.gz, una per volta */
async function* righe(file: string): AsyncGenerator<string> {
  const rl = readline.createInterface({ input: fs.createReadStream(file).pipe(zlib.createGunzip()), crlfDelay: Infinity });
  for await (const r of rl) if (r.trim()) yield r;
}

const sha256 = (file: string): Promise<string> =>
  new Promise((ok, ko) => {
    const h = crypto.createHash('sha256');
    fs.createReadStream(file)
      .on('data', d => h.update(d))
      .on('end', () => ok(h.digest('hex')))
      .on('error', ko);
  });

/** Scrive una riga nel flusso compresso rispettando la contropressione */
const scrivi = (gz: zlib.Gzip, testo: string): Promise<void> =>
  new Promise(ok => {
    if (gz.write(testo)) ok();
    else gz.once('drain', () => ok());
  });

export interface EsitoScrittura {
  scheda: SchedaArchivio;
  /** Gli _id degli eventi nuovi scritti nel file (da togliere dal database) */
  nuovi: string[];
}

/**
 * Scrive il file del mese con gli eventi di `eventi` (in ordine di tempo),
 * più quelli già archiviati prima. Verifica rileggendo; lancia se qualcosa non torna.
 */
export async function scriviMese(tenant: ChiaveTenant, mese: string, eventi: AsyncIterable<Record<string, unknown>>): Promise<EsitoScrittura> {
  const p = percorsi(tenant, mese);
  if (!p) throw new Error(`Archivio: tenant o mese non validi (${tenant}, ${mese})`);
  await fs.promises.mkdir(p.cartella, { recursive: true });
  const tmp = `${p.dati}.tmp`;
  const gz = zlib.createGzip({ level: 9 });
  const fine = new Promise<void>((ok, ko) => {
    gz.pipe(fs.createWriteStream(tmp)).on('finish', ok).on('error', ko);
    gz.on('error', ko);
  });

  let dal: string | null = null;
  let al: string | null = null;
  const segna = (t: unknown) => {
    const iso = t ? new Date(t as string).toISOString() : null;
    if (iso && (!dal || iso < dal)) dal = iso;
    if (iso && (!al || iso > al)) al = iso;
  };

  // quelli già archiviati prima
  const visti = new Set<string>();
  let prima: SchedaArchivio | null = null;
  if (fs.existsSync(p.dati)) {
    prima = await leggiScheda(tenant, mese);
    for await (const r of righe(p.dati)) {
      const e = JSON.parse(r) as { _id?: string; timestamp?: string };
      if (e._id) visti.add(String(e._id));
      segna(e.timestamp);
      await scrivi(gz, `${r}\n`);
    }
  }
  const nuovi: string[] = [];
  for await (const e of eventi) {
    const id = String(e._id);
    if (visti.has(id)) {
      nuovi.push(id); // già nel file: va solo tolto dal database
      continue;
    }
    visti.add(id);
    nuovi.push(id);
    segna(e.timestamp);
    await scrivi(gz, `${JSON.stringify(e)}\n`);
  }
  gz.end();
  await fine;

  // verifica: si rilegge tutto e si contano le righe
  let contate = 0;
  for await (const r of righe(tmp)) {
    JSON.parse(r);
    contate++;
  }
  if (contate !== visti.size) {
    await fs.promises.rm(tmp, { force: true });
    throw new Error(`Archivio ${tenant}/${mese}: scritte ${visti.size} righe, rilette ${contate}`);
  }
  const adesso = new Date().toISOString();
  const scheda: SchedaArchivio = {
    tenant,
    mese,
    eventi: contate,
    byte: (await fs.promises.stat(tmp)).size,
    sha256: await sha256(tmp),
    dal,
    al,
    creatoIl: prima?.creatoIl ?? adesso,
    aggiornatoIl: adesso,
  };
  await fs.promises.writeFile(`${p.scheda}.tmp`, JSON.stringify(scheda, null, 2));
  await fs.promises.rename(tmp, p.dati);
  await fs.promises.rename(`${p.scheda}.tmp`, p.scheda);
  return { scheda, nuovi };
}

export async function leggiScheda(tenant: ChiaveTenant, mese: string): Promise<SchedaArchivio | null> {
  const p = percorsi(tenant, mese);
  if (!p) return null;
  try {
    return JSON.parse(await fs.promises.readFile(p.scheda, 'utf8')) as SchedaArchivio;
  } catch {
    return null;
  }
}

/** Tutte le schede dell'archivio (dal più recente) */
export async function elencoArchivi(): Promise<SchedaArchivio[]> {
  const schede: SchedaArchivio[] = [];
  const voci = await fs.promises.readdir(ARCHIVIO_DIR, { withFileTypes: true }).catch(() => []);
  for (const t of voci) {
    if (!t.isDirectory() || !RE_CHIAVE_TENANT.test(t.name)) continue;
    const anni = await fs.promises.readdir(path.join(ARCHIVIO_DIR, t.name), { withFileTypes: true }).catch(() => []);
    for (const a of anni) {
      if (!a.isDirectory() || !/^\d{4}$/.test(a.name)) continue;
      const file = await fs.promises.readdir(path.join(ARCHIVIO_DIR, t.name, a.name)).catch(() => []);
      for (const f of file) {
        const m = /^(\d{4}-\d{2})\.json$/.exec(f);
        if (!m) continue;
        const s = await leggiScheda(t.name === 'piattaforma' ? 'piattaforma' : Number(t.name), m[1]);
        if (s) schede.push(s);
      }
    }
  }
  return schede.sort((x, y) => (x.mese === y.mese ? String(x.tenant).localeCompare(String(y.tenant)) : y.mese.localeCompare(x.mese)));
}

/** Elimina file e scheda di un mese; false se non c'era */
export async function eliminaArchivio(tenant: ChiaveTenant, mese: string): Promise<SchedaArchivio | null> {
  const p = percorsi(tenant, mese);
  if (!p || !fs.existsSync(p.dati)) return null;
  const scheda = await leggiScheda(tenant, mese);
  await fs.promises.rm(p.dati, { force: true });
  await fs.promises.rm(p.scheda, { force: true });
  return scheda;
}
