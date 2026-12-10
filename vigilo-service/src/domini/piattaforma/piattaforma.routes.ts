// =============================================================================
// Rotte della piattaforma: Vigilo visto da EDG Pro (fase 3, ADR117)
// =============================================================================
// Il gateway non le conta come uso del modulo (nonUso: /piattaforma).
//
//   GET    /piattaforma/libreria/modelli       settori della libreria, per l'attivazione (ADR087)
//   GET    /piattaforma/libreria               la libreria intera in sola lettura, con l'uso presso i tenant (fase 7)
//   GET    /piattaforma/tenant/:idTenant/dati  riepilogo — personale EDG con sistema.tenant (root e admin EDG)
//   DELETE /piattaforma/tenant/:idTenant/dati  elimina   — solo root; corpo { modo: 'tutto'|'dati', conferma: idTenant }
//   GET    /piattaforma/tenant/:idTenant/demo   demo: com'è stata creata, lavoro in corso, settori (ADR117 fase 4)
//   POST   /piattaforma/tenant/:idTenant/demo   crea o ricrea — solo root, tenant demo; { settore, conferma: idTenant }; 202
//   PATCH  /piattaforma/tenant/:idTenant/demo/email  riaccende le email per { ore } (0 = solo nell'app) — solo root
//   GET    /piattaforma/tenant/:idTenant/invii  email automatiche: sospese dal cliente o da EDG?
//   PATCH  /piattaforma/tenant/:idTenant/invii  { sospese } la parte di EDG — solo root (2026-12-10)
// La conferma ripete l'id del tenant: una chiamata sbagliata non cancella niente.
// Mai in accesso assistito, mai il tenant di sistema (servizio).
// La gestione dei tipi di fornitore (/piattaforma/fornitori/tipi, solo root)
// sta con il suo dominio, in fornitori/tipi.routes.ts.
// =============================================================================
import { Router, Request, Response, NextFunction } from 'express';
import Joi from 'joi';
import { contestoDi } from '../../core/contesto';
import { eRoot, soloRoot } from '../../core/middleware/permessi';
import { validateBody, validateParams } from '../../core/middleware/validate';
import { ValidationError } from '../../core/utils/errors';
import { forbidden, successResponse } from '../../core/utils/response';
import { PARAMETRI } from '../../core/parametri';
import { creaDemo, riaccendiEmail, statoDemo } from '../demo/demo.service';
import { corpoInvii } from '../invii/invii.routes';
import { cambiaInvii, leggiInvii } from '../invii/invii.service';
import { libreriaPerEdg, settoriDellaLibreria } from '../libreria/libreria.service';
import { eliminaDatiTenant, riepilogoDati } from './piattaforma.service';
import { MODI_ELIMINAZIONE, type ModoEliminazione } from './tabelle';

const paramTenant = Joi.object({ idTenant: Joi.number().integer().min(1).required() });
const corpoElimina = Joi.object({
  modo: Joi.string()
    .valid(...MODI_ELIMINAZIONE)
    .required()
    .label('Che cosa eliminare'),
  conferma: Joi.number().integer().required().label('La conferma'),
});
const corpoDemo = Joi.object({
  settore: Joi.string().max(32).required().label('Il settore'),
  conferma: Joi.number().integer().required().label('La conferma'),
});
const corpoEmail = Joi.object({
  ore: Joi.number().integer().min(0).max(PARAMETRI.demoEmailOreMassime).required().label('Le ore'),
});

/** Personale EDG che gestisce i tenant (root o 'sistema.tenant'), mai in assistenza */
function personaleEdgTenant(req: Request, res: Response, next: NextFunction): void {
  const u = req.user;
  const permessi = u?.permissions ?? [];
  const puo = eRoot(permessi) || permessi.includes('sistema.tenant') || permessi.includes('sistema.*');
  if (!u?.systemTenant || u.assistenza || !puo) {
    forbidden(res, 'Riservato al personale EDG che gestisce i tenant');
    return;
  }
  next();
}

export const piattaformaRoutes = Router();

piattaformaRoutes.get('/piattaforma/libreria/modelli', personaleEdgTenant, async (_req: Request, res: Response) => {
  successResponse(res, await settoriDellaLibreria());
});

piattaformaRoutes.get('/piattaforma/libreria', personaleEdgTenant, async (_req: Request, res: Response) => {
  successResponse(res, await libreriaPerEdg());
});

piattaformaRoutes.get('/piattaforma/tenant/:idTenant/dati', personaleEdgTenant, validateParams(paramTenant), async (req: Request, res: Response) => {
  successResponse(res, await riepilogoDati(Number(req.params.idTenant)));
});

piattaformaRoutes.delete(
  '/piattaforma/tenant/:idTenant/dati',
  personaleEdgTenant,
  soloRoot(),
  validateParams(paramTenant),
  validateBody(corpoElimina),
  async (req: Request, res: Response) => {
    const idTenant = Number(req.params.idTenant);
    if (Number(req.body.conferma) !== idTenant) throw new ValidationError('La conferma non corrisponde al tenant: niente è stato eliminato');
    const esito = await eliminaDatiTenant(contestoDi(req), idTenant, req.body.modo as ModoEliminazione);
    successResponse(res, esito, 'Dati eliminati');
  }
);

piattaformaRoutes.get('/piattaforma/tenant/:idTenant/demo', personaleEdgTenant, validateParams(paramTenant), async (req: Request, res: Response) => {
  successResponse(res, await statoDemo(Number(req.params.idTenant)));
});

piattaformaRoutes.post(
  '/piattaforma/tenant/:idTenant/demo',
  personaleEdgTenant,
  soloRoot(),
  validateParams(paramTenant),
  validateBody(corpoDemo),
  async (req: Request, res: Response) => {
    const idTenant = Number(req.params.idTenant);
    if (Number(req.body.conferma) !== idTenant) throw new ValidationError('La conferma non corrisponde al tenant: la demo non è partita');
    const lavoro = await creaDemo(contestoDi(req), idTenant, String(req.body.settore));
    res.status(202).json({ success: true, data: lavoro, message: `Demo ${lavoro.nome} in preparazione` });
  }
);

piattaformaRoutes.get('/piattaforma/tenant/:idTenant/invii', personaleEdgTenant, validateParams(paramTenant), async (req: Request, res: Response) => {
  successResponse(res, await leggiInvii(Number(req.params.idTenant)));
});

piattaformaRoutes.patch(
  '/piattaforma/tenant/:idTenant/invii',
  personaleEdgTenant,
  soloRoot(),
  validateParams(paramTenant),
  validateBody(corpoInvii),
  async (req: Request, res: Response) => {
    const sospese = req.body.sospese === true;
    const esito = await cambiaInvii(contestoDi(req), Number(req.params.idTenant), 'edg', sospese);
    successResponse(res, esito, sospese ? 'Email del cliente sospese' : 'Email del cliente riprese');
  }
);

piattaformaRoutes.patch(
  '/piattaforma/tenant/:idTenant/demo/email',
  personaleEdgTenant,
  soloRoot(),
  validateParams(paramTenant),
  validateBody(corpoEmail),
  async (req: Request, res: Response) => {
    const ore = Number(req.body.ore);
    const esito = await riaccendiEmail(contestoDi(req), Number(req.params.idTenant), ore);
    successResponse(res, esito, ore > 0 ? `Email riaccese per ${ore} ${ore === 1 ? 'ora' : 'ore'}` : 'Email di nuovo solo nell’app');
  }
);
