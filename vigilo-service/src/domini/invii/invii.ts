// =============================================================================
// Email del tenant sospese: le regole (pure)
// =============================================================================
// Le email automatiche di Vigilo (avvisi subito, riepilogo, "Vigilo è pronto")
// si possono sospendere da due parti, ciascuna con il suo interruttore:
//   cliente  l'amministratore del tenant (vigilo.config), da Configurazione
//   edg      root da EDG Pro; il cliente la vede ma non può toglierla
// Basta una sospensione per fermarle. Intanto gli avvisi restano nell'app e
// le email in coda si chiudono con il motivo: alla ripresa non parte niente
// di vecchio. Vale fino a quando qualcuno la toglie.
// =============================================================================

/** Chi può sospendere */
export const PARTI_SOSPENSIONE = ['cliente', 'edg'] as const;
export type ParteSospensione = (typeof PARTI_SOSPENSIONE)[number];

/** Una sospensione: quando e da chi */
export interface Sospensione {
  /** ISO */
  il: string;
  /** Account che ha sospeso (null se non noto) */
  da: number | null;
  email: string | null;
}

/** Colonna impostazioni.invii */
export type InviiDelTenant = Partial<Record<ParteSospensione, Sospensione | null>>;

/** Motivo con cui si chiudono le consegne email non mandate */
export const MOTIVI_SOSPENSIONE: Record<ParteSospensione, string> = {
  edg: 'Email sospese da EDG: avviso solo nell’app',
  cliente: 'Email sospese dall’amministratore: avviso solo nell’app',
};

/** Il motivo per cui le email sono ferme, o null se partono; EDG prima del cliente */
export function motivoSospensione(invii: InviiDelTenant | null | undefined): string | null {
  if (invii?.edg) return MOTIVI_SOSPENSIONE.edg;
  if (invii?.cliente) return MOTIVI_SOSPENSIONE.cliente;
  return null;
}

/** Lo stato per le interfacce */
export interface StatoInvii {
  /** Le email partono? (né sospese né tenant demo con le email spente) */
  attive: boolean;
  cliente: Sospensione | null;
  edg: Sospensione | null;
}

export const statoInvii = (invii: InviiDelTenant | null | undefined, demoSpente = false): StatoInvii => ({
  attive: !demoSpente && !motivoSospensione(invii),
  cliente: invii?.cliente ?? null,
  edg: invii?.edg ?? null,
});
