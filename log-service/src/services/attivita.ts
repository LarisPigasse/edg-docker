// =============================================================================
// Attività del tenant per il suo amministratore (EDG App, ADR133)
// =============================================================================
// Il cliente vede solo il suo spazio (tenant dal token, mai dalla richiesta) e,
// nel suo spazio, solo una lista ammessa di eventi:
//   modifiche   i dati dei moduli (DATA con modulo) e i suoi account (auth.account_*)
//   accessi     ingressi, uscite e tentativi falliti dei suoi utenti
//   assistenza  ingressi e chiusure dell'accesso assistito di EDG
// Mai gli eventi tecnici (richieste, errori, salute), le consultazioni e gli
// accessi ai moduli (controllo a distanza dei lavoratori: escluse per scelta),
// gli indirizzi IP e i browser. Chi agisce: l'email dell'utente; per EDG
// "Assistenza EDG" (con il nome dell'operatore quando l'evento lo porta).
// =============================================================================
import type { FilterQuery } from 'mongoose';
import { PIATTAFORMA, chiaveModulo } from '../config/moduli';
import type { IAzioneLog } from '../models/azioneLog';

export const TIPI_ATTIVITA = ['modifiche', 'accessi', 'assistenza'] as const;
export type TipoAttivita = (typeof TIPI_ATTIVITA)[number];

export const EVENTI_ACCESSO = ['auth.login_success', 'auth.login_failed', 'auth.logout'];
export const EVENTI_ASSISTENZA = ['auth.assistenza_entrata', 'auth.assistenza_chiusa'];

/** Testo di ricerca: al massimo, e letterale (non un'espressione regolare) */
export const MAX_CERCA = 128;
const letterale = (v: string): string => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Le condizioni di ogni tipo (pura) */
export function condizioneTipo(tipo: TipoAttivita): FilterQuery<IAzioneLog> {
  if (tipo === 'accessi') return { categoria: 'AUTH', sottoCategoria: { $in: EVENTI_ACCESSO } };
  if (tipo === 'assistenza') return { categoria: 'SECURITY', sottoCategoria: { $in: EVENTI_ASSISTENZA } };
  return { $or: [{ categoria: 'DATA', modulo: { $ne: null } }, { categoria: 'AUTH', sottoCategoria: { $regex: '^auth\\.account_' } }] };
}

/** Il tipo di un evento già ammesso (pura) */
export function tipoDi(e: Pick<IAzioneLog, 'categoria' | 'sottoCategoria'>): TipoAttivita {
  const s = String(e.sottoCategoria ?? '');
  if (EVENTI_ACCESSO.includes(s)) return 'accessi';
  if (EVENTI_ASSISTENZA.includes(s)) return 'assistenza';
  return 'modifiche';
}

export interface FiltriAttivita {
  tipo?: string;
  /** ISO: dal (compreso) e al (compreso) */
  dal?: string;
  al?: string;
  /** Email di chi ha agito */
  persona?: string;
  /** Chiave del modulo o 'piattaforma' */
  modulo?: string;
  cerca?: string;
}

const testo = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() !== '' ? v.trim() : undefined);
const data = (v: unknown): Date | undefined => {
  const t = testo(v);
  const d = t ? new Date(t) : undefined;
  return d && !Number.isNaN(d.getTime()) ? d : undefined;
};

/** La query: sempre il tenant e la lista ammessa, poi i filtri (pura; i valori non testuali si ignorano) */
export function queryAttivita(tenantId: number, f: FiltriAttivita): FilterQuery<IAzioneLog> {
  const tipo = testo(f.tipo) as TipoAttivita | undefined;
  const tipi = tipo && TIPI_ATTIVITA.includes(tipo) ? [tipo] : [...TIPI_ATTIVITA];
  const e: FilterQuery<IAzioneLog>[] = [{ 'origine.dettagli.tenantId': tenantId }, { $or: tipi.map(condizioneTipo) }];
  const dal = data(f.dal);
  const al = data(f.al);
  if (dal || al) e.push({ timestamp: { ...(dal ? { $gte: dal } : {}), ...(al ? { $lte: al } : {}) } });
  const persona = testo(f.persona);
  if (persona) e.push({ 'origine.dettagli.email': persona });
  const modulo = testo(f.modulo);
  if (modulo) e.push({ modulo: modulo === PIATTAFORMA ? null : (chiaveModulo(modulo) ?? '\u0000') });
  const cerca = testo(f.cerca);
  if (cerca) e.push({ 'risultato.messaggio': { $regex: letterale(cerca.slice(0, MAX_CERCA)), $options: 'i' } });
  return { $and: e };
}

export interface VoceAttivita {
  id: string;
  quando: string;
  tipo: TipoAttivita;
  /** Email di chi ha agito, o "Assistenza EDG (nome)" */
  chi: string;
  /** true se ha agito EDG (accesso assistito) */
  edg: boolean;
  cosa: string;
  modulo: string | null;
  esito: 'successo' | 'fallito' | 'parziale';
}

/** Il messaggio per il cliente: senza l'email di chi agisce (c'è già in "chi") e senza il nome del tenant (pura) */
export function testoPerIlCliente(messaggio: string, email: string | null, sottoCategoria: string): string {
  let t = messaggio;
  if (email) {
    const e = letterale(email);
    t = t.replace(new RegExp(`\\s*\\(\\s*${e}\\s*\\)`, 'gi'), '').replace(new RegExp(`\\s*:\\s*${e}\\s*$`, 'i'), '').replace(new RegExp(e, 'gi'), '');
  }
  t = t.replace(/\s+nel tenant «[^»]*»/g, '').replace(/\s{2,}/g, ' ').trim().replace(/[\s:·,]+$/, '');
  // "Ingresso" e non "Accesso": il tipo della voce si chiama già Accesso
  if (sottoCategoria === 'auth.login_success') return 'Ingresso';
  if (sottoCategoria === 'auth.logout') return 'Uscita';
  if (sottoCategoria === 'auth.login_failed') return t.replace(/^Login fallito/i, 'Ingresso non riuscito') || 'Ingresso non riuscito';
  if (sottoCategoria === 'auth.assistenza_entrata') return t.replace(/^Ingresso/, "L'assistenza EDG è entrata");
  return t;
}

/** Una voce per il cliente (pura) */
export function presentaAttivita(e: IAzioneLog): VoceAttivita {
  const tipo = tipoDi(e);
  const dettagli = (e.azione?.dettagli ?? {}) as Record<string, any>;
  const email: string | null = e.origine?.dettagli?.email ?? null;
  const operatore: string | null = dettagli.assistenza?.operatore ?? (typeof dettagli.operatore === 'string' ? dettagli.operatore : dettagli.operatore?.nome) ?? null;
  const edg = tipo === 'assistenza' || !!dettagli.assistenza;
  const chi = edg ? (operatore ? `Assistenza EDG (${operatore})` : 'Assistenza EDG') : (email ?? (e.origine?.tipo === 'sistema' ? 'Automatico' : '—'));
  return {
    id: String(e._id),
    quando: new Date(e.timestamp).toISOString(),
    tipo,
    chi,
    edg,
    cosa: testoPerIlCliente(e.risultato?.messaggio || e.azione?.operazione || '', email, String(e.sottoCategoria ?? '')),
    modulo: e.modulo ?? null,
    esito: e.risultato?.esito ?? 'successo',
  };
}
