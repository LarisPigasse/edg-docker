// =============================================================================
// La situazione di un modulo presso i clienti (pure)
// =============================================================================
// Ogni attivazione in parole di contratto:
//   prova           stato 'prova' (ha sempre una fine)
//   abbonamento     stato 'attivo' con una data di fine (si rinnova a mano)
//   senza-scadenza  stato 'attivo' senza data di fine
//   sospeso         stato 'sospeso'
//   scaduto         stato 'scaduto': i dati restano DATA_RETENTION_DAYS giorni
// I giorni rimasti contano fino alla fine (prova, abbonamento) o fino
// all'eliminazione dei dati (scaduto).
// =============================================================================
import { dataPurgeDate } from '../services/moduleRules';

export const TIPI_ATTIVAZIONE = ['prova', 'abbonamento', 'senza-scadenza', 'sospeso', 'scaduto'] as const;
export type TipoAttivazione = (typeof TIPI_ATTIVAZIONE)[number];

const GIORNO_MS = 86_400_000;

export function tipoAttivazione(status: string, endsAt: Date | string | null): TipoAttivazione {
  if (status === 'prova') return 'prova';
  if (status === 'attivo') return endsAt ? 'abbonamento' : 'senza-scadenza';
  if (status === 'sospeso') return 'sospeso';
  return 'scaduto';
}

/** Giorni interi che mancano a una data (0 = entro oggi; negativo = passata) */
export const giorniA = (data: Date | string, adesso: Date): number => Math.ceil((new Date(data).getTime() - adesso.getTime()) / GIORNO_MS);

export interface RigaSituazione {
  tenant: { id: number; name: string; clienteUuid: string | null; isActive: boolean; isDemo: boolean };
  status: string;
  tipo: TipoAttivazione;
  startsAt: string;
  endsAt: string | null;
  expiredAt: string | null;
  /** Solo per gli scaduti: quando si eliminano i dati */
  eliminazioneDati: string | null;
  /** Fino alla fine (prova, abbonamento) o all'eliminazione dei dati (scaduto); null negli altri casi */
  giorniRimasti: number | null;
  notes: string | null;
  /** Promemoria mandati per questa attivazione, dal più recente */
  promemoria: PromemoriaInviato[];
}

export interface PromemoriaInviato {
  evento: string;
  soglia: number;
  statoAttivazione: string;
  riferimento: string;
  esito: string;
  destinatari: { email: string; chi: string; esito: string; errore?: string }[];
  tentativi: number;
  quando: string;
}

export function rigaSituazione(a: any, adesso: Date): RigaSituazione {
  const tipo = tipoAttivazione(a.status, a.endsAt);
  const eliminazione = tipo === 'scaduto' && a.expiredAt ? dataPurgeDate(a.expiredAt) : null;
  const scadenza = tipo === 'prova' || tipo === 'abbonamento' ? a.endsAt : eliminazione;
  const iso = (d: Date | string | null) => (d ? new Date(d).toISOString() : null);
  return {
    tenant: {
      id: a.tenant?.id ?? a.tenantId,
      name: a.tenant?.name ?? `#${a.tenantId}`,
      clienteUuid: a.tenant?.clienteUuid ?? null,
      isActive: !!a.tenant?.isActive,
      isDemo: !!a.tenant?.isDemo,
    },
    status: a.status,
    tipo,
    startsAt: iso(a.startsAt)!,
    endsAt: iso(a.endsAt),
    expiredAt: iso(a.expiredAt),
    eliminazioneDati: iso(eliminazione),
    giorniRimasti: scadenza ? giorniA(scadenza, adesso) : null,
    notes: a.notes ?? null,
    promemoria: ((a.promemoria ?? []) as any[])
      .map(p => ({
        evento: p.evento,
        soglia: p.soglia,
        statoAttivazione: p.statoAttivazione,
        riferimento: iso(p.riferimento)!,
        esito: p.esito,
        destinatari: typeof p.destinatari === 'string' ? JSON.parse(p.destinatari) : (p.destinatari ?? []),
        tentativi: p.tentativi,
        quando: iso(p.updatedAt ?? p.createdAt)!,
      }))
      .sort((x, y) => y.quando.localeCompare(x.quando)),
  };
}
