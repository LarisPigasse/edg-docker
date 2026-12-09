// src/modules/auth/routes/persone.routes.ts
// =============================================================================
// Le persone del cliente (ADR136) - montate su /auth/persone
// =============================================================================
//   GET    /                         elenco, account attivi e limite
//   GET    /ruoli                    ruoli assegnabili (admin, operatore, guest, addetto)
//   POST   /                         nuovo account { nome, cognome, email, ruolo, password }
//   PUT    /:uuid                    { nome?, cognome?, email?, ruolo? } (mai il proprio ruolo)
//   POST   /:uuid/password           { password }: nuova password, sessioni chiuse
//   PATCH  /:uuid/attivo             { attivo }: disattiva o riattiva (entro il limite)
//   POST   /:uuid/sessioni/chiudi    esce da tutti i dispositivi
//   DELETE /:uuid                    solo un account mai usato
// Tutte: account di un tenant cliente con 'account.persone' (l'amministratore
// del cliente); il tenant viene sempre dal token.
// =============================================================================
import { Router } from 'express';
import { PersoneController } from '../controllers/PersoneController';
import { authenticate } from '../middleware/authMiddleware';
import { requirePermission } from '../middleware/permissionMiddleware';
import { requireClientTenant } from '../middleware/tenantMiddleware';
import { validateBody, validateParams } from '../middleware/validate';
import { personeSchemas } from '../schemas/personeSchemas';

export const createPersoneRouter = (Account: any, Role: any, Session: any, Tenant: any): Router => {
  const router = Router();
  const c = new PersoneController(Account, Role, Session, Tenant);
  const uuid = validateParams(personeSchemas.uuid);

  router.use(authenticate, requirePermission('account', 'persone'), requireClientTenant(Tenant));

  router.get('/', c.elenco);
  router.get('/ruoli', c.ruoli);
  router.post('/', validateBody(personeSchemas.crea), c.crea);
  router.put('/:uuid', uuid, validateBody(personeSchemas.modifica), c.modifica);
  router.post('/:uuid/password', uuid, validateBody(personeSchemas.password), c.password);
  router.patch('/:uuid/attivo', uuid, validateBody(personeSchemas.attivo), c.attivo);
  router.post('/:uuid/sessioni/chiudi', uuid, c.chiudiSessioni);
  router.delete('/:uuid', uuid, c.elimina);

  return router;
};
