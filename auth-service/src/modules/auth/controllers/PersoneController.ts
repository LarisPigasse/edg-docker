// src/modules/auth/controllers/PersoneController.ts
// =============================================================================
// Le persone del cliente (ADR136) - /auth/persone
// =============================================================================
// L'amministratore del cliente gestisce gli account del SUO tenant (sempre
// quello del token, mai un parametro): elenco con il limite, ruoli
// assegnabili, nuovo account con la password scelta da lui, modifica,
// nuova password, disattiva/riattiva, chiudi le sessioni, elimina se mai
// usato. Regole in utils/persone.ts. Ogni azione, riuscita o rifiutata, va
// nel registro con gli eventi auth.account_* e compare nelle Attività del
// cliente (ADR133).
// Il limite di account attivi si controlla con il tenant bloccato (FOR
// UPDATE): due creazioni contemporanee non lo superano.
// =============================================================================
import { Request, Response } from 'express';
import { redisService } from '../../../core/services/RedisService';
import { logger } from '../../../services/logger';
import { requestActor } from '../../../services/requestActor';
import { ModuliNonRaggiungibili, scollegaAccountDaiModuli } from '../../../clients/ModuliAccountClient';
import { badRequest, conflict, createdResponse, errorResponse, forbidden, notFound, serverError, successResponse } from '../utils/response';
import { PasswordUtils } from '../utils/password';
import { ORDINE_RUOLI, RUOLI_DEL_CLIENTE, erroreLimite, limiteDelTenant, nomePersona, vistaPersona } from '../utils/persone';

const EMAIL_NON_DISPONIBILE = 'Email non disponibile: usane un’altra';

export class PersoneController {
  constructor(
    private Account: any,
    private Role: any,
    private Session: any,
    private Tenant: any
  ) {}

  // --- registro ---------------------------------------------------------------
  private audit(req: Request, azione: string, messaggio: string, meta?: Record<string, unknown>): void {
    const actor = requestActor(req);
    if (actor) logger.audit(azione, messaggio, actor, meta);
    else logger.info(azione, messaggio, meta);
  }

  private negato(req: Request, azione: string, messaggio: string, meta?: Record<string, unknown>): void {
    logger.auditFailure(azione, messaggio, requestActor(req), meta);
  }

  private errore(req: Request, res: Response, azione: string, err: unknown, testo: string): void {
    logger.error(azione, testo, { error: String(err) }, 'AUTH', requestActor(req));
    console.error(`[PersoneController] ${azione}:`, err);
    serverError(res, testo);
  }

  // --- chi chiama -------------------------------------------------------------
  private tenantId = (req: Request): number => Number((req as any).account?.tenantId);
  private idChiama = (req: Request): number => Number((req as any).accountId);

  /** Difesa in profondità: in accesso assistito niente modifiche (le blocca già il gateway) */
  private inAssistenza(req: Request, res: Response): boolean {
    if (!(req as any).account?.assistenza) return false;
    forbidden(res, 'In accesso assistito le persone si guardano soltanto');
    return true;
  }

  /** L'account del tenant di chi chiama, con il ruolo; altrimenti 404 */
  private async trova(req: Request, res: Response): Promise<any | null> {
    const account = await this.Account.findOne({
      where: { uuid: req.params.uuid, tenantId: this.tenantId(req) },
      include: [{ model: this.Role, as: 'role', attributes: ['id', 'name'] }],
    });
    if (!account) notFound(res, 'Account');
    return account;
  }

  /** Il ruolo, se è uno di quelli del cliente */
  private async ruoloDelCliente(roleId: number): Promise<any | null> {
    const role = await this.Role.findByPk(roleId, { attributes: ['id', 'name'] });
    return role && RUOLI_DEL_CLIENTE[role.name] ? role : null;
  }

  /** Account attivi e limite, con il tenant bloccato nella transazione */
  private async limite(tenantId: number, transaction: any): Promise<{ attivi: number; limite: number }> {
    const tenant = await this.Tenant.findByPk(tenantId, { attributes: ['id', 'maxAccounts'], transaction, lock: transaction.LOCK.UPDATE });
    const attivi = await this.Account.count({ where: { tenantId, isActive: true }, transaction });
    return { attivi, limite: limiteDelTenant(tenant?.maxAccounts) };
  }

  /** Chiude le sessioni aperte dell'account (anche i token già dati, via Redis); quante */
  private async chiudiSessioniDi(accountId: number): Promise<number> {
    const aperte = await this.Session.findAll({ where: { accountId, isRevoked: false }, attributes: ['id'] });
    if (!aperte.length) return 0;
    await this.Session.update({ isRevoked: true }, { where: { id: aperte.map((s: any) => s.id) } });
    for (const s of aperte) await redisService.blockSession(s.id);
    return aperte.length;
  }

  private async vista(id: number, idChiama: number) {
    const a = await this.Account.findByPk(id, { include: [{ model: this.Role, as: 'role', attributes: ['id', 'name'] }] });
    return vistaPersona(a, idChiama);
  }

  // --- rotte ------------------------------------------------------------------

  /** GET /auth/persone: le persone del tenant, gli attivi e il limite */
  elenco = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = this.tenantId(req);
      const [tenant, account] = await Promise.all([
        this.Tenant.findByPk(tenantId, { attributes: ['id', 'maxAccounts'] }),
        this.Account.findAll({ where: { tenantId }, include: [{ model: this.Role, as: 'role', attributes: ['id', 'name'] }] }),
      ]);
      const voci = account
        .map((a: any) => vistaPersona(a, this.idChiama(req)))
        .sort((x: any, y: any) => Number(y.attivo) - Number(x.attivo) || nomePersona({ email: x.email, firstName: x.nome, lastName: x.cognome }).localeCompare(nomePersona({ email: y.email, firstName: y.nome, lastName: y.cognome }), 'it'));
      successResponse(res, { voci, attivi: voci.filter((v: any) => v.attivo).length, limite: limiteDelTenant(tenant?.maxAccounts) });
    } catch (e) {
      this.errore(req, res, 'auth.persone_elenco', e, 'Impossibile leggere le persone');
    }
  };

  /** GET /auth/persone/ruoli: i ruoli che il cliente può assegnare */
  ruoli = async (req: Request, res: Response): Promise<void> => {
    try {
      const ruoli = await this.Role.findAll({ where: { name: ORDINE_RUOLI }, attributes: ['id', 'name'] });
      const ordinati = ORDINE_RUOLI.map(n => ruoli.find((r: any) => r.name === n))
        .filter(Boolean)
        .map((r: any) => ({ id: r.id, nome: r.name, descrizione: RUOLI_DEL_CLIENTE[r.name] }));
      successResponse(res, ordinati);
    } catch (e) {
      this.errore(req, res, 'auth.persone_ruoli', e, 'Impossibile leggere i ruoli');
    }
  };

  /** POST /auth/persone: nuovo account, con la password scelta dall'amministratore */
  crea = async (req: Request, res: Response): Promise<void> => {
    if (this.inAssistenza(req, res)) return;
    const { nome, cognome, email, ruolo, password } = req.body;
    const azione = 'auth.account_created';
    try {
      const role = await this.ruoloDelCliente(ruolo);
      if (!role) {
        this.negato(req, azione, `Nuovo account ${email} rifiutato: ruolo non assegnabile`, { email, roleId: ruolo });
        badRequest(res, 'Ruolo non valido');
        return;
      }
      const check = PasswordUtils.validate(password);
      if (!check.valid) {
        badRequest(res, 'Password non valida', check.errors.map(message => ({ field: 'password', message })));
        return;
      }
      const tenantId = this.tenantId(req);
      const hash = await PasswordUtils.hash(password);
      const esito = await this.Account.sequelize.transaction(async (t: any) => {
        const { attivi, limite } = await this.limite(tenantId, t);
        const oltre = erroreLimite(attivi, limite);
        if (oltre) return { oltre };
        const a = await this.Account.create(
          {
            email,
            firstName: nome?.trim() || null,
            lastName: cognome?.trim() || null,
            password: hash,
            roleId: role.id,
            tenantId,
            accountType: 'cliente',
            entityId: null,
            isActive: true,
            isVerified: true,
            createdByAccountId: this.idChiama(req),
          },
          { transaction: t }
        );
        return { a };
      });
      if (esito.oltre) {
        this.negato(req, azione, `Nuovo account ${email} rifiutato: limite di account raggiunto`, { email });
        conflict(res, esito.oltre);
        return;
      }
      const chi = nomePersona({ email, firstName: nome, lastName: cognome });
      this.audit(req, azione, `Account creato: ${chi === email ? email : `${chi} (${email})`}, ruolo ${role.name}`, {
        accountId: esito.a.id,
        email,
        roleId: role.id,
        tenantId,
      });
      createdResponse(res, await this.vista(esito.a.id, this.idChiama(req)), 'Account creato');
    } catch (e: any) {
      if (e?.name === 'SequelizeUniqueConstraintError') {
        this.negato(req, azione, `Nuovo account rifiutato: email ${email} non disponibile`, { email });
        conflict(res, EMAIL_NON_DISPONIBILE);
        return;
      }
      this.errore(req, res, azione, e, "Errore nella creazione dell'account");
    }
  };

  /** PUT /auth/persone/:uuid: nome, cognome, email, ruolo (mai il proprio ruolo) */
  modifica = async (req: Request, res: Response): Promise<void> => {
    if (this.inAssistenza(req, res)) return;
    const azione = 'auth.account_updated';
    try {
      const a = await this.trova(req, res);
      if (!a) return;
      const { nome, cognome, email, ruolo } = req.body;
      const tu = a.id === this.idChiama(req);
      let nuovoRuolo: any = null;
      if (ruolo !== undefined && ruolo !== a.roleId) {
        if (tu) {
          this.negato(req, azione, `Tentativo di cambiare il proprio ruolo (${a.email})`, { accountId: a.id });
          forbidden(res, 'Non puoi cambiare il tuo ruolo');
          return;
        }
        nuovoRuolo = await this.ruoloDelCliente(ruolo);
        if (!nuovoRuolo) {
          this.negato(req, azione, `Modifica di ${a.email} rifiutata: ruolo non assegnabile`, { accountId: a.id, roleId: ruolo });
          badRequest(res, 'Ruolo non valido');
          return;
        }
      }
      const prima = { nome: a.firstName ?? null, cognome: a.lastName ?? null, email: a.email, ruolo: a.role?.name ?? null };
      if (nome !== undefined) a.firstName = nome?.trim() || null;
      if (cognome !== undefined) a.lastName = cognome?.trim() || null;
      if (email !== undefined) a.email = email;
      if (nuovoRuolo) a.roleId = nuovoRuolo.id;
      await a.save();
      const dopo = { nome: a.firstName ?? null, cognome: a.lastName ?? null, email: a.email, ruolo: nuovoRuolo?.name ?? prima.ruolo };
      const modifiche = Object.fromEntries(
        (Object.keys(prima) as (keyof typeof prima)[]).filter(k => prima[k] !== dopo[k]).map(k => [k, { da: prima[k], a: dopo[k] }])
      );
      if (Object.keys(modifiche).length) {
        const cosa = [nuovoRuolo ? `ruolo ${nuovoRuolo.name}` : '', modifiche.email ? 'email' : '', modifiche.nome || modifiche.cognome ? 'nome' : ''].filter(Boolean).join(', ');
        this.audit(req, azione, `Account modificato: ${nomePersona(a)} (${cosa})`, { accountId: a.id, modifiche });
      }
      successResponse(res, await this.vista(a.id, this.idChiama(req)), 'Account aggiornato');
    } catch (e: any) {
      if (e?.name === 'SequelizeUniqueConstraintError') {
        this.negato(req, azione, `Modifica rifiutata: email ${req.body?.email} non disponibile`, { email: req.body?.email });
        conflict(res, EMAIL_NON_DISPONIBILE);
        return;
      }
      this.errore(req, res, azione, e, "Errore nella modifica dell'account");
    }
  };

  /** POST /auth/persone/:uuid/password: nuova password scelta dall'amministratore; le sessioni si chiudono */
  password = async (req: Request, res: Response): Promise<void> => {
    if (this.inAssistenza(req, res)) return;
    const azione = 'auth.account_updated';
    try {
      const a = await this.trova(req, res);
      if (!a) return;
      if (a.id === this.idChiama(req)) {
        forbidden(res, 'Per la tua password usa "Cambia password" dal tuo menu');
        return;
      }
      const check = PasswordUtils.validate(req.body.password);
      if (!check.valid) {
        badRequest(res, 'Password non valida', check.errors.map(message => ({ field: 'password', message })));
        return;
      }
      a.password = await PasswordUtils.hash(req.body.password);
      await a.save();
      const chiuse = await this.chiudiSessioniDi(a.id);
      this.audit(req, azione, `Password reimpostata: ${nomePersona(a)}`, { accountId: a.id, passwordReimpostata: true, sessioniChiuse: chiuse });
      successResponse(res, await this.vista(a.id, this.idChiama(req)), 'Password reimpostata');
    } catch (e) {
      this.errore(req, res, azione, e, 'Errore nel cambio della password');
    }
  };

  /** PATCH /auth/persone/:uuid/attivo: disattiva (sessioni chiuse) o riattiva (entro il limite) */
  attivo = async (req: Request, res: Response): Promise<void> => {
    if (this.inAssistenza(req, res)) return;
    const azione = 'auth.account_toggled';
    try {
      const a = await this.trova(req, res);
      if (!a) return;
      const attivo: boolean = req.body.attivo;
      if (a.isActive === attivo) {
        successResponse(res, await this.vista(a.id, this.idChiama(req)));
        return;
      }
      if (!attivo && a.id === this.idChiama(req)) {
        this.negato(req, azione, 'Tentativo di disattivare il proprio account', { accountId: a.id });
        forbidden(res, 'Non puoi disattivare il tuo account');
        return;
      }
      if (attivo) {
        const oltre = await this.Account.sequelize.transaction(async (t: any) => {
          const { attivi, limite } = await this.limite(this.tenantId(req), t);
          const e = erroreLimite(attivi, limite);
          if (!e) await a.update({ isActive: true }, { transaction: t });
          return e;
        });
        if (oltre) {
          this.negato(req, azione, `Riattivazione di ${a.email} rifiutata: limite di account raggiunto`, { accountId: a.id });
          conflict(res, oltre);
          return;
        }
        await redisService.unblockAccount(a.id);
      } else {
        await a.update({ isActive: false });
        await this.chiudiSessioniDi(a.id);
        await redisService.blockAccount(a.id);
      }
      this.audit(req, azione, `Account ${attivo ? 'riattivato' : 'disattivato'}: ${nomePersona(a)}`, { accountId: a.id, isActive: attivo });
      successResponse(res, await this.vista(a.id, this.idChiama(req)), attivo ? 'Account riattivato' : 'Account disattivato');
    } catch (e) {
      this.errore(req, res, azione, e, "Errore nel cambio di stato dell'account");
    }
  };

  /** POST /auth/persone/:uuid/sessioni/chiudi: esce da tutti i dispositivi */
  chiudiSessioni = async (req: Request, res: Response): Promise<void> => {
    if (this.inAssistenza(req, res)) return;
    const azione = 'auth.account_sessions_closed';
    try {
      const a = await this.trova(req, res);
      if (!a) return;
      if (a.id === this.idChiama(req)) {
        forbidden(res, 'Per le tue sessioni usa "Esci da tutti i dispositivi"');
        return;
      }
      const chiuse = await this.chiudiSessioniDi(a.id);
      if (chiuse) this.audit(req, azione, `Sessioni chiuse: ${nomePersona(a)} (${chiuse})`, { accountId: a.id, sessioniChiuse: chiuse });
      successResponse(res, { chiuse }, chiuse ? 'Sessioni chiuse' : 'Nessuna sessione aperta');
    } catch (e) {
      this.errore(req, res, azione, e, 'Errore nella chiusura delle sessioni');
    }
  };

  /** DELETE /auth/persone/:uuid: solo se mai usato; prima lo tolgono i moduli */
  elimina = async (req: Request, res: Response): Promise<void> => {
    if (this.inAssistenza(req, res)) return;
    const azione = 'auth.account_deleted';
    try {
      const a = await this.trova(req, res);
      if (!a) return;
      if (a.id === this.idChiama(req)) {
        forbidden(res, 'Non puoi eliminare il tuo account');
        return;
      }
      if (a.lastLogin) {
        this.negato(req, azione, `Eliminazione di ${a.email} rifiutata: l'account è già stato usato`, { accountId: a.id });
        conflict(res, 'Questo account è già stato usato: non si elimina, si disattiva');
        return;
      }
      try {
        await scollegaAccountDaiModuli(a.tenantId, a.id);
      } catch (e) {
        if (!(e instanceof ModuliNonRaggiungibili)) throw e;
        logger.error(azione, `Eliminazione di ${a.email} rimandata: ${e.message}`, { accountId: a.id }, 'AUTH', requestActor(req));
        errorResponse(res, 503, 'Non si può eliminare adesso: riprova tra poco');
        return;
      }
      const chi = nomePersona(a);
      const email = a.email;
      await a.destroy();
      this.audit(req, azione, `Account eliminato: ${chi === email ? email : `${chi} (${email})`}`, { accountId: a.id, email });
      successResponse(res, null, 'Account eliminato');
    } catch (e) {
      this.errore(req, res, azione, e, "Errore nell'eliminazione dell'account");
    }
  };
}
