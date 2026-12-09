-- Migration: le persone del cliente (gestione degli account in EDG App)
-- Date: 2026-12-07
-- Description: l'amministratore del cliente crea e gestisce gli account del
--              suo tenant (pagina "Persone e accessi" di app-frontend):
--              1. tenants.maxAccounts: quanti account attivi puo' avere il
--                 tenant; NULL = il predefinito del servizio
--                 (ACCOUNT_PER_CLIENTE, 4). Lo decide EDG da EDG Pro e vale
--                 solo per il cliente: gli admin EDG non hanno limite.
--              2. permesso 'account.persone' al ruolo admin. Vale dal
--                 prossimo login o rinnovo del token.
--
-- Esecuzione: una sola volta, sul database di auth-service (edg_auth).
-- Idempotente: la colonna si aggiunge solo se manca, il permesso non si duplica.

SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS
           WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tenants' AND COLUMN_NAME = 'maxAccounts');
SET @s := IF(@c = 0,
  'ALTER TABLE `tenants` ADD COLUMN `maxAccounts` INT UNSIGNED NULL DEFAULT NULL COMMENT ''Account attivi massimi del cliente; NULL = predefinito (ACCOUNT_PER_CLIENTE)'' AFTER `isDemo`',
  'SELECT 1');
PREPARE st FROM @s;
EXECUTE st;
DEALLOCATE PREPARE st;

INSERT INTO `role_permissions` (`roleId`, `permission`, `createdAt`)
SELECT r.`id`, 'account.persone', NOW()
FROM `roles` r
WHERE r.`name` = 'admin'
  AND NOT EXISTS (
    SELECT 1 FROM `role_permissions` x WHERE x.`roleId` = r.`id` AND x.`permission` = 'account.persone'
  );

-- VERIFICATION
-- SHOW COLUMNS FROM tenants LIKE 'maxAccounts';
-- SELECT r.name, rp.permission FROM role_permissions rp JOIN roles r ON r.id = rp.roleId WHERE rp.permission = 'account.persone';
