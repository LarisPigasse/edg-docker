'use strict';

/**
 * Migration: la demo del tenant (2026-11-26, ADR117 fase 4)
 *
 * impostazioni.demo   la demo creata in un tenant demo: settore, quando, con
 *                     quali conteggi, e fino a quando le email degli avvisi
 *                     sono riaccese a mano (emailFino); null = nessuna demo
 *                     creata qui. Sui tenant demo le email restano nell'app.
 */

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`ALTER TABLE impostazioni ADD COLUMN IF NOT EXISTS demo JSONB NULL;`);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`ALTER TABLE impostazioni DROP COLUMN IF EXISTS demo;`);
  },
};
