// src/modules/auth/utils/persone.ts
// =============================================================================
// Le persone del cliente (ADR136): regole pure, senza database
// =============================================================================
// L'amministratore del cliente (permesso 'account.persone') gestisce gli
// account del suo tenant da EDG App: crea, modifica, reimposta la password,
// disattiva e riattiva, chiude le sessioni, elimina quelli mai usati.
//   - solo i ruoli del cliente (mai root): anche altri amministratori;
//   - mai il proprio ruolo, mai disattivare o eliminare sé stesso;
//   - al massimo N account attivi: tenants.maxAccounts, altrimenti il
//     predefinito ACCOUNT_PER_CLIENTE (4), con limiti invalicabili 1-1024.
//     Il limite vale solo qui: dagli admin EDG (EDG Pro) non si applica.
// =============================================================================

/** I ruoli che il cliente può assegnare, con le parole per lui */
export const RUOLI_DEL_CLIENTE: Record<string, string> = {
  admin: 'Gestisce tutto, comprese le persone e i loro accessi',
  operatore: 'Lavora nei moduli: inserisce e modifica i dati',
  guest: 'Consulta i moduli senza modificare nulla',
  addetto: 'Vede dal telefono le sue scadenze e i suoi mezzi (Vigilo)',
};

/** Ordine dei ruoli nella scelta */
export const ORDINE_RUOLI = ['admin', 'operatore', 'guest', 'addetto'];

/** Il limite di account attivi: predefinito e limiti invalicabili */
export const LIMITI_ACCOUNT = { predefinito: 4, minimo: 1, massimo: 1024 } as const;

/** Un intero entro i limiti; un valore non valido vale il predefinito */
export function interoLimitato(valore: unknown, predefinito: number, minimo: number, massimo: number): number {
  const n = typeof valore === 'number' ? valore : typeof valore === 'string' && valore.trim() !== '' ? Number(valore) : NaN;
  if (!Number.isInteger(n)) return predefinito;
  return Math.min(Math.max(n, minimo), massimo);
}

/** Il predefinito del servizio (variabile ACCOUNT_PER_CLIENTE) */
export const accountPerCliente = (env: unknown = process.env.ACCOUNT_PER_CLIENTE): number =>
  interoLimitato(env, LIMITI_ACCOUNT.predefinito, LIMITI_ACCOUNT.minimo, LIMITI_ACCOUNT.massimo);

/** Il limite di un tenant: il suo, se c'è, altrimenti il predefinito */
export const limiteDelTenant = (maxAccounts: number | null | undefined, predefinito: number = accountPerCliente()): number =>
  maxAccounts == null ? predefinito : interoLimitato(maxAccounts, predefinito, LIMITI_ACCOUNT.minimo, LIMITI_ACCOUNT.massimo);

/** Perché non si può avere un account attivo in più, o null */
export function erroreLimite(attivi: number, limite: number): string | null {
  if (attivi < limite) return null;
  const quanti = limite === 1 ? '1 account attivo' : `${limite} account attivi`;
  return `Avete raggiunto il numero massimo di account (${quanti}): disattivatene uno o chiedete a EDG di aumentarlo`;
}

/** Si elimina solo un account mai usato: nessun accesso */
export const eliminabile = (a: { lastLogin?: Date | string | null }): boolean => !a.lastLogin;

/** "Mario Rossi", altrimenti l'email */
export function nomePersona(a: { email: string; firstName?: string | null; lastName?: string | null }): string {
  const nome = [a.firstName, a.lastName].filter(v => v && v.trim()).join(' ').trim();
  return nome || a.email;
}

/** Come si mostra un account al cliente */
export interface PersonaView {
  uuid: string;
  nome: string | null;
  cognome: string | null;
  email: string;
  ruolo: { id: number; nome: string } | null;
  attivo: boolean;
  ultimoAccesso: string | null;
  creatoIl: string;
  /** Mai usato: si può eliminare */
  eliminabile: boolean;
  /** È chi guarda: niente ruolo, disattivazione né eliminazione */
  tu: boolean;
}

export function vistaPersona(a: any, idChiChiama: number): PersonaView {
  const iso = (d: unknown) => (d ? new Date(d as string).toISOString() : null);
  return {
    uuid: a.uuid,
    nome: a.firstName ?? null,
    cognome: a.lastName ?? null,
    email: a.email,
    ruolo: a.role ? { id: a.role.id, nome: a.role.name } : null,
    attivo: !!a.isActive,
    ultimoAccesso: iso(a.lastLogin),
    creatoIl: iso(a.createdAt) ?? new Date(0).toISOString(),
    eliminabile: eliminabile(a) && a.id !== idChiChiama,
    tu: a.id === idChiChiama,
  };
}
