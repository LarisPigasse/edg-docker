// Accessi assistiti: filtri dell'elenco per il personale EDG (tenant, operatore,
// periodo) e GET /auth/assistenza/filtri. Nel container auth-service, DOPO la
// ricostruzione di auth-service. Solo letture: confronta le risposte con il database.
const jwt = require('/app/node_modules/jsonwebtoken');
const mysql = require('/app/node_modules/mysql2/promise');
const E = process.env;
let ok = 0, ko = 0;
const v = (n, c, x) => { c ? ok++ : ko++; console.log(`${c ? 'OK ' : 'KO '} ${n}${!c && x !== undefined ? ' -> ' + JSON.stringify(x).slice(0, 300) : ''}`); };
const firma = extra => jwt.sign({ sessionId: `prova-filtri-${Date.now().toString(36)}`, ...extra }, E.JWT_SECRET, { expiresIn: '5m', issuer: 'edg-auth-service' });
const EDG = firma({ accountType: 'operatore', tenantId: 1, systemTenant: true, accountId: 1, email: 'prova.edg@example.com', roleId: 1, permissions: ['*'], modules: [] });
const CLIENTE = firma({ accountType: 'cliente', tenantId: 2, systemTenant: false, accountId: 9, email: 'prova.cliente@example.com', roleId: 2, permissions: ['account.assistenze'], modules: ['vigilo'] });
const GW = ['http://api-gateway-1:8080', 'http://api-gateway-2:8080'];
const leggi = async (p, token = EDG, gw = GW[0]) => {
  const r = await fetch(gw + p, { headers: { Authorization: `Bearer ${token}` } });
  return { s: r.status, j: await r.json().catch(() => null) };
};
const A = '/auth/assistenza';

(async () => {
  const db = await mysql.createConnection({ host: E.DB_HOST, port: Number(E.DB_PORT || 3306), user: E.DB_USER, password: E.DB_PASSWORD, database: E.DB_NAME });
  try {
    const [[tot]] = await db.query('SELECT COUNT(DISTINCT tenantId) t, COUNT(DISTINCT operatorAccountId) o FROM assisted_sessions');
    for (const gw of GW) {
      const f = await leggi(`${A}/filtri`, EDG, gw);
      v(`filtri su ${gw.slice(7, 20)}: tenant e operatori distinti`, f.s === 200 && f.j?.data?.tenant?.length === tot.t && f.j.data.operatori.length === tot.o, { s: f.s, data: f.j?.data, db: tot });
    }
    v('filtri per un cliente: 403', (await leggi(`${A}/filtri`, CLIENTE)).s === 403);
    const scelte = (await leggi(`${A}/filtri`)).j.data;
    const ordinati = a => a.every((x, i) => i === 0 || a[i - 1].nome.localeCompare(x.nome, 'it') <= 0);
    v('scelte in ordine di nome', ordinati(scelte.tenant) && ordinati(scelte.operatori));

    const t = scelte.tenant[0];
    if (t) {
      const r = await leggi(`${A}?tenantId=${t.id}&limit=256`);
      const [[n]] = await db.query('SELECT COUNT(*) n FROM assisted_sessions WHERE tenantId = ?', [t.id]);
      v(`per tenant (${t.nome}): solo quel tenant, quante il database`, r.s === 200 && r.j.data.every(x => x.tenant?.id === t.id) && r.j.data.length === Math.min(n.n, 256), { righe: r.j?.data?.length, db: n.n });
    }
    const o = scelte.operatori[0];
    if (o) {
      const r = await leggi(`${A}?operatoreId=${o.id}&limit=256`);
      const [[n]] = await db.query('SELECT COUNT(*) n FROM assisted_sessions WHERE operatorAccountId = ?', [o.id]);
      v(`per operatore (${o.nome}): solo lui, quante il database`, r.s === 200 && r.j.data.every(x => x.operatore?.id === o.id) && r.j.data.length === Math.min(n.n, 256), { righe: r.j?.data?.length, db: n.n });
    }
    for (const g of [8, 32, 256]) {
      const r = await leggi(`${A}?giorni=${g}&limit=256`);
      const [[n]] = await db.query('SELECT COUNT(*) n FROM assisted_sessions WHERE startedAt >= NOW() - INTERVAL ? DAY', [g]);
      const limite = Date.now() - g * 86_400_000 - 60_000;
      v(`ultimi ${g} giorni: ${n.n} come il database, tutte nel periodo`, r.s === 200 && r.j.data.length === Math.min(n.n, 256) && r.j.data.every(x => new Date(x.inizio).getTime() >= limite), { righe: r.j?.data?.length, db: n.n });
    }
    for (const [q, n] of [['giorni=0', 'periodo zero'], ['giorni=512', 'periodo oltre 256'], ['operatoreId=abc', 'operatore non numerico']]) {
      v(`${n}: 400`, (await leggi(`${A}?${q}`)).s === 400);
    }
    const tutto = await leggi(`${A}?tenantId=${t?.id ?? 2}&operatoreId=${o?.id ?? 1}&giorni=256&aperte=false`);
    v('filtri insieme: 200', tutto.s === 200, tutto);
  } catch (e) {
    ko++;
    console.log('ERRORE', e.message);
  } finally {
    await db.end();
    console.log(`\n${ok} OK, ${ko} KO`);
  }
})();
