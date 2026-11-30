// =============================================================================
// Demo — il comando di root: crea o ricrea la demo di un tenant demo (fase 4c)
// =============================================================================
// Solo root, solo su un tenant demo (lo dice auth-service, non il frontend).
// Il lavoro dura circa un minuto: parte in sottofondo e lo stato si legge con
// statoDemo (fasi: eliminazione → avvio → generazione → avvisi → fatta, o
// errore). Una demo alla volta per tenant; un'istanza di vigilo-service: lo
// stato sta in memoria, l'ultima demo creata nelle impostazioni del tenant.
//   1. elimina tutto (fase 3: un evento "dati eliminati");
//   2. avvia Vigilo con tutte le voci proposte dai modelli del settore, come
//      EDG in preparazione (nessuna email "Vigilo è pronto": tenant demo);
//   3. genera la demo, con il tenant segnato come "in lavorazione" (la
//      generazione degli avvisi lo salta), come admin e addetto del tenant;
//   4. salva com'è stata creata, rigenera gli avvisi, un evento riassuntivo.
// Le email degli avvisi dei tenant demo restano nell'app: root può
// riaccenderle per qualche ora (riaccendiEmail).
// =============================================================================
import { accountTenant, tenantAuth, type TenantAuth } from '../../core/clients/authClient';
import type { Contesto } from '../../core/contesto';
import { capacitaDi } from '../../core/middleware/permessi';
import { PARAMETRI } from '../../core/parametri';
import { logger } from '../../core/services/logger';
import { comeAccount } from '../../core/services/requestContext';
import { ConflictError, NotFoundError, ValidationError } from '../../core/utils/errors';
import { avvia, proposta } from '../avvio/avvio.service';
import { generaAvvisiTenant } from '../avvisi/generazione.service';
import type { DemoDelTenant } from '../impostazioni/impostazioni.model';
import { ImpostazioniTenant } from '../modelli';
import { conTenantInEliminazione } from '../piattaforma/eliminazioni';
import { eliminaDatiTenant } from '../piattaforma/piattaforma.service';
import { generaDemo, type AccountDemo, type EsitoDemo } from './generatore';
import { accountDellaDemo, emailRiaccese, settoriDemo } from './regole';
import { settoreDemo } from './settori';
import type { DefinizioneSettore } from './tipi';

export type FaseDemo = 'eliminazione' | 'avvio' | 'generazione' | 'avvisi' | 'fatta' | 'errore';

export interface LavoroDemo {
  settore: string;
  nome: string;
  fase: FaseDemo;
  iniziataIl: string;
  finitaIl: string | null;
  /** Chi l'ha chiesta (account) */
  da: number;
  esito: Pick<EsitoDemo, 'conteggi' | 'durataMs' | 'problemi' | 'inizio'> | null;
  errore: string | null;
}

/** L'ultimo lavoro per tenant (anche finito): lo stato che vede la finestra */
const lavori = new Map<number, LavoroDemo>();
const finito = (l: LavoroDemo) => l.fase === 'fatta' || l.fase === 'errore';

/** Il tenant come lo dice auth-service, solo se è un tenant demo attivo */
async function tenantDemo(idTenant: number): Promise<TenantAuth> {
  let t: TenantAuth;
  try {
    t = await tenantAuth(idTenant);
  } catch (e) {
    if (/ 404$/.test(String((e as Error).message))) throw new NotFoundError('Tenant');
    throw new ConflictError('auth-service non risponde: riprova fra poco');
  }
  if (t.isSystem || !t.isDemo) throw new ConflictError('Solo su un tenant segnato come demo (SISTEMA › Tenant, solo root)');
  if (!t.isActive) throw new ConflictError('Il tenant demo è disattivato');
  return t;
}

export async function statoDemo(idTenant: number) {
  const imp = await ImpostazioniTenant.findByPk(idTenant, { attributes: ['idTenant', 'demo'] });
  const demo = imp?.demo ?? null;
  return {
    creata: demo?.creata ?? null,
    emailFino: demo && emailRiaccese(demo, new Date()) ? demo.emailFino : null,
    lavoro: lavori.get(idTenant) ?? null,
    settori: settoriDemo(),
    emailOreMassime: PARAMETRI.demoEmailOreMassime,
  };
}

/** Avvia la creazione (o ricreazione) della demo: torna subito, il lavoro va avanti */
export async function creaDemo(ctx: Contesto, idTenant: number, chiave: string): Promise<LavoroDemo> {
  const def = settoreDemo(chiave);
  if (!def) throw new ValidationError(`Il settore "${chiave}" non ha ancora una demo`);
  if (idTenant === ctx.idTenant) throw new ConflictError('Non sul tenant di sistema');
  const t = await tenantDemo(idTenant);
  const corrente = lavori.get(idTenant);
  if (corrente && !finito(corrente)) throw new ConflictError('Una demo è già in preparazione per questo tenant');
  const { admin, addetto } = accountDellaDemo(await accountTenant(idTenant));
  if (!admin) throw new ConflictError('Il tenant demo non ha un account attivo che configura Vigilo (vigilo.config)');
  const lavoro: LavoroDemo = { settore: def.chiave, nome: def.nome, fase: 'eliminazione', iniziataIl: new Date().toISOString(), finitaIl: null, da: ctx.utente.id, esito: null, errore: null };
  lavori.set(idTenant, lavoro);
  void esegui(ctx, t, def, admin, addetto, lavoro);
  return lavoro;
}

async function esegui(ctx: Contesto, t: TenantAuth, def: DefinizioneSettore, admin: AccountDemo, addetto: AccountDemo | null, lavoro: LavoroDemo) {
  const idTenant = t.id;
  const autore = { id: ctx.utente.id, email: ctx.utente.email, tenantId: ctx.idTenant };
  try {
    await eliminaDatiTenant(ctx, idTenant, 'tutto');
    const esito = await conTenantInEliminazione(idTenant, async () => {
      lavoro.fase = 'avvio';
      // EDG prepara la demo: avvio come in una sessione assistita di preparazione
      const permessi = ['vigilo.*'];
      const ctxAvvio: Contesto = {
        idTenant,
        oggi: ctx.oggi,
        capacita: capacitaDi(permessi),
        silenzioso: true,
        utente: {
          id: admin.id,
          email: admin.email,
          role: 'cliente',
          tenantId: idTenant,
          roleId: 0,
          permissions: permessi,
          systemTenant: false,
          assistenza: {
            id: 0,
            modo: 'preparazione',
            operatore: { id: ctx.utente.id, email: ctx.utente.email, nome: 'EDG' },
            tenant: { id: idTenant, nome: t.name },
            scade: new Date(Date.now() + 3_600_000).toISOString(),
          },
        },
      };
      await comeAccount(admin.id, async () => {
        const p = await proposta(ctxAvvio, [...def.modelli]);
        await avvia(ctxAvvio, { modelli: [...def.modelli], categorie: p.categorie.map(c => c.lib.chiave), controlli: p.controlli.map(c => c.lib.chiave) });
      });
      lavoro.fase = 'generazione';
      return generaDemo({ idTenant, nomeTenant: t.name, definizione: def, admin, addetto, oggi: ctx.oggi });
    });
    const demo: DemoDelTenant = {
      creata: {
        settore: def.chiave,
        nome: def.nome,
        creataIl: new Date().toISOString(),
        creataDa: ctx.utente.id,
        mesi: PARAMETRI.demoMesi,
        inizio: esito.inizio,
        conteggi: esito.conteggi,
        durataMs: esito.durataMs,
      },
      emailFino: null,
    };
    await ImpostazioniTenant.update({ demo }, { where: { idTenant } });
    lavoro.fase = 'avvisi';
    await generaAvvisiTenant(idTenant);
    lavoro.esito = { conteggi: esito.conteggi, durataMs: esito.durataMs, problemi: esito.problemi, inizio: esito.inizio };
    lavoro.fase = 'fatta';
    lavoro.finitaIl = new Date().toISOString();
    const soggetti = esito.conteggi.soggetti ?? 0;
    const registrazioni = esito.conteggi.registrazioni ?? 0;
    logger.audit(
      'vigilo.demo.creata',
      `Demo ${def.nome} creata nel tenant ${idTenant} "${t.name}": ${soggetti} soggetti, ${registrazioni} registrazioni, ${esito.conteggi.rifornimenti ?? 0} rifornimenti${esito.problemi.length ? `, ${esito.problemi.length} voci non riuscite` : ''}`,
      autore,
      { tenantDemo: idTenant, settore: def.chiave, conteggi: esito.conteggi, durataMs: esito.durataMs, problemi: esito.problemi },
      'AUDIT'
    );
  } catch (err) {
    lavoro.fase = 'errore';
    lavoro.errore = err instanceof Error ? err.message : String(err);
    lavoro.finitaIl = new Date().toISOString();
    logger.error('vigilo.demo', `Demo ${def.nome} nel tenant ${idTenant} non riuscita: ${lavoro.errore}`, { tenantDemo: idTenant, settore: def.chiave }, 'AUDIT', autore);
  }
}

/** Riaccende le email degli avvisi del tenant demo per `ore` ore (0 = le rispegne) */
export async function riaccendiEmail(ctx: Contesto, idTenant: number, ore: number) {
  if (ore < 0 || ore > PARAMETRI.demoEmailOreMassime) throw new ValidationError(`Da 0 a ${PARAMETRI.demoEmailOreMassime} ore`);
  const t = await tenantDemo(idTenant);
  const imp = await ImpostazioniTenant.findByPk(idTenant);
  if (!imp?.avviatoIl) throw new ConflictError('Vigilo non è ancora avviato in questo tenant');
  const emailFino = ore > 0 ? new Date(Date.now() + ore * 3_600_000).toISOString() : null;
  await imp.update({ demo: { creata: imp.demo?.creata ?? null, emailFino } });
  logger.audit(
    'vigilo.demo.email',
    ore > 0
      ? `Email degli avvisi del tenant demo ${idTenant} "${t.name}" riaccese per ${ore} ${ore === 1 ? 'ora' : 'ore'}`
      : `Email degli avvisi del tenant demo ${idTenant} "${t.name}" di nuovo solo nell'app`,
    { id: ctx.utente.id, email: ctx.utente.email, tenantId: ctx.idTenant },
    { tenantDemo: idTenant, ore, emailFino },
    'AUDIT'
  );
  return { emailFino };
}
