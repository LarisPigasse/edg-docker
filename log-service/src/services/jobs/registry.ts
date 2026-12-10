// src/services/jobs/registry.ts
//
// Processi pianificati ATTESI (ADR039). Elenco fisso e volutamente
// esplicito: un servizio che non parte non potrebbe "annunciare" i propri
// processi, ed e' proprio il caso da scoprire. Aggiungere qui ogni nuovo
// processo (es. i backup) con lo stesso id usato da runJob() nel servizio.
export interface ExpectedJob {
  /** Uguale al primo argomento di runJob() nel servizio */
  id: string;
  name: string;
  service: string;
  /** Pianificazione leggibile, solo per la pagina Info */
  schedule: string;
  /** Intervallo atteso tra due esecuzioni riuscite */
  everyMs: number;
  /** Tolleranza oltre l'intervallo prima di considerarlo "in ritardo" */
  graceMs: number;
}

const HOUR_MS = 60 * 60 * 1000;

export const EXPECTED_JOBS: ExpectedJob[] = [
  {
    id: 'auth.cleanup-expired',
    name: 'Pulizia sessioni e token scaduti',
    service: 'auth-service',
    schedule: 'ogni giorno alle 03:00',
    everyMs: 24 * HOUR_MS,
    graceMs: HOUR_MS,
  },
  {
    id: 'auth.module-expiry',
    name: 'Scadenza attivazioni moduli',
    service: 'auth-service',
    schedule: 'ogni giorno alle 00:08',
    everyMs: 24 * HOUR_MS,
    graceMs: HOUR_MS,
  },
  {
    // promemoria delle scadenze dei moduli (2026-12-10): ai clienti e all'operatore EDG
    id: 'auth.module-reminders',
    name: 'Promemoria scadenze moduli',
    service: 'auth-service',
    schedule: 'ogni giorno alle 09:00 (MODULI_PROMEMORIA_ORA)',
    everyMs: 24 * HOUR_MS,
    graceMs: HOUR_MS,
  },
  {
    id: 'vigilo.ricalcolo',
    name: 'Vigilo: ricalcolo notturno delle scadenze',
    service: 'vigilo-service',
    schedule: 'ogni giorno alle 00:16',
    everyMs: 24 * HOUR_MS,
    graceMs: HOUR_MS,
  },
  {
    // ADR093: nei giorni lavorativi all'orario del tenant (08:00), negli altri dopo le 12:00
    id: 'vigilo.riepilogo-avvisi',
    name: 'Vigilo: riepilogo degli avvisi',
    service: 'vigilo-service',
    schedule: "ogni giorno, all'orario del riepilogo",
    everyMs: 24 * HOUR_MS,
    graceMs: 8 * HOUR_MS,
  },
  {
    id: 'backup.daily',
    name: 'Backup di database e file',
    service: 'backup-service',
    schedule: 'ogni giorno alle 12:00 (BACKUP_CRON)',
    everyMs: 24 * HOUR_MS,
    graceMs: HOUR_MS,
  },
  {
    // ADR137: il giorno 1 alle LOG_ARCHIVIO_ORA; i mesi durano fino a 31 giorni
    id: 'log.archivio-mensile',
    name: 'Archiviazione mensile dei log',
    service: 'log-service',
    schedule: 'il giorno 1 di ogni mese alle 03:00 (LOG_ARCHIVIO_ORA)',
    everyMs: 31 * 24 * HOUR_MS,
    graceMs: 24 * HOUR_MS,
  },
  {
    id: 'report.daily-digest',
    name: 'Riepilogo giornaliero via email',
    service: 'log-service',
    schedule: 'ogni giorno alle 08:00 (DIGEST_CRON)',
    everyMs: 24 * HOUR_MS,
    graceMs: HOUR_MS,
  },
];
