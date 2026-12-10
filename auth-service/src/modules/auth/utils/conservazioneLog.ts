// =============================================================================
// Conservazione dei log del tenant (ADR137)
// =============================================================================
// tenants.logGiorni: per quanti giorni log-service tiene nel database gli
// eventi del tenant; oltre, una volta al mese, li archivia su file. NULL = il
// predefinito di log-service (LOG_CONSERVAZIONE_GIORNI). Qui solo i limiti
// invalicabili per accettare il valore: gli stessi di log-service
// (config/parametri.ts, conservazioneGiorni), che resta il riferimento.
// =============================================================================

export const LIMITI_CONSERVAZIONE_LOG = { minimo: 256, massimo: 2048 } as const;
