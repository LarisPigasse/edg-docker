// Le persone del cliente (ADR136) fase 3: il limite di account si imposta da
// EDG Pro. Nel container auth-service, DOPO la ricostruzione di auth-service.
// Lavora sul Tenant Demo (tenant 2) come operatore EDG (tenant di sistema):
// cambia tenants.maxAccounts e alla fine lo rimette com'era.
const jwt = require('/app/node_modules/jsonwebtoken');
const mysql = require('/app/node_modules/mysql2/promise');
const E = process.env;
let ok = 0, ko = 0;
const v = (n, c, x) => { c ? ok++ : ko++; console.log(`${c ? 'OK ' : 'KO '} ${n}${!c && x !== undefined ? ' -> ' + JSON.stringify(x).slice(0, 300) : ''}`); };
const TENANT = 2;
const firma = extra => jwt.sign({ sessionId: `prova-136-3-${Date.now().toString(36)}`, ...extra }, E.JWT_SECRET, { expiresIn: '5m', issuer: 'edg-auth-service' });
const EDG = firma({ accountType: 'operatore', tenantId: 1, systemTenant: true, accountId: 1, email: 'prova.edg@example.com', roleId: 1, permissions: ['*'], modules: [] });
const CLIENTE = firma({ accountType: 'cliente', tenantId: TENANT, systemTenant: false, accountId: 9, email: 'prova.cliente@example.com', roleId: 2, permissions: ['vigilo.*', 'account.persone'], modules: ['vigilo'] });
const GW = ['http://api-gateway-1:8080', 'http://api-gateway-2:8080'];
const chiama = async (metodo, p, corpo, token = EDG, gw = GW[0]) => {
  const r = await fetch(gw + p, { method: metodo, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined });
  return { s: r.status, j: await r.json().catch(() => null) };
};
const T = `/auth/tenants/${TENANT}`;

(async () => {
  const db = await mysql.createConnection({ host: E.DB_HOST, port: Number(E.DB_PORT || 3306), user: E.DB_USER, password: E.DB_PASSWORD, database: E.DB_NAME });
  const leggiDb = async () => (await db.query('SELECT maxAccounts FROM tenants WHERE id = ?', [TENANT]))[0][0].maxAccounts;
  const maxPrima = await leggiDb();
  try {
    for (const gw of GW) {
      const r = await chiama('GET', '/auth/tenants/limiti', null, EDG, gw);
      v(`limiti su ${gw.slice(7, 20)}: predefinito, minimo, massimo`, r.s === 200 && r.j?.data?.accountPerCliente >= 1 && r.j.data.minimo === 1 && r.j.data.massimo === 1024, r);
    }
    v('limiti per un cliente: 403', (await chiama('GET', '/auth/tenants/limiti', null, CLIENTE)).s === 403);
    const pred = (await chiama('GET', '/auth/tenants/limiti')).j.data.accountPerCliente;

    const m = await chiama('PUT', T, { maxAccounts: 8 });
    v('PUT maxAccounts 8: 200', m.s === 200, m);
    v('nel database: 8', (await leggiDb()) === 8);
    const g = await chiama('GET', T);
    v('GET del tenant: maxAccounts 8', g.j?.data?.maxAccounts === 8, g.j?.data);
    const el = await chiama('GET', '/auth/persone', null, CLIENTE);
    v('Persone e accessi del cliente: limite 8', el.j?.data?.limite === 8, el.j?.data && { limite: el.j.data.limite });
    for (const [x, n] of [[0, 'zero'], [2048, 'oltre il massimo'], [1.5, 'non intero'], ['tanti', 'testo']]) {
      v(`PUT maxAccounts ${n}: 400`, (await chiama('PUT', T, { maxAccounts: x })).s === 400);
    }
    v('dopo i rifiuti resta 8', (await leggiDb()) === 8);

    const n = await chiama('PUT', T, { maxAccounts: null });
    v('PUT maxAccounts null: 200', n.s === 200, n);
    v('nel database: null', (await leggiDb()) === null);
    const el2 = await chiama('GET', '/auth/persone', null, CLIENTE);
    v(`Persone e accessi: torna il predefinito (${pred})`, el2.j?.data?.limite === pred, el2.j?.data && { limite: el2.j.data.limite });
    const nome = await chiama('PUT', T, { name: g.j.data.name });
    v('PUT senza maxAccounts non lo tocca', nome.s === 200 && (await leggiDb()) === null, nome);
  } catch (e) {
    ko++;
    console.log('ERRORE', e.message);
  } finally {
    await db.query('UPDATE tenants SET maxAccounts = ? WHERE id = ?', [maxPrima, TENANT]);
    v('maxAccounts rimesso com\'era', (await leggiDb()) === maxPrima);
    await db.end();
    console.log(`\n${ok} OK, ${ko} KO`);
  }
})();
