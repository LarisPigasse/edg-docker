// =============================================================================
// Archivio dei log (ADR137): il lavoro mensile
// =============================================================================
// Il giorno 1 alle LOG_ARCHIVIO_ORA (Europe/Rome). All'avvio, se l'ultimo giro
// riuscito è più vecchio di 32 giorni (o non c'è), se ne fa uno di recupero.
// Tracciato come gli altri processi (runLocalJob, ADR039).
// =============================================================================
import cron from 'node-cron';
import AzioneLog from '../../models/azioneLog';
import { PARAMETRI } from '../../config/parametri';
import { runLocalJob, type LocalJobOutcome } from '../jobs/localJob';
import { archivia, type Attore } from './archivio.service';
import { GIORNO_MS } from './mesi';

export const ARCHIVIO_JOB_ID = 'log.archivio-mensile';
const ETICHETTA = 'Archiviazione mensile dei log';
const TIMEZONE = process.env.TZ || 'Europe/Rome';
/** Attesa prima del recupero all'avvio */
const RECUPERO_DOPO_MS = 128 * 1000;
const RECUPERO_SE_PIU_VECCHIO_MS = 32 * GIORNO_MS;

const kb = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} kB` : `${(b / 1024 / 1024).toFixed(1)} MB`);

/** Un giro tracciato; `chi` = root con "Archivia ora", null = pianificato */
export function eseguiArchiviazione(chi: Attore | null = null): Promise<LocalJobOutcome> {
  return runLocalJob(ARCHIVIO_JOB_ID, ETICHETTA, async () => {
    const e = await archivia(chi);
    return e.mesi === 0 ? 'niente da archiviare' : `${e.eventi} eventi in ${e.mesi} ${e.mesi === 1 ? 'file' : 'file'} (${kb(e.byte)})`;
  });
}

async function recupero(): Promise<void> {
  const ultimo = await AzioneLog.findOne({ sottoCategoria: 'job.completed', 'azione.dettagli.job': ARCHIVIO_JOB_ID }, { timestamp: 1 })
    .sort({ timestamp: -1 })
    .lean<{ timestamp: Date }>();
  if (ultimo && Date.now() - ultimo.timestamp.getTime() < RECUPERO_SE_PIU_VECCHIO_MS) return;
  console.log('[Archivio] Nessuna archiviazione negli ultimi 32 giorni: giro di recupero');
  await eseguiArchiviazione();
}

export function avviaArchivioMensile(): void {
  const espressione = `0 ${PARAMETRI.archivioOra} 1 * *`;
  cron.schedule(espressione, () => void eseguiArchiviazione(), { timezone: TIMEZONE });
  setTimeout(() => void recupero().catch(err => console.error('[Archivio] Recupero:', err?.message)), RECUPERO_DOPO_MS);
  console.log(`[Archivio] Archiviazione mensile dei log pianificata: "${espressione}" (${TIMEZONE})`);
}
