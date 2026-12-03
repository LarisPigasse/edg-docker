-- Migration: attivita' del proprio spazio visibili all'amministratore del cliente (ADR133)
-- Date: 2026-12-03
-- Description: permesso 'account.attivita' al ruolo admin: l'amministratore
--              del cliente vede le modifiche ai dati, gli accessi dei suoi
--              utenti e gli ingressi dell'assistenza EDG nel suo tenant
--              (GET /api/log/attivita e pagina "Attivita'" di app-frontend).
--              Vale dal prossimo login o rinnovo del token.
--
-- Esecuzione: una sola volta, sul database di auth-service (edg_auth).
-- Idempotente: il permesso non si duplica.

INSERT INTO `role_permissions` (`roleId`, `permission`, `createdAt`)
SELECT r.`id`, 'account.attivita', NOW()
FROM `roles` r
WHERE r.`name` = 'admin'
  AND NOT EXISTS (
    SELECT 1 FROM `role_permissions` x WHERE x.`roleId` = r.`id` AND x.`permission` = 'account.attivita'
  );

-- VERIFICATION
-- SELECT r.name, rp.permission FROM role_permissions rp JOIN roles r ON r.id = rp.roleId WHERE rp.permission = 'account.attivita';
