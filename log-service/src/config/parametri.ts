// =============================================================================
// Parametri di log-service — dall'ambiente, con limiti invalicabili (ADR093)
// =============================================================================
// Un valore assente o non numerico vale il predefinito; uno fuori dai limiti si
// ferma al bordo e lo si scrive nel log. Il servizio non si ferma mai per un
// errore di configurazione.
// =============================================================================

export interface Limiti {
  predefinito: number;
  min: number;
  max: number;
}

/** Il valore dentro i limiti (pura) */
export const limita = (v: number, l: Limiti): number => Math.min(l.max, Math.max(l.min, v));

/** Il valore di una variabile o di un parametro di richiesta, dentro i limiti (pura) */
export function valoreLimitato(grezzo: unknown, l: Limiti): number {
  const n = typeof grezzo === 'number' ? grezzo : typeof grezzo === 'string' && grezzo.trim() !== '' ? Number(grezzo) : NaN;
  return Number.isFinite(n) ? limita(Math.round(n), l) : l.predefinito;
}

function parametro(nome: string, l: Limiti): number {
  const v = valoreLimitato(process.env[nome], l);
  if (process.env[nome] !== undefined && String(v) !== String(process.env[nome]).trim())
    console.warn(`[Parametri] ${nome}=${process.env[nome]} non valido o fuori dai limiti ${l.min}-${l.max}: vale ${v}`);
  return v;
}

export const LIMITI = {
  /** Riepilogo dell'uso di un tenant (fase 2, ADR117): giorni guardati; la richiesta può chiederne altri dentro i limiti */
  usoGiorni: { predefinito: 32, min: 1, max: 256 },
  /** Attività del tenant (ADR133): righe al massimo in un'esportazione PDF/CSV */
  attivitaEsporta: { predefinito: 16384, min: 1024, max: 65536 },
  /** Attività del tenant: righe per pagina chieste dal frontend (l'esportazione legge a pagine piene) */
  attivitaRighe: { predefinito: 32, min: 8, max: 1024 },
  /**
   * Conservazione dei log nel database (ADR137): giorni; ogni tenant può avere il
   * suo (tenants.logGiorni in auth-service, stessi limiti). Il minimo è il periodo
   * più lungo del riepilogo dell'uso, che altrimenti sarebbe incompleto.
   */
  conservazioneGiorni: { predefinito: 512, min: 256, max: 2048 },
  /** Ora (Europe/Rome) dell'archiviazione mensile, il giorno 1 */
  archivioOra: { predefinito: 3, min: 0, max: 23 },
} as const satisfies Record<string, Limiti>;

export const PARAMETRI = {
  usoGiorni: parametro('LOG_USO_GIORNI', LIMITI.usoGiorni),
  attivitaEsporta: parametro('LOG_ATTIVITA_ESPORTA', LIMITI.attivitaEsporta),
  conservazioneGiorni: parametro('LOG_CONSERVAZIONE_GIORNI', LIMITI.conservazioneGiorni),
  archivioOra: parametro('LOG_ARCHIVIO_ORA', LIMITI.archivioOra),
} as const;

/** Cartella degli archivi dei log (volume dedicato, ADR137) */
export const ARCHIVIO_DIR = process.env.LOG_ARCHIVIO_DIR || '/app/archivio';
