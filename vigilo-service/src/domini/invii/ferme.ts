// =============================================================================
// Le email automatiche del tenant partono? Un solo controllo per tutti gli invii
// =============================================================================
// Usato da invio (avvisi subito), riepilogo e "Vigilo è pronto": restituisce
// il motivo per cui le email sono ferme (tenant demo, sospese da EDG o dal
// cliente) oppure null. Chi invia chiude le consegne con questo motivo.
// =============================================================================
import { ImpostazioniTenant } from '../modelli';
import { MOTIVO_EMAIL_SPENTE, emailSpente } from '../demo/email';
import { motivoSospensione } from './invii';

export async function motivoEmailFerme(idTenant: number, adesso: Date = new Date()): Promise<string | null> {
  if (await emailSpente(idTenant, adesso)) return MOTIVO_EMAIL_SPENTE;
  const imp = await ImpostazioniTenant.findByPk(idTenant, { attributes: ['idTenant', 'invii'] });
  return motivoSospensione(imp?.invii);
}
