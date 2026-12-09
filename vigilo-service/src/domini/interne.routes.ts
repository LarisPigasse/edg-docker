// =============================================================================
// Rotte interne di Vigilo, per gli altri servizi (ADR136) - montate su /internal
// =============================================================================
// Fuori da /api/vigilo: il gateway non le inoltra mai. Vogliono il segreto dei
// servizi (lo stesso delle rotte interne di auth-service, ADR058).
//
//   DELETE /internal/account/:idAccount?tenant=  un account sta per essere
//          eliminato (auth-service): la persona collegata resta senza account.
//          { scollegate }
// =============================================================================
import { Router, Request, Response, NextFunction } from 'express';
import Joi from 'joi';
import { requireGatewaySecret } from '../core/middleware/auth';
import { scollegaAccountEliminato } from './soggetti/account.service';

export const interneRoutes = Router();

interneRoutes.use(requireGatewaySecret);

const schema = Joi.object({ idAccount: Joi.number().integer().positive().required(), tenant: Joi.number().integer().positive().required() });

interneRoutes.delete('/account/:idAccount', async (req: Request, res: Response, next: NextFunction) => {
  const { error, value } = schema.validate({ idAccount: req.params.idAccount, tenant: req.query.tenant }, { convert: true });
  if (error) {
    res.status(400).json({ success: false, error: 'Parametri non validi' });
    return;
  }
  try {
    res.json({ success: true, data: { scollegate: await scollegaAccountEliminato(value.tenant, value.idAccount) } });
  } catch (err) {
    next(err);
  }
});
