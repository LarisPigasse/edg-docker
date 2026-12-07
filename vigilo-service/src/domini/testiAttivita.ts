// =============================================================================
// Testi delle attività (registro letto anche dal cliente, ADR133/ADR134)
// =============================================================================
// Regole uguali per tutti i messaggi di traccia(): prima che cosa è successo,
// poi la scadenza, poi il soggetto ("Revisione eseguita · Furgone consegne 02");
// date e numeri all'italiana ("20 dic 2026", "123.456 km"); gli stati con le
// parole dell'app (attivo, sospeso, archiviato, accordati al tipo), mai i codici.
// =============================================================================
import type { Giorno, UnitaUso } from '../regole';
import { dataBreve, numero } from '../regole/testi';
import type { StatoSoggetto, TipoSoggetto } from './valori';

/** Il nome del tipo è femminile ("la sede è archiviata"), come in app-frontend */
const FEMMINILE: Record<TipoSoggetto, boolean> = { veicolo: false, macchina: true, attrezzatura: true, sede: true, persona: true, azienda: true };

const STATI: Record<StatoSoggetto, [string, string]> = {
  'in-servizio': ['attivo', 'attiva'],
  fermo: ['sospeso', 'sospesa'],
  dismesso: ['archiviato', 'archiviata'],
};

/** "attivo", "archiviata"… accordato al tipo */
export const parolaStato = (stato: StatoSoggetto, tipo: TipoSoggetto): string => STATI[stato][FEMMINILE[tipo] ? 1 : 0];

/** "Fiat Ducato 01: ora archiviato (prima attivo)" */
export const cambioStato = (nome: string, tipo: TipoSoggetto, prima: StatoSoggetto | null | undefined, dopo: StatoSoggetto): string =>
  `${nome}: ora ${parolaStato(dopo, tipo)}${prima && prima !== dopo ? ` (prima ${parolaStato(prima, tipo)})` : ''}`;

/** Il titolo di una scadenza: il suo o quello del controllo */
export const titoloScadenza = (s: { titolo?: string | null; controllo?: { nome: string } | null } | null | undefined): string =>
  s?.titolo || s?.controllo?.nome || 'Scadenza';

/** Il testo con il soggetto in fondo, se c'è: "… · Furgone consegne 02" */
export const conSoggetto = (testo: string, soggetto: string | null | undefined): string => (soggetto ? `${testo} · ${soggetto}` : testo);

/** "20 dic 2026" (sempre con l'anno: il registro si legge anche anni dopo) */
export const giornoConAnno = (g: Giorno): string => dataBreve(g, '1900-01-01' as Giorno);

/** "123.456 km", "1.024 ore" */
export const misura = (n: number, unita: UnitaUso | string | null | undefined): string => `${numero(n)}${unita ? ` ${unita}` : ''}`;

/** "Contatore dei km", "Contatore delle ore" */
export const nomeContatore = (unita: UnitaUso | string): string => (unita === 'km' ? 'Contatore dei km' : unita === 'ore' ? 'Contatore delle ore' : `Contatore (${unita})`);

/**
 * Una decisione sugli aggiornamenti della libreria: "Aggiornamento della
 * libreria accettato in parte: Revisione", "Voce tolta dalla libreria,
 * tenuta come propria: X" (per un ritiro "accettato" = disattivata)
 */
export function testoDecisione(ritiro: boolean, esito: string, nome: string): string {
  if (ritiro) return `Voce tolta dalla libreria, ${esito === 'accettato' ? 'disattivata' : 'tenuta come propria'}: ${nome}`;
  const come = esito === 'accettato' ? 'accettato' : esito === 'parziale' ? 'accettato in parte' : 'rifiutato';
  return `Aggiornamento della libreria ${come}: ${nome}`;
}
