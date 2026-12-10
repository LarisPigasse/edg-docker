// =============================================================================
// Promemoria delle scadenze dei moduli (2026-12-10)
// =============================================================================
// Una volta al giorno (job 'auth.module-reminders'): per ogni attivazione in
// prova, attiva con una fine o scaduta, i promemoria dovuti (utils/
// promemoriaModuli.ts) che non sono ancora partiti. Ogni promemoria va:
//   - agli amministratori attivi del tenant (ruolo admin), uno per uno
//   - all'operatore EDG che segue il cliente (anagrafica di system-service)
// e si registra in module_reminders con l'esito per destinatario. Un
// promemoria non riuscito si riprova i giorni dopo; uno senza destinatari si
// registra ("nessuno") e non si riprova. Mai sui tenant demo, disattivati o
// di sistema. Non dipende dalla sospensione degli invii dei moduli: sono
// comunicazioni di EDG sul contratto.
// =============================================================================
import { Op } from 'sequelize';
import { logger } from '../../../services/logger';
import { promemoriaDovuti, testiPromemoria, type Destinatario, type PromemoriaDovuto } from '../utils/promemoriaModuli';
import { nomeAccount } from '../utils/assistenza';

const EMAIL_SERVICE_URL = (process.env.EMAIL_SERVICE_URL || 'http://email-service:3002').replace(/\/$/, '');
const SYSTEM_SERVICE_URL = (process.env.SYSTEM_SERVICE_URL || 'http://system-service:3004').replace(/\/$/, '');
const APP_FRONTEND_URL = (process.env.APP_FRONTEND_URL || 'http://localhost:5174').replace(/\/$/, '');
const PRO_FRONTEND_URL = (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/$/, '');
const TIMEOUT_MS = 8192;

interface Contatto {
  nome: string;
  email: string | null;
}

export interface DestinatarioRegistrato {
  email: string;
  chi: Destinatario;
  esito: 'inviato' | 'fallito';
  errore?: string;
}

export interface EsitoGiro {
  inviati: number;
  falliti: number;
  senzaDestinatari: number;
}

async function conTempo(url: string, init: RequestInit = {}): Promise<Response> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

/** L'operatore EDG che segue il cliente, dall'anagrafica; null se non c'è o non risponde */
async function operatoreDelCliente(clienteUuid: string | null): Promise<Contatto | null> {
  if (!clienteUuid) return null;
  try {
    const r = await conTempo(`${SYSTEM_SERVICE_URL}/internal/anagrafiche/${encodeURIComponent(clienteUuid)}/contatti`, {
      headers: { 'x-gateway-secret': process.env.GATEWAY_SECRET ?? '' },
    });
    if (!r.ok) return null;
    const s = ((await r.json()) as { data?: { seguitoDa?: { nome: string; email: string | null; isActive: boolean } | null } }).data?.seguitoDa;
    return s && s.isActive && s.email ? { nome: s.nome, email: s.email } : null;
  } catch {
    return null;
  }
}

async function inviaEmail(to: string, data: Record<string, unknown>, subject: string): Promise<void> {
  const r = await conTempo(`${EMAIL_SERVICE_URL}/email/send`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ to, subject, template: 'moduli/promemoria', data }),
  });
  if (!r.ok) {
    const corpo = (await r.json().catch(() => null)) as { error?: string } | null;
    throw new Error(corpo?.error ?? `email-service ha risposto ${r.status}`);
  }
}

export class ModuleReminderService {
  constructor(
    private tenantModuleModel: any,
    private tenantModel: any,
    private moduleModel: any,
    private accountModel: any,
    private roleModel: any,
    private reminderModel: any
  ) {}

  /** Gli amministratori attivi del tenant */
  private async amministratori(tenantId: number): Promise<{ email: string; nome: string }[]> {
    const admin = await this.roleModel.findOne({ where: { name: 'admin' }, attributes: ['id'] });
    if (!admin) return [];
    const account = await this.accountModel.findAll({
      where: { tenantId, roleId: admin.id, isActive: true },
      attributes: ['email', 'firstName', 'lastName'],
    });
    return account.map((a: any) => ({ email: a.email, nome: nomeAccount(a) }));
  }

  /** Un giro: tutti i promemoria dovuti oggi */
  async esegui(adesso: Date = new Date()): Promise<EsitoGiro> {
    const esito: EsitoGiro = { inviati: 0, falliti: 0, senzaDestinatari: 0 };
    const attivazioni = await this.tenantModuleModel.findAll({
      where: {
        [Op.or]: [{ status: { [Op.in]: ['prova', 'attivo'] }, endsAt: { [Op.ne]: null } }, { status: 'scaduto', expiredAt: { [Op.ne]: null } }],
      },
      include: [{ model: this.tenantModel, as: 'tenant', attributes: ['id', 'name', 'clienteUuid', 'isActive', 'isSystem', 'isDemo'] }],
    });
    const nomi = new Map<string, string>(
      (await this.moduleModel.findAll({ attributes: ['key', 'name'] })).map((m: any) => [m.key, m.name])
    );
    for (const a of attivazioni) {
      const t = a.tenant;
      if (!t || t.isSystem || t.isDemo || !t.isActive) continue;
      for (const p of promemoriaDovuti(a, adesso)) {
        const prima = await this.reminderModel.findOne({
          where: { tenantModuleId: a.id, evento: p.evento, soglia: p.soglia, riferimento: p.riferimento },
        });
        if (prima && prima.esito !== 'fallito') continue; // già mandato (o senza destinatari)
        const r = await this.manda(a, t, nomi.get(a.module) ?? a.module, p);
        const valori = {
          tenantModuleId: a.id,
          tenantId: t.id,
          module: a.module,
          evento: p.evento,
          soglia: p.soglia,
          statoAttivazione: a.status,
          riferimento: p.riferimento,
          destinatari: r.destinatari,
          esito: r.esito,
        };
        if (prima) await prima.update({ ...valori, tentativi: prima.tentativi + 1 });
        else await this.reminderModel.create(valori);
        if (r.esito === 'nessuno') esito.senzaDestinatari++;
        else if (r.esito === 'fallito') esito.falliti++;
        else esito.inviati++;
      }
    }
    return esito;
  }

  private async manda(a: any, t: any, modulo: string, p: PromemoriaDovuto): Promise<{ destinatari: DestinatarioRegistrato[]; esito: string }> {
    const [admin, operatore] = await Promise.all([this.amministratori(t.id), operatoreDelCliente(t.clienteUuid)]);
    // lo stato prima della scadenza: per "scaduto" ed "eliminazione" il tipo non serve
    const dati = { evento: p.evento, stato: a.status, modulo, tenant: t.name, riferimento: p.riferimento, giorni: p.giorni, contatto: operatore };
    const destinatari: DestinatarioRegistrato[] = [];

    const tenta = async (email: string, chi: Destinatario, nome: string) => {
      const testi = testiPromemoria(dati, chi);
      const link = chi === 'cliente' ? (p.evento === 'fine' ? `${APP_FRONTEND_URL}/${a.module}` : APP_FRONTEND_URL) : `${PRO_FRONTEND_URL}/sistema/tenant/${t.id}`;
      try {
        await inviaEmail(email, { ...testi, nome, modulo, link }, testi.oggetto);
        destinatari.push({ email, chi, esito: 'inviato' });
      } catch (err) {
        destinatari.push({ email, chi, esito: 'fallito', errore: (err as Error).message.slice(0, 256) });
      }
    };
    for (const u of admin) await tenta(u.email, 'cliente', u.nome);
    if (operatore?.email) await tenta(operatore.email, 'edg', operatore.nome);

    const riusciti = destinatari.filter(d => d.esito === 'inviato').length;
    const esito = destinatari.length === 0 ? 'nessuno' : riusciti === destinatari.length ? 'inviato' : riusciti === 0 ? 'fallito' : 'parziale';
    logger.info(
      'module.reminder',
      `Promemoria ${p.evento}${p.evento === 'fine' ? ` (${p.soglia} ${p.soglia === 1 ? 'giorno' : 'giorni'})` : ''} di '${a.module}' per il tenant #${t.id}: ${esito} (${riusciti}/${destinatari.length})`,
      { tenantId: t.id, module: a.module, evento: p.evento, soglia: p.soglia, riferimento: p.riferimento, destinatari: destinatari.map(d => ({ chi: d.chi, esito: d.esito })) },
      'EMAIL'
    );
    return { destinatari, esito };
  }
}
