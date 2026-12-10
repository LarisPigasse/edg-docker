-- Migration: promemoria delle scadenze dei moduli
-- Date: 2026-12-10
-- Description: una riga per ogni promemoria di un'attivazione (tenant_modules):
--              fine della prova o dell'abbonamento (alle soglie di giorni,
--              32/8/1), scadenza avvenuta e dati in eliminazione tra 8 giorni.
--              Mandati agli amministratori del cliente e all'operatore EDG che
--              lo segue. La chiave unica impedisce di mandare due volte lo
--              stesso promemoria per la stessa data; se la data di fine cambia,
--              le soglie ripartono. Li mostra EDG Pro (situazione del modulo).
--
-- Esecuzione: una sola volta, sul database di auth-service (edg_auth).
-- Idempotente: la tabella si crea solo se manca.

CREATE TABLE IF NOT EXISTS `module_reminders` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `tenantModuleId` INT NOT NULL COMMENT 'Attivazione (tenant_modules.id)',
  `tenantId` INT NOT NULL,
  `module` VARCHAR(32) NOT NULL,
  `evento` VARCHAR(16) NOT NULL COMMENT 'fine | scaduto | eliminazione',
  `soglia` SMALLINT NOT NULL COMMENT 'Giorni prima: 32, 8, 1 per la fine; 0 scaduto; 8 eliminazione',
  `statoAttivazione` VARCHAR(16) NOT NULL COMMENT 'prova | attivo | scaduto al momento dell invio',
  `riferimento` DATETIME NOT NULL COMMENT 'Data a cui si riferisce: fine del periodo o eliminazione dei dati',
  `destinatari` JSON NOT NULL COMMENT '[{ email, chi: cliente|edg, esito, errore }]',
  `esito` VARCHAR(16) NOT NULL COMMENT 'inviato | parziale | fallito | nessuno',
  `tentativi` SMALLINT NOT NULL DEFAULT 1,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_module_reminder` (`tenantModuleId`, `evento`, `soglia`, `riferimento`),
  KEY `idx_module_reminders_module` (`module`, `createdAt`),
  KEY `idx_module_reminders_tenant` (`tenantId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- VERIFICATION
-- SHOW CREATE TABLE module_reminders;
