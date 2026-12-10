// Archivio dei log (ADR137). Nel container auth-service, DOPO prepara.js (log-service).
// Root: anteprima, "Archivia ora", elenco, scarico (righe contate), eliminazione;
// permessi per admin EDG e cliente. Alla fine rilanciare prepara.js con PULISCI=1.
const jwt = require('/app/node_modules/jsonwebtoken');
const mysql = require('/app/node_modules/mysql2/promise');
const zlib = require('zlib');
const E = process.env;
let ok = 0, ko = 0;
const v = (n, c, x) => { c ? ok++ : ko++; console.log(`${c ? 'OK ' : 'KO '} ${n}${!c && x !== undefined ? ' -> ' + JSON.stringify(x).slice(0, 300) : ''}`); };
const T = 2147483001;
const firma = extra => jwt.sign({ sessionId: `prova-archivio-${Date.now().toString(36)}`, modules: [], ...extra }, E.JWT_SECRET, { expiresIn: '5m', issuer: 'edg-auth-service' });
const GW = ['http://api-gateway-1:8080', 'http://api-gateway-2:8080'];
const chiama = async (metodo, p, token, gw = GW[0]) => {
  const r = await fetch(gw + p, { method: metodo, headers: { Authorization: `Bearer ${token}` } });
  const tipo = r.headers.get('content-type') ?? '';
  return { s: r.status, tipo, j: tipo.includes('json') ? await r.json().catch(() => null) : null, b: tipo.includes('json') ? null : Buffer.from(await r.arrayBuffer()) };
};
const pausa = ms => new Promise(r => setTimeout(r, ms));
const A = '/api/log/archivio';

(async () => {
  const db = await mysql.createConnection({ host: E.DB_HOST, port: Number(E.DB_PORT || 3306), user: E.DB_USER, password: E.DB_PASSWORD, database: E.DB_NAME });
  const [[root]] = await db.query("SELECT a.id, a.email, a.roleId FROM accounts a JOIN roles r ON r.id = a.roleId JOIN tenants t ON t.id = a.tenantId WHERE r.name = 'root' AND t.isSystem = 1 AND a.isActive = 1 ORDER BY a.id LIMIT 1");
  await db.end();
  const ROOT = firma({ accountType: 'operatore', tenantId: 1, systemTenant: true, accountId: root.id, email: root.email, roleId: root.roleId, permissions: ['*'] });
  const ADMIN_EDG = firma({ accountType: 'operatore', tenantId: 1, systemTenant: true, accountId: root.id, email: 'prova.edg@example.com', roleId: 2, permissions: ['sistema.tenant', 'sistema.logs'] });
  const CLIENTE = firma({ accountType: 'cliente', tenantId: 2, systemTenant: false, accountId: 9, email: 'prova.cliente@example.com', roleId: 2, permissions: ['account.attivita', 'vigilo.*'] });
  try {
    for (const gw of GW) {
      const l = await chiama('GET', `${A}/limiti`, ADMIN_EDG, gw);
      v(`limiti su ${gw.slice(7, 20)}: 512 / 256 / 2048`, l.s === 200 && l.j?.data?.predefinito === 512 && l.j.data.minimo === 256 && l.j.data.massimo === 2048, l.j);
    }
    v('limiti per un cliente: 403', (await chiama('GET', `${A}/limiti`, CLIENTE)).s === 403);
    const an = await chiama('GET', `${A}/anteprima?tenantId=${T}&giorni=512`, ADMIN_EDG);
    v('anteprima: 64 eventi da archiviare, data del prossimo giro', an.s === 200 && an.j?.data?.eventi === 64 && !!an.j.data.quando, an.j);
    const an2 = await chiama('GET', `${A}/anteprima?tenantId=${T}&giorni=2048`, ADMIN_EDG);
    v('anteprima con 2048 giorni: niente', an2.j?.data?.eventi === 0, an2.j);
    v('anteprima con tenant non valido: 400', (await chiama('GET', `${A}/anteprima?tenantId=..%2Fx&giorni=512`, ADMIN_EDG)).s === 400);

    v('elenco per admin EDG non root: 403', (await chiama('GET', A, ADMIN_EDG)).s === 403);
    v('"Archivia ora" per admin EDG non root: 403', (await chiama('POST', `${A}/esegui`, ADMIN_EDG)).s === 403);
    const es = await chiama('POST', `${A}/esegui`, ROOT);
    v('"Archivia ora" (root): 202', es.s === 202, es);
    let el;
    for (let i = 0; i < 32; i++) {
      await pausa(500);
      el = await chiama('GET', A, ROOT);
      if (el.j?.data && !el.j.data.inCorso) break;
    }
    const miei = (el.j?.data?.file ?? []).filter(f => f.tenant === T);
    v('elenco: due file (2024-11 con 48 eventi, 2024-12 con 16)', miei.length === 2 && miei.find(f => f.mese === '2024-11')?.eventi === 48 && miei.find(f => f.mese === '2024-12')?.eventi === 16, miei);
    v('elenco: ultimo giro riuscito e prossima data', el.j?.data?.ultimo?.riuscito === true && !!el.j.data.prossima, el.j?.data?.ultimo);
    const dopo = await chiama('GET', `${A}/anteprima?tenantId=${T}&giorni=512`, ADMIN_EDG);
    v('dopo il giro: niente più da archiviare (tolti dal database)', dopo.j?.data?.eventi === 0, dopo.j);

    const sc = await chiama('GET', `${A}/file/${T}/2024-11`, ROOT);
    const righe = sc.b ? zlib.gunzipSync(sc.b).toString('utf8').trim().split('\n') : [];
    const prima = righe.length ? JSON.parse(righe[0]) : null;
    v('scarico: gzip con 48 righe JSON, in ordine di tempo', sc.s === 200 && righe.length === 48 && prima?.azione?.operazione === 'Evento di prova 0', { s: sc.s, tipo: sc.tipo, righe: righe.length });
    v('scarico con mese non valido: 400', (await chiama('GET', `${A}/file/${T}/2024-13`, ROOT)).s === 400);
    v('scarico di un mese che non c’è: 404', (await chiama('GET', `${A}/file/${T}/2020-01`, ROOT)).s === 404);
    v('scarico per il cliente: 403', (await chiama('GET', `${A}/file/${T}/2024-11`, CLIENTE)).s === 403);

    const es2 = await chiama('POST', `${A}/esegui`, ROOT);
    await pausa(3000);
    const el2 = await chiama('GET', A, ROOT);
    v('un secondo giro non ricrea niente (stessi file)', es2.s === 202 && (el2.j?.data?.file ?? []).filter(f => f.tenant === T).length === 2, el2.j?.data?.ultimo);

    const del = await chiama('DELETE', `${A}/file/${T}/2024-12`, ROOT);
    v('elimina 2024-12: 200 con la sua scheda', del.s === 200 && del.j?.data?.eventi === 16, del.j);
    const el3 = await chiama('GET', A, ROOT);
    v('ne resta uno', (el3.j?.data?.file ?? []).filter(f => f.tenant === T).length === 1);
    v('elimina di nuovo: 404', (await chiama('DELETE', `${A}/file/${T}/2024-12`, ROOT)).s === 404);
  } catch (e) {
    ko++;
    console.log('ERRORE', e.message);
  }
  console.log(`\n${ok} OK, ${ko} KO`);
  console.log('Ora: prepara.js con PULISCI=1 nel container log-service.');
})();
