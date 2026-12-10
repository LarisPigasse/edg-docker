// Chi ha creato l'account (colonna "Creato da" di EDG Pro). Nel container
// auth-service, DOPO la migrazione 2026-12-09-account-creato-da.sql e la
// ricostruzione di auth-service. Crea due account di prova @example.com nel
// Tenant Demo (uno da EDG Pro, uno da Persone e accessi) e li elimina alla fine.
const jwt = require('/app/node_modules/jsonwebtoken');
const mysql = require('/app/node_modules/mysql2/promise');
const E = process.env;
let ok = 0, ko = 0;
const v = (n, c, x) => { c ? ok++ : ko++; console.log(`${c ? 'OK ' : 'KO '} ${n}${!c && x !== undefined ? ' -> ' + JSON.stringify(x).slice(0, 300) : ''}`); };
const TENANT = 2, ADMIN_CLIENTE = 9;
const firma = extra => jwt.sign({ sessionId: `prova-creato-${Date.now().toString(36)}`, ...extra }, E.JWT_SECRET, { expiresIn: '5m', issuer: 'edg-auth-service' });
const GW = 'http://api-gateway-1:8080';
const chiama = async (metodo, p, corpo, token) => {
  const r = await fetch(GW + p, { method: metodo, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined });
  return { s: r.status, j: await r.json().catch(() => null) };
};
const PW = 'Prova-Creato-Da-1!';
const EMAIL_EDG = 'prova.creato.edg@example.com', EMAIL_CLI = 'prova.creato.cliente@example.com';

(async () => {
  const db = await mysql.createConnection({ host: E.DB_HOST, port: Number(E.DB_PORT || 3306), user: E.DB_USER, password: E.DB_PASSWORD, database: E.DB_NAME });
  const pulisci = () => db.query('DELETE FROM accounts WHERE email IN (?, ?)', [EMAIL_EDG, EMAIL_CLI]);
  try {
    await pulisci();
    // un vero account EDG del tenant di sistema, così "creatoDa" lo ritrova
    const [[edg]] = await db.query("SELECT a.id, a.email, a.roleId FROM accounts a JOIN tenants t ON t.id = a.tenantId WHERE t.isSystem = 1 AND a.isActive = 1 ORDER BY a.id LIMIT 1");
    const EDG = firma({ accountType: 'operatore', tenantId: 1, systemTenant: true, accountId: edg.id, email: 'prova.edg@example.com', roleId: edg.roleId, permissions: ['*'], modules: [] });
    const CLIENTE = firma({ accountType: 'cliente', tenantId: TENANT, systemTenant: false, accountId: ADMIN_CLIENTE, email: 'prova.cliente@example.com', roleId: 2, permissions: ['account.persone'], modules: ['vigilo'] });
    const [[guest]] = await db.query("SELECT id FROM roles WHERE name = 'guest'");

    // il limite del cliente non deve impedire la prova: lo si alza e poi si rimette
    const [[t]] = await db.query('SELECT maxAccounts FROM tenants WHERE id = ?', [TENANT]);
    await db.query('UPDATE tenants SET maxAccounts = 64 WHERE id = ?', [TENANT]);
    try {
      const a = await chiama('POST', '/auth/accounts', { email: EMAIL_EDG, firstName: 'Prova', lastName: 'Da EDG', password: PW, roleId: guest.id, tenantId: TENANT, accountType: 'cliente' }, EDG);
      v('creato da EDG Pro: 201', a.s === 201, a);
      v('risposta: creatoDa è l\'account EDG, del tenant di sistema', a.j?.data?.creatoDa?.id === edg.id && a.j.data.creatoDa.tenant?.isSystem === true, a.j?.data?.creatoDa);
      const b = await chiama('POST', '/auth/persone', { nome: 'Prova', cognome: 'Dal cliente', email: EMAIL_CLI, ruolo: guest.id, password: PW }, CLIENTE);
      v('creato da Persone e accessi: 201', b.s === 201, b);
    } finally {
      await db.query('UPDATE tenants SET maxAccounts = ? WHERE id = ?', [t.maxAccounts, TENANT]);
    }

    const [righe] = await db.query('SELECT email, createdByAccountId FROM accounts WHERE email IN (?, ?)', [EMAIL_EDG, EMAIL_CLI]);
    const per = Object.fromEntries(righe.map(r => [r.email, r.createdByAccountId]));
    v('database: createdByAccountId dell\'account EDG', per[EMAIL_EDG] === edg.id, per);
    v('database: createdByAccountId dell\'admin del cliente', per[EMAIL_CLI] === ADMIN_CLIENTE, per);

    const el = await chiama('GET', `/auth/accounts?search=prova.creato&active=all&limit=16`, null, EDG);
    const trova = e => (el.j?.data ?? []).find(x => x.email === e);
    v('elenco: 200 con i due account', el.s === 200 && trova(EMAIL_EDG) && trova(EMAIL_CLI), el.j?.data?.map(x => x.email));
    v('elenco: quello del cliente creato da Demo Admin, non di sistema', trova(EMAIL_CLI)?.creatoDa?.id === ADMIN_CLIENTE && trova(EMAIL_CLI).creatoDa.tenant?.isSystem === false, trova(EMAIL_CLI)?.creatoDa);
    v('elenco: niente password del creatore', trova(EMAIL_CLI) && !('password' in (trova(EMAIL_CLI).creatoDa ?? {})));
    const tutti = await chiama('GET', '/auth/accounts?active=all&limit=100', null, EDG);
    v('elenco completo: 200, i vecchi account con createdByAccountId null', tutti.s === 200 && tutti.j.data.some(x => x.createdByAccountId == null && x.creatoDa == null), tutti.s);
    const id = trova(EMAIL_EDG)?.id;
    const uno = await chiama('GET', `/auth/accounts/${id}`, null, EDG);
    v('dettaglio: creatoDa presente', uno.s === 200 && uno.j?.data?.creatoDa?.id === edg.id, uno.j?.data?.creatoDa);
  } catch (e) {
    ko++;
    console.log('ERRORE', e.message);
  } finally {
    await pulisci();
    const [[r]] = await db.query('SELECT COUNT(*) n FROM accounts WHERE email IN (?, ?)', [EMAIL_EDG, EMAIL_CLI]);
    v('account di prova eliminati', r.n === 0);
    await db.end();
    console.log(`\n${ok} OK, ${ko} KO`);
  }
})();
