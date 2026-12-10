// =============================================================================
// Email del tenant sospese: leggere, sospendere, riprendere
// =============================================================================
// Il cliente cambia solo la sua parte; root (EDG Pro) solo quella di EDG.
// Ogni cambio finisce nelle Attività del tenant: quello di EDG con "EDG" come
// autore, così il cliente sa chi ha fermato le sue email.
// =============================================================================
import type { Contesto } from '../../core/contesto';
import { nomiAccount } from '../../core/clients/authClient';
import { logger, snapshot } from '../../core/services/logger';
import { traccia } from '../../core/services/traccia';
import { ConflictError } from '../../core/utils/errors';
import { emailSpente } from '../demo/email';
import { ImpostazioniTenant } from '../modelli';
import { statoInvii, type InviiDelTenant, type ParteSospensione, type StatoInvii } from './invii';

const avviate = async (idTenant: number) => {
  const imp = await ImpostazioniTenant.findByPk(idTenant);
  if (!imp?.avviatoIl) throw new ConflictError('Vigilo non è ancora avviato in questo tenant');
  return imp;
};

export async function leggiInvii(idTenant: number): Promise<StatoInvii> {
  const imp = await ImpostazioniTenant.findByPk(idTenant, { attributes: ['idTenant', 'invii'] });
  return statoInvii(imp?.invii, await emailSpente(idTenant));
}

const MESSAGGI: Record<ParteSospensione, [string, string]> = {
  cliente: ['Email degli avvisi sospese dall’amministratore: gli avvisi restano nell’app', 'Email degli avvisi riprese'],
  edg: ['Email degli avvisi sospese da EDG: gli avvisi restano nell’app', 'Email degli avvisi riprese da EDG'],
};

/**
 * Sospende o riprende la parte `parte` delle email del tenant `idTenant`.
 * Nessun cambio se è già così (e nessun evento).
 */
export async function cambiaInvii(ctx: Contesto, idTenant: number, parte: ParteSospensione, sospese: boolean): Promise<StatoInvii> {
  const imp = await avviate(idTenant);
  const prima: InviiDelTenant = imp.invii ?? {};
  if (!!prima[parte] === sospese) return statoInvii(prima, await emailSpente(idTenant));
  const dopo: InviiDelTenant = {
    ...prima,
    [parte]: sospese ? { il: new Date().toISOString(), da: ctx.utente.id || null, email: ctx.utente.email ?? null } : null,
  };
  await imp.update({ invii: dopo });
  const messaggio = MESSAGGI[parte][sospese ? 0 : 1];
  if (parte === 'cliente') {
    traccia(ctx, 'vigilo.impostazioni.invii', messaggio, prima, dopo);
  } else {
    // nel registro del tenant del cliente (il tenant dell'evento è il suo), con EDG
    // come autore: nelle Attività "Assistenza EDG (nome)"
    const operatore = await nomiAccount([ctx.utente.id])
      .then(r => r[0]?.nome ?? null)
      .catch(() => null);
    logger.auditChange(
      'vigilo.impostazioni.invii',
      messaggio,
      { ...ctx.utente, tenantId: idTenant },
      { precedente: snapshot(prima), nuovo: snapshot(dopo) },
      { assistenza: { operatore, modo: 'edg' } }
    );
  }
  return statoInvii(dopo, await emailSpente(idTenant));
}
