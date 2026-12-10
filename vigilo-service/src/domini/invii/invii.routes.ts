// =============================================================================
// Email del tenant sospese: le rotte del cliente
// =============================================================================
//   GET    /impostazioni/invii   lo stato (qualunque permesso Vigilo)
//   PATCH  /impostazioni/invii   { sospese } la parte del cliente (vigilo.config)
// La parte di EDG si cambia da EDG Pro: /piattaforma/tenant/:idTenant/invii.
// =============================================================================
import { Router, Request, Response } from 'express';
import Joi from 'joi';
import { contestoDi } from '../../core/contesto';
import { CAPACITA, richiedi } from '../../core/middleware/permessi';
import { validateBody } from '../../core/middleware/validate';
import { successResponse } from '../../core/utils/response';
import { cambiaInvii, leggiInvii } from './invii.service';

export const inviiRoutes = Router();

export const corpoInvii = Joi.object({ sospese: Joi.boolean().required().label('Sospese') });

inviiRoutes.get('/impostazioni/invii', richiedi(...CAPACITA), async (req: Request, res: Response) => {
  successResponse(res, await leggiInvii(contestoDi(req).idTenant));
});

inviiRoutes.patch('/impostazioni/invii', richiedi('config'), validateBody(corpoInvii), async (req: Request, res: Response) => {
  const ctx = contestoDi(req);
  const sospese = req.body.sospese === true;
  successResponse(res, await cambiaInvii(ctx, ctx.idTenant, 'cliente', sospese), sospese ? 'Email sospese' : 'Email riprese');
});
