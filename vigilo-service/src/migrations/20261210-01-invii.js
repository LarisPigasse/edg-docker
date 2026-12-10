'use strict';

/**
 * Migration: email del tenant sospese (2026-12-10)
 *
 * impostazioni.invii   chi ha sospeso le email automatiche di Vigilo nel
 *                      tenant: { cliente, edg }, ciascuno { il, da, email }
 *                      o null. Basta una sospensione per fermarle; quella di
 *                      EDG la toglie solo EDG (root). null = mai sospese.
 */

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`ALTER TABLE impostazioni ADD COLUMN IF NOT EXISTS invii JSONB NULL;`);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`ALTER TABLE impostazioni DROP COLUMN IF EXISTS invii;`);
  },
};
