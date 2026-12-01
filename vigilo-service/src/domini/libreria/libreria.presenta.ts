// =============================================================================
// Libreria di EDG — come esce verso EDG Pro (fase 7, ADR117)
// =============================================================================
// La libreria in sola lettura per il personale EDG: ogni voce con le sue
// parole pronte, cosi' EDG Pro non ripete le regole dei testi. Cadenza,
// preavvisi e tolleranza le scrive frasiControllo; qui gli altri campi, con
// le stesse parole che app-frontend usa negli aggiornamenti della libreria.
// Funzioni pure: le prova Jest senza database.
// =============================================================================
import type { Destinatario } from '../../regole';
import type { CampoAggiuntivo, DatoRegistrazione, RegoleRegistrazione, Richiesta, Rinnovo } from '../valori';

/** L'ordine in cui si dicono i ruoli (come in app-frontend, constants/destinatari) */
const RUOLI = ['ufficio', 'referente', 'assegnatario', 'interessato'] as const;

const DATI_REGISTRAZIONE: Record<DatoRegistrazione, string> = {
  lettura: 'lettura del contatore',
  importo: 'importo',
  fornitore: 'fornitore',
  riferimento: 'riferimento',
  allegato: 'documento',
  manodopera: 'manodopera',
};

/** "a", "a e b", "a, b e c" */
export const elencoParole = (v: string[]): string => (v.length < 2 ? (v[0] ?? '') : `${v.slice(0, -1).join(', ')} e ${v[v.length - 1]}`);

/** "ufficio, referente e consulente@studio.it" */
export function testoDestinatari(lista: Destinatario[] | null | undefined): string {
  const l = lista ?? [];
  const ruoli = RUOLI.filter(r => l.some(d => d.tipo === r));
  const email = l.flatMap(d => (d.tipo === 'email' ? [d.email.trim().toLowerCase()] : []));
  return elencoParole([...ruoli, ...email]) || 'nessuno';
}

export const testoRinnovo = (r: Rinnovo | null | undefined): string =>
  r === 'tacito' ? 'tacito: alla scadenza si rinnova da solo' : 'da confermare a ogni scadenza';

export const testoRinvio = (rinviabile: boolean | null | undefined): string => (rinviabile === false ? 'non si può rinviare' : 'si può rinviare');

export const testoAutomatico = (automatico: boolean | null | undefined): string =>
  automatico ? 'si creano da sole sui soggetti delle categorie' : 'si aggiungono a mano';

/** "chiede importo e documento · facoltativi fornitore · non chiede manodopera" */
export function testoRegistrazione(r: RegoleRegistrazione | null | undefined): string {
  const voci = Object.entries(r ?? {}) as [DatoRegistrazione, Richiesta][];
  const con = (q: Richiesta) => voci.filter(([, v]) => v === q).map(([k]) => DATI_REGISTRAZIONE[k] ?? k);
  const parti = [
    con('obbligatorio').length ? `chiede ${elencoParole(con('obbligatorio'))}` : null,
    con('facoltativo').length ? `facoltativi ${elencoParole(con('facoltativo'))}` : null,
    con('nascosto').length ? `non chiede ${elencoParole(con('nascosto'))}` : null,
  ].filter(Boolean);
  return parti.length ? parti.join(' · ') : 'i dati di sempre';
}

/** "Telaio (obbligatorio) e Portata" */
export function testoCampi(campi: CampoAggiuntivo[] | null | undefined): string {
  const ordinati = (campi ?? []).slice().sort((a, b) => a.ordine - b.ordine);
  return elencoParole(ordinati.map(c => (c.obbligatorio ? `${c.etichetta} (obbligatorio)` : c.etichetta))) || 'nessuno';
}

/** "km e ore" */
export const testoContatori = (contatori: string[] | null | undefined): string => elencoParole(contatori ?? []) || 'nessuno';

// -----------------------------------------------------------------------------
// Settori delle voci e uso presso i tenant
// -----------------------------------------------------------------------------

/** Un settore che propone la voce; preselezionata = già spuntata nella procedura di avvio */
export interface SettoreDellaVoce {
  chiave: string;
  preselezionata: boolean;
}

interface RigaVoce {
  chiaveModello: string;
  tipoVoce: string;
  chiaveVoce: string;
  preselezionata?: boolean | null;
}

/** Chiave di una voce fra le appartenenze: "controllo:veicolo.revisione" */
export const chiaveVoce = (tipo: string, chiave: string): string => `${tipo}:${chiave}`;

/** I settori di ogni voce, nell'ordine dei settori della libreria */
export function appartenenze(voci: RigaVoce[], ordineSettori: string[]): Map<string, SettoreDellaVoce[]> {
  const posto = (k: string) => {
    const i = ordineSettori.indexOf(k);
    return i < 0 ? ordineSettori.length : i;
  };
  const m = new Map<string, SettoreDellaVoce[]>();
  for (const v of voci) {
    const k = chiaveVoce(v.tipoVoce, v.chiaveVoce);
    const l = m.get(k) ?? [];
    l.push({ chiave: v.chiaveModello, preselezionata: !!v.preselezionata });
    m.set(k, l);
  }
  for (const l of m.values()) l.sort((a, b) => posto(a.chiave) - posto(b.chiave));
  return m;
}

interface RigaTenant {
  idTenant: number;
  avviatoIl: Date | string | null;
  modelliApplicati: { chiave: string }[] | null;
  demo: unknown;
}

export interface TenantReali {
  /** I tenant che contano: mai i tenant demo (la demo si ricrea e gonfierebbe i numeri) */
  reali: Set<number>;
  /** Quanti hanno fatto la procedura di avvio */
  avviati: number;
  /** Per settore, quanti tenant avviati lo hanno applicato */
  perSettore: Map<string, number>;
}

/** Dalle impostazioni: chi conta e quali settori ha applicato */
export function tenantReali(righe: RigaTenant[]): TenantReali {
  const reali = righe.filter(r => r.demo == null);
  const avviati = reali.filter(r => r.avviatoIl != null);
  const perSettore = new Map<string, number>();
  for (const r of avviati) {
    for (const k of new Set((r.modelliApplicati ?? []).map(m => m.chiave))) perSettore.set(k, (perSettore.get(k) ?? 0) + 1);
  }
  return { reali: new Set(reali.map(r => r.idTenant)), avviati: avviati.length, perSettore };
}

/** Per chiave di libreria, quanti tenant reali hanno la loro copia attiva (righe: una per chiave e tenant) */
export function inUsoPerChiave(righe: { chiave: string; idTenant: number }[], reali: Set<number>): Map<string, number> {
  const per = new Map<string, Set<number>>();
  for (const r of righe) {
    if (!reali.has(Number(r.idTenant))) continue;
    const s = per.get(r.chiave) ?? new Set<number>();
    s.add(Number(r.idTenant));
    per.set(r.chiave, s);
  }
  return new Map([...per].map(([k, s]) => [k, s.size]));
}
