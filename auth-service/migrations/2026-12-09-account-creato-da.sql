-- Migration: chi ha creato l'account
-- Date: 2026-12-09
-- Description: accounts.createdByAccountId = l'account che ha creato questo
--              account: un operatore EDG (EDG Pro) o l'amministratore del
--              cliente (Persone e accessi, ADR136). EDG Pro lo mostra nella
--              colonna "Creato da" dell'elenco degli account. NULL per gli
--              account esistenti e per quelli del seed. Nessuna chiave esterna:
--              se il creatore viene eliminato resta l'id e si legge "account eliminato".
--
-- Esecuzione: una sola volta, sul database di auth-service (edg_auth).
-- Idempotente: colonna e indice si aggiungono solo se mancano.

SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS
           WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'accounts' AND COLUMN_NAME = 'createdByAccountId');
SET @s := IF(@c = 0,
  'ALTER TABLE `accounts` ADD COLUMN `createdByAccountId` INT NULL DEFAULT NULL COMMENT ''Account che ha creato questo account (NULL = sconosciuto: seed o prima del 2026-12-09)'' AFTER `blockReason`, ADD INDEX `idx_created_by` (`createdByAccountId`)',
  'SELECT 1');
PREPARE st FROM @s;
EXECUTE st;
DEALLOCATE PREPARE st;

-- VERIFICATION
-- SHOW COLUMNS FROM accounts LIKE 'createdByAccountId';
-- SHOW INDEX FROM accounts WHERE Key_name = 'idx_created_by';
