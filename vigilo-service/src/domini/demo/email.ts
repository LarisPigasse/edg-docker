// =============================================================================
// Demo — le email dei tenant demo restano nell'app (ADR117 fase 4)
// =============================================================================
// Gli account demo non sono persone vere: sui tenant demo gli avvisi si vedono
// nell'app e le email non partono (le consegne email si risolvono con un
// motivo). Root può riaccenderle per un tempo limitato (impostazioni.demo.
// emailFino), es. per mostrare un'email a un cliente: poi si spengono da sole.
// Vale anche per "Vigilo è pronto" all'avvio.
// Se un tenant è demo lo dice auth-service (letto ogni demoVerificaMinuti);
// se auth non risponde vale l'ultimo valore noto, altrimenti "non demo": un
// tenant vero non perde mai le sue email per un guasto.
// =============================================================================
import { tenantAuth } from '../../core/clients/authClient';
import { PARAMETRI } from '../../core/parametri';
import { ImpostazioniTenant } from '../modelli';
import { emailRiaccese } from './regole';

export const MOTIVO_EMAIL_SPENTE = 'Tenant demo: avviso solo nell’app (email spente)';

const letti = new Map<number, { demo: boolean; scade: number }>();

/** Il tenant è demo? (auth-service, con la cache di demoVerificaMinuti) */
export async function eTenantDemo(idTenant: number, adesso = Date.now()): Promise<boolean> {
  const noto = letti.get(idTenant);
  if (noto && noto.scade > adesso) return noto.demo;
  try {
    const t = await tenantAuth(idTenant);
    letti.set(idTenant, { demo: t.isDemo, scade: adesso + PARAMETRI.demoVerificaMinuti * 60_000 });
    return t.isDemo;
  } catch {
    return noto?.demo ?? false;
  }
}

/** Le email degli avvisi del tenant sono spente (tenant demo senza riaccensione in corso)? */
export async function emailSpente(idTenant: number, adesso: Date = new Date()): Promise<boolean> {
  if (!(await eTenantDemo(idTenant, adesso.getTime()))) return false;
  const imp = await ImpostazioniTenant.findByPk(idTenant, { attributes: ['idTenant', 'demo'] });
  return !emailRiaccese(imp?.demo, adesso);
}
