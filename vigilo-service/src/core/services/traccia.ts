// =============================================================================
// Audit delle modifiche ai dati (ADR039): prima/dopo verso log-service
// =============================================================================
import type { Contesto } from '../contesto';
import { logger, snapshot } from './logger';

/**
 * Registra una modifica: creazione (solo dopo), modifica (prima e dopo),
 * eliminazione (solo prima). `azione` come 'vigilo.controllo.modificato'.
 */
export function traccia(ctx: Contesto, azione: string, messaggio: string, prima: unknown, dopo: unknown, meta: Record<string, unknown> = {}): void {
  if (ctx.silenzioso) return; // es. la creazione della demo: un solo evento riassuntivo
  // In accesso assistito l'utente è quello del cliente: si segna chi di EDG ha agito,
  // così l'attività del cliente lo mostra (ADR133)
  const a = ctx.utente.assistenza;
  const assistenza = a ? { assistenza: { operatore: a.operatore?.nome ?? null, modo: a.modo } } : {};
  logger.auditChange(azione, messaggio, ctx.utente, { precedente: snapshot(prima), nuovo: snapshot(dopo) }, { tenantId: ctx.idTenant, ...assistenza, ...meta });
}
