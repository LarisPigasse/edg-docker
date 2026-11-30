-- Migration: Tenant demo (fase 4 della gestione della piattaforma, ADR117)
-- Date: 2026-11-26
-- Description: segno 'isDemo' sul tenant. Solo root lo mette o lo toglie
--              (PATCH /auth/tenants/:id/demo); sui tenant demo root potra'
--              ricreare i dati dei moduli per un settore (demo a comando).
--              Il tenant di sistema non e' mai demo.
--
-- Esecuzione: una sola volta, sul database di auth-service (edg_auth).
-- Idempotente: la colonna e l'indice si aggiungono solo se mancano.

SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS
           WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tenants' AND COLUMN_NAME = 'isDemo');
SET @s := IF(@c = 0,
  'ALTER TABLE `tenants` ADD COLUMN `isDemo` TINYINT(1) NOT NULL DEFAULT 0 COMMENT ''Tenant demo: root puo ricrearne i dati dei moduli (ADR117 fase 4)'' AFTER `isSystem`',
  'SELECT ''isDemo gia presente''');
PREPARE q FROM @s; EXECUTE q; DEALLOCATE PREPARE q;

SET @i := (SELECT COUNT(*) FROM information_schema.STATISTICS
           WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tenants' AND INDEX_NAME = 'idx_tenant_is_demo');
SET @s := IF(@i = 0,
  'CREATE INDEX `idx_tenant_is_demo` ON `tenants` (`isDemo`)',
  'SELECT ''idx_tenant_is_demo gia presente''');
PREPARE q FROM @s; EXECUTE q; DEALLOCATE PREPARE q;

-- VERIFICATION
-- SELECT id, name, isSystem, isDemo FROM tenants;
