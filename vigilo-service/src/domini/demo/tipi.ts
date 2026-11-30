// =============================================================================
// Demo — il formato della definizione di un settore (fase 4, ADR117)
// =============================================================================
// Una definizione è SOLO dati (con qualche regola del settore): chi c'è, che
// cosa costa, come deve apparire la demo alla fine. Le date sono funzioni del
// calendario (mai date fisse). Il generatore la esegue con le funzioni del
// servizio, come farebbe un cliente.
// =============================================================================
import type { Giorno } from '../../regole';
import type { RichiestaCalcolo } from '../stima/calcolo.service';
import type { TipoSoggetto } from '../valori';
import type { Calendario } from './calendario';
import type { Casuale } from './casuale';

/** Una data della demo, calcolata dal calendario (e se serve dal caso) */
export type Data = (c: Calendario, r: Casuale) => Giorno;

export interface VoceFornitore {
  k: string;
  nome: string;
  /** Chiave del tipo di fornitore (catalogo comune, F0) */
  tipo: string;
  telefono?: string | null;
  referente?: string | null;
  indirizzo?: string | null;
}

export type Possesso =
  | { modo: 'acquisto'; prezzo: number; anni: number; valoreFinale?: number; dal?: Data }
  | { modo: 'leasing' | 'noleggio'; canone: number; dal?: Data };

export interface VoceSoggetto {
  k: string;
  tipo: Exclude<TipoSoggetto, 'azienda'>;
  nome: string;
  /** Nome della categoria come nella libreria del settore */
  categoria: string;
  identificativo?: string;
  /** Dati del tipo (marca, modello, nascita…): le date sono funzioni */
  dati?: (c: Calendario) => Record<string, unknown>;
  /** Chiave della sede */
  sede?: string;
  /** Persone: costo orario (€/h) */
  costoOrario?: number;
  /** Persone: è l'addetto collegato all'account dell'addetto della demo */
  addetto?: boolean;
  /** Mezzi con contatore: l'uso (km o ore motore) un mese prima dell'inizio, al mese, e la stagione */
  uso?: UsoMezzo;
  possesso?: Possesso;
}

/** L'uso di un mezzo nel tempo: va sul suo contatore della stessa unità */
export interface UsoMezzo {
  unita: 'km' | 'ore';
  /** Valore del contatore un mese prima dell'inizio */
  iniziale: number;
  /** Uso medio di un mese */
  mensile: number;
  /** Pesi dei 12 mesi, gennaio…dicembre (es. più ore d'estate); assente = uniforme */
  stagione?: readonly number[];
}

/** Come si registra la storia di un controllo su un soggetto */
export interface Piano {
  /** Prima scadenza della storia; null = nessuna storia */
  storia: Giorno | null;
  /** Importo tipico (€), 0 = nessuno */
  importo: number;
  /** Chiave del fornitore */
  fornitore?: string;
  /** Manodopera interna fissa: [chiave della persona, ore] */
  manodopera?: readonly (readonly [string, number])[];
  /** Con il numero della fattura */
  riferimento: boolean;
  /** Manutenzione a uso: ogni quanti km o ore (la storia parte dalla curva d'uso) */
  tagliando?: number;
  /** Probabilità che lo faccia il meccanico interno (40% dell'importo) */
  interno?: number;
  /** Probabilità che sia misto, esterno più un'ora del meccanico */
  misto?: number;
  /** La prima volta: esito negativo, da ripresentare dopo 21 giorni */
  negativo?: string;
  /** La prima volta: rinviata di 20 giorni con questo motivo */
  rinvio?: string;
}

export interface GuastoRiparato {
  k: string;
  titolo: string;
  descrizione: string;
  /** Frazione del periodo in cui succede (0 = inizio, 1 = oggi) */
  quando: number;
  fornitore?: string;
  importo: number;
  /** Ore del meccanico interno */
  ore?: number;
}

export interface GuastoAperto {
  k: string;
  titolo: string;
  descrizione: string;
  bloccaUso: boolean;
  /** Entro quando ripararlo, giorni da oggi */
  entroGiorni: number;
}

/** Profilo dei rifornimenti di un mezzo */
export interface ProfiloRifornimenti {
  /** l/100 km per i mezzi a km, l/h per quelli a ore */
  consumo?: number;
  /** Litri di un pieno */
  pieno?: number;
  /** €/l */
  prezzo?: number;
  adblue?: boolean;
  /** Pedaggi: [minimo, massimo] €, ogni quanti mesi (1 = ogni mese) */
  pedaggi?: readonly [number, number];
  pedaggiOgni?: number;
  /** Lavaggi ogni 4 mesi (semirimorchi) */
  lavaggi?: boolean;
}

export interface CostiAnno {
  /** 0 = anno in corso, -1 = l'anno scorso */
  anno: 0 | -1;
  stato: 'consuntivo' | 'preventivo';
  voci: Record<string, number>;
  oreServizio: number;
  kmAnnui: number;
  quotaMezzi: number;
  ricavi: number;
}

export interface StimaDemo {
  descrizione: string;
  /** La richiesta, con mezzo e persona come chiavi della definizione */
  richiesta: Omit<RichiestaCalcolo, 'mezzo' | 'persona'> & { mezzo?: string; persona?: string };
  /** Prezzo applicato (€) */
  prezzo?: number;
  /** Costo reale (€) */
  reale?: number;
}

export interface DefinizioneSettore {
  /** Chiave del settore nella libreria (es. 'trasporto') */
  chiave: string;
  nome: string;
  /** Seme dei numeri casuali: la demo esce sempre uguale */
  seme: number;
  /** Modelli della libreria da avviare (Base aziendale compresa) */
  modelli: readonly string[];
  azienda: { categoria: string; identificativo: string; dati: Record<string, unknown> };
  fornitori: readonly VoceFornitore[];
  /** Il distributore dei rifornimenti */
  distributore: VoceFornitore;
  soggetti: readonly VoceSoggetto[];
  /** Chiave della persona che fa i lavori interni (tagliandi in casa, ore sui guasti) */
  meccanico?: string;
  /** [persona, mezzo, dal (frazione del periodo), al (frazione) ] */
  assegnazioni: readonly (readonly [string, string, number, number?])[];
  /** Controlli non automatici da aggiungere: [soggetto, controllo] */
  manuali: readonly (readonly [string, string])[];
  /** La storia di un controllo su un soggetto (regole del settore) */
  piano(s: VoceSoggetto | { k: 'azienda'; tipo: 'azienda' }, controllo: string, c: Calendario, r: Casuale): Piano;
  /** Controlli a lunga cadenza: solo la data, nel futuro */
  futuro: Readonly<Record<string, Data>>;
  /** 'soggetto|controllo' da lasciare come li propone Vigilo */
  lascia: readonly string[];
  /** 'soggetto|controllo' → la data voluta alla fine (scadute, in tolleranza, vicine) */
  stati: Readonly<Record<string, Data>>;
  guastiRiparati: readonly GuastoRiparato[];
  guastiAperti: readonly GuastoAperto[];
  /** Segnalazioni dell'addetto: [soggetto, controllo, giorni da oggi, note] */
  segnalazioni: readonly (readonly [string, string, number, string])[];
  /** Profilo dei rifornimenti per chiave del mezzo */
  rifornimenti: Readonly<Record<string, ProfiloRifornimenti>>;
  costi: readonly CostiAnno[];
  stime: readonly StimaDemo[];
  /** Documenti di prova sull'ultima registrazione di 'soggetto|controllo' */
  documenti: readonly string[];
}
