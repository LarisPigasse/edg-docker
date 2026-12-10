// =============================================================================
// Promemoria delle scadenze dei moduli: quando e che cosa dire (pure)
// =============================================================================
// Eventi di un'attivazione:
//   fine          prova o abbonamento che finisce: alle soglie (32, 8, 1 giorni)
//                 parte solo la soglia più vicina non ancora mandata (chi
//                 attiva una prova di 5 giorni riceve quella da 8, non tre insieme)
//   scaduto       il periodo è finito: una volta, entro FINESTRA_SCADUTO giorni
//                 dalla fine (all'avvio del servizio non si scrive a chi è
//                 scaduto mesi fa)
//   eliminazione  i dati si eliminano tra GIORNI_ELIMINAZIONE giorni: una volta
// Parametri dall'ambiente con limiti invalicabili.
// =============================================================================
import { DATA_RETENTION_DAYS } from '../types/module.types';
import { dataPurgeDate } from '../services/moduleRules';
import { giorniA } from './situazioneModuli';
import { interoLimitato } from './persone';

export type EventoPromemoria = 'fine' | 'scaduto' | 'eliminazione';
export type Destinatario = 'cliente' | 'edg';

/** Soglie prima della fine: da 1 a 4 valori fra 1 e 128 giorni */
export function sogliePromemoria(env: unknown = process.env.MODULI_PROMEMORIA_SOGLIE): number[] {
  const valori = String(env ?? '')
    .split(',')
    .map(v => Number(v.trim()))
    .filter(v => Number.isInteger(v) && v >= 1 && v <= 128);
  const uniche = [...new Set(valori)].sort((a, b) => b - a).slice(0, 4);
  return uniche.length ? uniche : [32, 8, 1];
}

export const giorniEliminazione = (env: unknown = process.env.MODULI_PROMEMORIA_ELIMINAZIONE): number => interoLimitato(env, 8, 1, 32);
export const oraPromemoria = (env: unknown = process.env.MODULI_PROMEMORIA_ORA): number => interoLimitato(env, 9, 0, 23);
/** Giorni dopo la fine entro cui si manda ancora "è scaduto" */
export const FINESTRA_SCADUTO = 8;

export interface PromemoriaDovuto {
  evento: EventoPromemoria;
  soglia: number;
  /** La data a cui si riferisce: fine del periodo o eliminazione dei dati */
  riferimento: Date;
  giorni: number;
}

interface Attivazione {
  status: string;
  endsAt: Date | string | null;
  expiredAt: Date | string | null;
}

/** I promemoria dovuti oggi per un'attivazione (prima di guardare se sono già partiti) */
export function promemoriaDovuti(a: Attivazione, adesso: Date, soglie: number[] = sogliePromemoria(), eliminazione = giorniEliminazione()): PromemoriaDovuto[] {
  const dovuti: PromemoriaDovuto[] = [];
  if ((a.status === 'prova' || a.status === 'attivo') && a.endsAt) {
    const fine = new Date(a.endsAt);
    const giorni = giorniA(fine, adesso);
    const vicine = soglie.filter(s => s >= giorni);
    if (giorni >= 0 && vicine.length) dovuti.push({ evento: 'fine', soglia: Math.min(...vicine), riferimento: fine, giorni });
  }
  if (a.status === 'scaduto' && a.expiredAt) {
    const fine = new Date(a.expiredAt);
    if (adesso.getTime() - fine.getTime() <= FINESTRA_SCADUTO * 86_400_000) dovuti.push({ evento: 'scaduto', soglia: 0, riferimento: fine, giorni: giorniA(fine, adesso) });
    const purge = dataPurgeDate(fine);
    const giorni = giorniA(purge, adesso);
    if (giorni > 0 && giorni <= eliminazione) dovuti.push({ evento: 'eliminazione', soglia: eliminazione, riferimento: purge, giorni });
  }
  return dovuti;
}

const DATA = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Rome' });
export const dataEstesa = (d: Date) => DATA.format(d);
const traGiorni = (g: number) => (g <= 0 ? 'oggi' : g === 1 ? 'domani' : `tra ${g} giorni`);

export interface TestiPromemoria {
  oggetto: string;
  /** Riga in evidenza */
  evidenza: string;
  paragrafi: string[];
  linkTesto: string;
}

export interface DatiTesti {
  evento: EventoPromemoria;
  /** 'prova' o 'attivo' (fine); per scaduto ed eliminazione quello che era prima non conta */
  stato: string;
  modulo: string;
  tenant: string;
  riferimento: Date;
  giorni: number;
  /** Il contatto EDG da indicare al cliente (l'operatore che lo segue), se c'è */
  contatto?: { nome: string; email: string | null } | null;
}

/** I testi dell'email, per il cliente o per l'operatore EDG */
export function testiPromemoria(d: DatiTesti, per: Destinatario): TestiPromemoria {
  const quando = dataEstesa(d.riferimento);
  const periodo = d.stato === 'prova' ? 'la prova' : "l'abbonamento";
  const Periodo = d.stato === 'prova' ? 'La prova' : "L'abbonamento";
  const contatto = d.contatto ? ` scrivendo a ${d.contatto.nome}${d.contatto.email ? ` (${d.contatto.email})` : ''}` : '';
  if (per === 'cliente') {
    if (d.evento === 'fine')
      return {
        oggetto: `${d.modulo}: ${periodo} finisce il ${quando}`,
        evidenza: `${Periodo} di ${d.modulo} finisce il ${quando} (${traGiorni(d.giorni)})`,
        paragrafi: [
          d.stato === 'prova'
            ? `Per continuare a usare ${d.modulo} senza interruzioni, contatta EDG${contatto} prima della fine della prova.`
            : `Per rinnovarlo senza interruzioni, contatta EDG${contatto} prima della scadenza.`,
          `Dopo la fine ${d.modulo} non sarà più accessibile; i vostri dati restano conservati per ${DATA_RETENTION_DAYS} giorni.`,
        ],
        linkTesto: `Apri ${d.modulo}`,
      };
    if (d.evento === 'scaduto')
      return {
        oggetto: `${d.modulo} non è più attivo`,
        evidenza: `Il periodo di ${d.modulo} è finito il ${quando}`,
        paragrafi: [
          `${d.modulo} non è più accessibile per ${d.tenant}. I vostri dati restano conservati per ${DATA_RETENTION_DAYS} giorni, fino al ${dataEstesa(dataPurgeDate(d.riferimento))}.`,
          `Per riattivarlo e ritrovare tutto com'era, contatta EDG${contatto}.`,
        ],
        linkTesto: 'Apri EDG App',
      };
    return {
      oggetto: `${d.modulo}: i dati saranno eliminati il ${quando}`,
      evidenza: `I dati di ${d.modulo} saranno eliminati il ${quando} (${traGiorni(d.giorni)})`,
      paragrafi: [
        `Il periodo di ${d.modulo} per ${d.tenant} è finito e i dati sono stati conservati per ${DATA_RETENTION_DAYS} giorni. Il ${quando} saranno eliminati definitivamente.`,
        `Per conservarli, riattiva ${d.modulo} contattando EDG${contatto} prima di quella data.`,
      ],
      linkTesto: 'Apri EDG App',
    };
  }
  // all'operatore EDG che segue il cliente
  if (d.evento === 'fine')
    return {
      oggetto: `${d.tenant}: ${periodo} di ${d.modulo} finisce il ${quando}`,
      evidenza: `${Periodo} di ${d.modulo} per ${d.tenant} finisce il ${quando} (${traGiorni(d.giorni)})`,
      paragrafi: [
        d.stato === 'prova' ? 'Da contattare per proporre il passaggio all’abbonamento.' : 'Da contattare per il rinnovo.',
        'Il cliente ha ricevuto lo stesso promemoria. Il periodo si cambia dalla scheda del tenant in EDG Pro.',
      ],
      linkTesto: 'Apri la scheda del tenant',
    };
  if (d.evento === 'scaduto')
    return {
      oggetto: `${d.tenant}: ${d.modulo} è scaduto`,
      evidenza: `${d.modulo} per ${d.tenant} è scaduto il ${quando}`,
      paragrafi: [
        `I dati restano fino al ${dataEstesa(dataPurgeDate(d.riferimento))}. Il cliente è stato avvisato.`,
        'Per riattivarlo si cambia l’attivazione dalla scheda del tenant in EDG Pro.',
      ],
      linkTesto: 'Apri la scheda del tenant',
    };
  return {
    oggetto: `${d.tenant}: i dati di ${d.modulo} si eliminano il ${quando}`,
    evidenza: `I dati di ${d.modulo} per ${d.tenant} si eliminano il ${quando} (${traGiorni(d.giorni)})`,
    paragrafi: ['Il cliente è stato avvisato. Riattivando il modulo prima di quella data i dati restano.'],
    linkTesto: 'Apri la scheda del tenant',
  };
}
