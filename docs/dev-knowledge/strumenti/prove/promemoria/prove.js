// Situazione dei moduli e promemoria delle scadenze (2026-12-10). Nel container
// auth-service, DOPO la migrazione 2026-12-10-promemoria-moduli.sql e la
// ricostruzione di auth-service ed email-service.
// Crea il tenant finto "Prova promemoria" (attivo, non demo, senza cliente) con
// un admin prova.promemoria@example.com e Vigilo in prova; fa girare il servizio
// dei promemoria in date diverse (adesso simulato) e controlla che cosa parte.
// Alla fine elimina tutto ciò che ha creato. L'email va a un indirizzo
// @example.com: se l'SMTP non la accetta l'esito è "fallito" (si riprova).
const { Sequelize } = require('/app/node_modules/sequelize');
const jwt = require('/app/node_modules/jsonwebtoken');
const M = require('/app/dist/modules/auth/models');
const { setupAuthAssociations } = require('/app/dist/modules/auth/models/associations');
const { ModuleReminderService } = require('/app/dist/modules/auth/services/ModuleReminderService');
const E = process.env;
let ok = 0, ko = 0;
const v = (n, c, x) => { c ? ok++ : ko++; console.log(`${c ? 'OK ' : 'KO '} ${n}${!c && x !== undefined ? ' -> ' + JSON.stringify(x).slice(0, 400) : ''}`); };
const G = 86_400_000;
const EMAIL = 'prova.promemoria@example.com';

(async () => {
  const sq = new Sequelize(E.DB_NAME, E.DB_USER, E.DB_PASSWORD, { host: E.DB_HOST, port: Number(E.DB_PORT || 3306), dialect: 'mysql', logging: false });
  const creatori = [M.createRoleModel, M.createRolePermissionModel, M.createTenantModel, M.createModuleModel, M.createTenantModuleModel, M.createAccountModel, M.createSessionModel, M.createResetTokenModel, M.createAssistedSessionModel, M.createModuleReminderModel];
  const modelli = creatori.map(c => c(sq));
  setupAuthAssociations(modelli);
  const [Role, , Tenant, Module, TenantModule, Account, , , , ModuleReminder] = modelli;
  const servizio = new ModuleReminderService(TenantModule, Tenant, Module, Account, Role, ModuleReminder);
  const adesso = new Date();
  let tenant, account, att;
  try {
    const admin = await Role.findOne({ where: { name: 'admin' } });
    tenant = await Tenant.create({ name: 'Prova promemoria', slug: `prova-promemoria-${Date.now().toString(36)}`, isActive: true, isSystem: false, isDemo: false, defaultLocale: 'it' });
    account = await Account.create({ email: EMAIL, firstName: 'Prova', lastName: 'Promemoria', password: 'x'.repeat(60), roleId: admin.id, tenantId: tenant.id, accountType: 'cliente', isActive: true, isVerified: true });
    const fine = new Date(adesso.getTime() + 5 * G);
    att = await TenantModule.create({ tenantId: tenant.id, module: 'vigilo', status: 'prova', startsAt: new Date(adesso.getTime() - 24 * G), endsAt: fine });
    const miei = () => ModuleReminder.findAll({ where: { tenantModuleId: att.id }, order: [['id', 'ASC']] });

    await servizio.esegui(adesso);
    let r = await miei();
    v('prova che finisce tra 5 giorni: un solo promemoria, soglia 8 (non anche 32)', r.length === 1 && r[0].evento === 'fine' && r[0].soglia === 8, r.map(x => [x.evento, x.soglia]));
    const d = typeof r[0]?.destinatari === 'string' ? JSON.parse(r[0].destinatari) : r[0]?.destinatari;
    v('destinatario: l’admin del tenant (nessun operatore: nessun cliente collegato)', d?.length === 1 && d[0].email === EMAIL && d[0].chi === 'cliente', d);
    console.log(`   esito dell'invio: ${r[0]?.esito}${d?.[0]?.errore ? ` (${d[0].errore})` : ''}`);

    await servizio.esegui(new Date(adesso.getTime() + 3600_000));
    r = await miei();
    v('stesso giorno di nuovo: niente di nuovo (o un nuovo tentativo se era fallito)', r.length === 1 && (r[0].esito !== 'fallito' || r[0].tentativi === 2), r.map(x => [x.esito, x.tentativi]));

    await servizio.esegui(new Date(adesso.getTime() + 4 * G + 3600_000));
    r = await miei();
    v('a un giorno dalla fine: parte la soglia 1', r.length === 2 && r[1].soglia === 1, r.map(x => [x.evento, x.soglia]));

    await att.update({ endsAt: new Date(fine.getTime() + 30 * G) });
    await servizio.esegui(adesso);
    r = await miei();
    v('EDG sposta la fine di 30 giorni (35 rimasti): ripartono le soglie, ora nessuna (32 non ancora)', r.length === 2, r.map(x => [x.evento, x.soglia]));
    await servizio.esegui(new Date(adesso.getTime() + 4 * G));
    r = await miei();
    v('a 31 giorni dalla nuova fine: soglia 32 per la nuova data', r.length === 3 && r[2].soglia === 32 && new Date(r[2].riferimento).getTime() !== new Date(r[0].riferimento).getTime(), r.map(x => [x.evento, x.soglia]));

    const scaduto = new Date(adesso.getTime() - 2 * G);
    await att.update({ status: 'scaduto', endsAt: scaduto, expiredAt: scaduto });
    await servizio.esegui(adesso);
    r = await miei();
    v('scaduto da 2 giorni: promemoria "scaduto"', r.length === 4 && r[3].evento === 'scaduto' && r[3].soglia === 0, r.map(x => [x.evento, x.soglia]));
    await servizio.esegui(new Date(adesso.getTime() + 30 * G));
    r = await miei();
    v('a metà dei 64 giorni: niente', r.length === 4);
    await servizio.esegui(new Date(scaduto.getTime() + 60 * G));
    r = await miei();
    v('a 4 giorni dall’eliminazione dei dati: promemoria "eliminazione"', r.length === 5 && r[4].evento === 'eliminazione', r.map(x => [x.evento, x.soglia]));

    await tenant.update({ isDemo: true });
    await att.update({ status: 'prova', endsAt: new Date(adesso.getTime() + 2 * G), expiredAt: null });
    await servizio.esegui(adesso);
    v('tenant demo: niente promemoria', (await miei()).length === 5);
    await tenant.update({ isDemo: false });

    // la situazione vista da EDG Pro
    const [[root]] = await sq.query("SELECT a.id, a.email, a.roleId FROM accounts a JOIN roles r ON r.id = a.roleId JOIN tenants t ON t.id = a.tenantId WHERE r.name = 'root' AND t.isSystem = 1 AND a.isActive = 1 ORDER BY a.id LIMIT 1");
    const T = jwt.sign({ sessionId: 'prova-promemoria', accountType: 'operatore', modules: [], tenantId: 1, systemTenant: true, accountId: root.id, email: root.email, roleId: root.roleId, permissions: ['*'] }, E.JWT_SECRET, { expiresIn: '5m', issuer: 'edg-auth-service' });
    const s = await fetch('http://api-gateway-1:8080/auth/modules/vigilo/attivazioni', { headers: { Authorization: `Bearer ${T}` } });
    const j = await s.json();
    const mia = j.data?.righe?.find(x => x.tenant.id === tenant.id);
    v('situazione di Vigilo: 200, il tenant di prova con tipo, giorni e 5 promemoria', s.status === 200 && mia?.tipo === 'prova' && mia.giorniRimasti === 2 && mia.promemoria.length === 5, mia && { tipo: mia.tipo, giorni: mia.giorniRimasti, promemoria: mia.promemoria.length });
    const C = jwt.sign({ sessionId: 'prova-promemoria-c', accountType: 'cliente', modules: ['vigilo'], tenantId: 2, systemTenant: false, accountId: 9, email: 'prova.cliente@example.com', roleId: 2, permissions: ['vigilo.*'] }, E.JWT_SECRET, { expiresIn: '5m', issuer: 'edg-auth-service' });
    v('situazione per un cliente: 403', (await fetch('http://api-gateway-1:8080/auth/modules/vigilo/attivazioni', { headers: { Authorization: `Bearer ${C}` } })).status === 403);
    const n = await fetch('http://api-gateway-1:8080/auth/modules/nessuno/attivazioni', { headers: { Authorization: `Bearer ${T}` } });
    v('modulo che non esiste: 404', n.status === 404);
  } catch (e) {
    ko++;
    console.log('ERRORE', e.message);
  } finally {
    if (att) await ModuleReminder.destroy({ where: { tenantModuleId: att.id } });
    if (att) await att.destroy();
    if (account) await account.destroy();
    if (tenant) await tenant.destroy();
    v('tenant, account, attivazione e promemoria di prova eliminati', true);
    await sq.close();
    console.log(`\n${ok} OK, ${ko} KO`);
  }
})();
