// src/modules/auth/routes/tenant.routes.ts
import { Router, Request, Response } from 'express';
import { authenticate } from '../middleware/authMiddleware';
import { requirePermission, requireRoot } from '../middleware/permissionMiddleware';
import { requireSystemTenant } from '../middleware/tenantMiddleware';
import { validateBody, validateParams, commonSchemas } from '../middleware/validate';
import { createCrudHandlers } from '../utils/crudFactory';
import { tenantSchemas } from '../schemas/tenantSchemas';
import { conflict, errorResponse, notFound, successResponse } from '../utils/response';
import { logger, snapshot } from '../../../services/logger';
import { requestActor } from '../../../services/requestActor';
import { LIMITI_ACCOUNT, accountPerCliente } from '../utils/persone';

/**
 * Router di gestione Tenant (menu "SISTEMA" su pro-frontend).
 *
 * ADR047: lettura, creazione, modifica e attiva/disattiva con il permesso
 * 'sistema.tenant' (admin e root); l'eliminazione resta solo a root.
 *
 * ADR117 fase 4: PATCH /:id/demo { isDemo } mette o toglie il segno "tenant
 * demo", solo root (sui tenant demo root ricrea i dati dei moduli). Mai sul
 * tenant di sistema; segnare richiede un tenant attivo. Creazione e modifica
 * non lo accettano (lo schema lo toglie).
 *
 * NOTA: il modello viene passato al factory, non importato — stesso pattern
 * di createAccountRouter. Vedi app.ts per l'uso.
 */
export const createTenantRouter = (Tenant: any): Router => {
  const router = Router();
  const h = createCrudHandlers({
    model: Tenant,
    resourceName: 'Tenant',
    searchFields: ['name', 'slug'],
    defaultOrder: [['name', 'ASC']],
    softDelete: true,
    protectField: 'isSystem',
    uniqueMessages: [
      { match: 'slug', message: 'Esiste già un tenant con questo slug' },
      { match: 'cliente', message: 'Questo cliente è già collegato a un altro tenant' },
    ],
  });

  const canManageTenants = requirePermission('sistema', 'tenant');

  // Solo personale EDG: i ruoli sono globali, un admin esiste anche nei tenant
  // dei clienti e non deve poter vedere o creare altri tenant (ADR047)
  router.use(authenticate, requireSystemTenant(Tenant));

  router.get('/', canManageTenants, h.list);
  // ADR136: il limite di account del cliente quando il tenant non ne ha uno suo, e i limiti invalicabili
  router.get('/limiti', canManageTenants, (_req: Request, res: Response) => {
    successResponse(res, { accountPerCliente: accountPerCliente(), minimo: LIMITI_ACCOUNT.minimo, massimo: LIMITI_ACCOUNT.massimo });
  });
  router.get('/:id', canManageTenants, validateParams(commonSchemas.intParam), h.getById);
  router.post('/', canManageTenants, validateBody(tenantSchemas.create), h.create);
  router.put(
    '/:id',
    canManageTenants,
    validateParams(commonSchemas.intParam),
    validateBody(tenantSchemas.update),
    h.update
  );
  router.patch('/:id/toggle', canManageTenants, validateParams(commonSchemas.intParam), h.toggleActive);
  router.delete('/:id', requireRoot(), validateParams(commonSchemas.intParam), h.remove);

  router.patch(
    '/:id/demo',
    requireRoot(),
    validateParams(commonSchemas.intParam),
    validateBody(tenantSchemas.demo),
    async (req: Request, res: Response): Promise<void> => {
      const id = req.params.id;
      const isDemo = req.body.isDemo === true;
      try {
        const tenant = await Tenant.findByPk(id);
        if (!tenant) {
          notFound(res, 'Tenant');
          return;
        }
        const rifiuto = isDemo && tenant.isSystem
          ? 'Il tenant di sistema non può essere un tenant demo'
          : isDemo && !tenant.isActive
            ? 'Il tenant è disattivato: riattivalo prima di segnarlo come demo'
            : null;
        if (rifiuto) {
          logger.auditFailure('tenant.demo', `Tenant #${id}: ${rifiuto}`, requestActor(req), { id }, 'DATA');
          conflict(res, rifiuto);
          return;
        }
        if (tenant.isDemo === isDemo) {
          successResponse(res, tenant, isDemo ? 'Il tenant è già demo' : 'Il tenant non è demo');
          return;
        }
        const precedente = snapshot(tenant);
        await tenant.update({ isDemo });
        const messaggio = `Tenant #${id} "${tenant.name}" ${isDemo ? 'segnato come demo' : 'non più demo'}`;
        const actor = requestActor(req);
        if (actor) logger.auditChange('tenant.demo', messaggio, actor, { precedente, nuovo: snapshot(tenant) }, { id }, 'DATA');
        successResponse(res, tenant, isDemo ? 'Tenant segnato come demo' : 'Segno demo tolto');
      } catch (err) {
        logger.error('tenant.demo', `Errore sul segno demo del tenant #${id}`, { id, error: String(err) }, 'DATA', requestActor(req));
        errorResponse(res, 500, 'Errore durante il cambio del segno demo');
      }
    }
  );

  return router;
};

export default createTenantRouter;
