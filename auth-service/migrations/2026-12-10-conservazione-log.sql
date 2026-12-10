-- Migration: conservazione dei log del tenant (ADR137)
-- Date: 2026-12-10
-- Description: tenants.logGiorni = per quanti giorni log-service tiene nel
--              database gli eventi del tenant; oltre, una volta al mese, li
--              archivia su file e li toglie dal database. NULL = il predefinito
--              di log-service (LOG_CONSERVAZIONE_GIORNI, 512); limiti 256-2048.
--              Lo decide EDG da EDG Pro (modulo del tenant).
--
-- Esecuzione: una sola volta, sul database di auth-service (edg_auth).
-- Idempotente: la colonna si aggiunge solo se manca.

SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS
           WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tenants' AND COLUMN_NAME = 'logGiorni');
SET @s := IF(@c = 0,
  'ALTER TABLE `tenants` ADD COLUMN `logGiorni` INT UNSIGNED NULL DEFAULT NULL COMMENT ''Giorni di conservazione dei log nel database; NULL = predefinito di log-service (ADR137)'' AFTER `maxAccounts`',
  'SELECT 1');
PREPARE st FROM @s;
EXECUTE st;
DEALLOCATE PREPARE st;

-- VERIFICATION
-- SHOW COLUMNS FROM tenants LIKE 'logGiorni';
