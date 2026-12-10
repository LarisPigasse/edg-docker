// src/modules/auth/models/ModuleReminder.ts
// =============================================================================
// Promemoria delle scadenze dei moduli (2026-12-10)
// =============================================================================
// Una riga per promemoria di un'attivazione: fine della prova o
// dell'abbonamento (soglie 32/8/1 giorni), scadenza avvenuta, dati in
// eliminazione. Chiave unica (attivazione, evento, soglia, riferimento): mai
// due volte lo stesso; se EDG sposta la fine, il riferimento cambia e le
// soglie ripartono. Tabella creata da migrations/2026-12-10-promemoria-moduli.sql.
import { DataTypes, Sequelize } from 'sequelize';

export const createModuleReminderModel = (sequelize: Sequelize) =>
  sequelize.define(
    'ModuleReminder',
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      tenantModuleId: { type: DataTypes.INTEGER, allowNull: false },
      tenantId: { type: DataTypes.INTEGER, allowNull: false },
      module: { type: DataTypes.STRING(32), allowNull: false },
      evento: { type: DataTypes.STRING(16), allowNull: false, comment: 'fine | scaduto | eliminazione' },
      soglia: { type: DataTypes.SMALLINT, allowNull: false },
      statoAttivazione: { type: DataTypes.STRING(16), allowNull: false },
      riferimento: { type: DataTypes.DATE, allowNull: false },
      destinatari: { type: DataTypes.JSON, allowNull: false },
      esito: { type: DataTypes.STRING(16), allowNull: false, comment: 'inviato | parziale | fallito | nessuno' },
      tentativi: { type: DataTypes.SMALLINT, allowNull: false, defaultValue: 1 },
    },
    {
      tableName: 'module_reminders',
      timestamps: true,
      indexes: [
        { unique: true, fields: ['tenantModuleId', 'evento', 'soglia', 'riferimento'], name: 'unique_module_reminder' },
        { fields: ['module', 'createdAt'], name: 'idx_module_reminders_module' },
        { fields: ['tenantId'], name: 'idx_module_reminders_tenant' },
      ],
    }
  );
