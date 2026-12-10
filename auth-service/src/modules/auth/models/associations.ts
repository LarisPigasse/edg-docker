// src/modules/auth/models/associations.ts
export const setupAuthAssociations = (models: any[]) => {
  const Account = models.find(m => m.name === 'Account');
  const Session = models.find(m => m.name === 'Session');
  const ResetToken = models.find(m => m.name === 'ResetToken');
  const Role = models.find(m => m.name === 'Role');
  const RolePermission = models.find(m => m.name === 'RolePermission');
  const Tenant = models.find(m => m.name === 'Tenant');
  const TenantModule = models.find(m => m.name === 'TenantModule');
  const Module = models.find(m => m.name === 'Module');
  const AssistedSession = models.find(m => m.name === 'AssistedSession');
  const ModuleReminder = models.find(m => m.name === 'ModuleReminder');

  // ============================================================================
  // ASSOCIAZIONI BASE (Account - Session - ResetToken)
  // ============================================================================

  if (Account && Session) {
    Account.hasMany(Session, { foreignKey: 'accountId', as: 'sessions' });
    Session.belongsTo(Account, { foreignKey: 'accountId', as: 'account' });
  }

  if (Account && ResetToken) {
    Account.hasMany(ResetToken, { foreignKey: 'accountId', as: 'resetTokens' });
    ResetToken.belongsTo(Account, { foreignKey: 'accountId', as: 'account' });
  }

  // ============================================================================
  // ASSOCIAZIONI RBAC (Account - Role - RolePermission)
  // ============================================================================

  // Account belongsTo Role (ogni account ha UN ruolo)
  if (Account && Role) {
    Account.belongsTo(Role, { foreignKey: 'roleId', as: 'role' });
    Role.hasMany(Account, { foreignKey: 'roleId', as: 'accounts' });
  }

  // Role hasMany RolePermission (ogni ruolo ha MOLTI permessi)
  if (Role && RolePermission) {
    Role.hasMany(RolePermission, { foreignKey: 'roleId', as: 'permissions' });
    RolePermission.belongsTo(Role, { foreignKey: 'roleId', as: 'role' });
  }

  // ============================================================================
  // ASSOCIAZIONI MULTI-TENANT (Account - Tenant - TenantModule) - ADR009
  // ============================================================================

  // Account belongsTo Tenant (ogni account appartiene a UN tenant, mai a più di uno)
  if (Account && Tenant) {
    Account.belongsTo(Tenant, { foreignKey: 'tenantId', as: 'tenant' });
    Tenant.hasMany(Account, { foreignKey: 'tenantId', as: 'accounts' });
    // Chi ha creato l'account (EDG Pro o Persone e accessi): nessun vincolo nel
    // database, se il creatore viene eliminato resta l'id
    Account.belongsTo(Account, { foreignKey: 'createdByAccountId', as: 'creatoDa', constraints: false });
  }

  // Tenant hasMany TenantModule (ogni tenant ha MOLTI moduli attivi)
  if (Tenant && TenantModule) {
    Tenant.hasMany(TenantModule, { foreignKey: 'tenantId', as: 'modules' });
    TenantModule.belongsTo(Tenant, { foreignKey: 'tenantId', as: 'tenant' });
  }

  // ============================================================================
  // CATALOGO MODULI (Module - TenantModule) - ADR047
  // ============================================================================

  // Un'attivazione punta al catalogo tramite la chiave stabile (non l'id)
  if (Module && TenantModule) {
    Module.hasMany(TenantModule, { foreignKey: 'module', sourceKey: 'key', as: 'activations' });
    TenantModule.belongsTo(Module, { foreignKey: 'module', targetKey: 'key', as: 'catalog' });
  }

  // Chi ha concesso l'attivazione (NULL se l'account e' stato eliminato)
  // Promemoria delle scadenze (2026-12-10): niente vincoli nel database, solo la lettura insieme
  if (TenantModule && ModuleReminder) {
    TenantModule.hasMany(ModuleReminder, { foreignKey: 'tenantModuleId', as: 'promemoria', constraints: false });
    ModuleReminder.belongsTo(TenantModule, { foreignKey: 'tenantModuleId', as: 'attivazione', constraints: false });
  }

  if (Account && TenantModule) {
    TenantModule.belongsTo(Account, { foreignKey: 'grantedBy', as: 'grantor' });
  }

  // ============================================================================
  // ACCESSO ASSISTITO (AssistedSession - Account - Tenant) - ADR085
  // ============================================================================

  if (AssistedSession && Account) {
    AssistedSession.belongsTo(Account, { foreignKey: 'operatorAccountId', as: 'operatore' });
    // AA4: in Assistenza, l'utente di cui si vede la vista
    AssistedSession.belongsTo(Account, { foreignKey: 'perContoAccountId', as: 'perConto' });
  }

  if (AssistedSession && Tenant) {
    AssistedSession.belongsTo(Tenant, { foreignKey: 'tenantId', as: 'tenant' });
  }

  console.log('Associazioni Auth configurate:');
  console.log(' - Account → Session (hasMany)');
  console.log(' - Account → ResetToken (hasMany)');
  console.log(' - Account → Role (belongsTo)');
  console.log(' - Role → Account (hasMany)');
  console.log(' - Role → RolePermission (hasMany)');
  console.log(' - Account → Tenant (belongsTo)');
  console.log(' - Tenant → Account (hasMany)');
  console.log(' - Tenant → TenantModule (hasMany)');
  console.log(' - Module → TenantModule (hasMany, per chiave)');
  console.log(' - AssistedSession → Account, Tenant (belongsTo)');
};
