// Fase 4, passo 4a: segno "tenant demo" (ADR117). Nel container auth-service, DOPO la migrazione
// 2026-11-26-tenant-demo.sql e la ricostruzione di auth-service. Sui due gateway.
// Lascia il Tenant Demo Edg (id 2) segnato come demo: è il tenant demo della piattaforma.
const jwt = require('/app/node_modules/jsonwebtoken');
const E = process.env;
const DEMO = 2, SISTEMA = 1;
let ok = 0, ko = 0;
const v = (n, c, x) => { c ? ok++ : ko++; console.log(`${c ? 'OK ' : 'KO '} ${n}${!c && x !== undefined ? ' -> ' + JSON.stringify(x).slice(0, 300) : ''}`); };
const firma = o => jwt.sign(o, E.JWT_SECRET, { expiresIn: '5m', issuer: 'edg-auth-service' });
const ROOT = firma({ accountType: 'operatore', modules: ['*'], tenantId: SISTEMA, systemTenant: true, accountId: 1, email: 'root.prova@expressdeliverygroup.com', roleId: 1, permissions: ['*'] });
const ADMIN = firma({ accountType: 'operatore', modules: ['*'], tenantId: SISTEMA, systemTenant: true, accountId: 3, email: 'system@expressdeliverygroup.com', roleId: 2, permissions: ['sistema.tenant', 'sistema.account', 'sistema.logs'] });
const GW = ['http://api-gateway-1:8080', 'http://api-gateway-2:8080'];
const chiama = async (gw, tok, metodo, percorso, corpo) => {
  const r = await fetch(gw + percorso, { method: metodo, headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, ...(corpo ? { body: JSON.stringify(corpo) } : {}) });
  let j = null; try { j = await r.json(); } catch {}
  return { s: r.status, j };
};
const demo = (gw, tok, id, corpo) => chiama(gw, tok, 'PATCH', `/auth/tenants/${id}/demo`, corpo);
(async () => {
  const [g1, g2] = GW;
  let r = await demo(g1, ROOT, DEMO, { isDemo: false });
  v('gw1 root toglie il segno', r.s === 200 && r.j?.data?.isDemo === false, r);
  r = await demo(g2, ROOT, DEMO, { isDemo: true });
  v('gw2 root segna come demo', r.s === 200 && r.j?.data?.isDemo === true, r);
  r = await demo(g1, ROOT, DEMO, { isDemo: true });
  v('gw1 già demo: 200 senza cambiare', r.s === 200 && r.j?.data?.isDemo === true && /già/.test(r.j?.message ?? ''), r);
  r = await chiama(g2, ROOT, 'GET', `/auth/tenants/${DEMO}`);
  v('gw2 lettura: isDemo nel tenant', r.s === 200 && r.j?.data?.isDemo === true, r);
  r = await chiama(g1, ROOT, 'GET', '/auth/tenants?limit=100&active=all');
  v('gw1 elenco: isDemo su tutti', r.s === 200 && Array.isArray(r.j?.data) && r.j.data.every(t => typeof t.isDemo === 'boolean'), r);
  for (const [i, gw] of GW.entries()) {
    r = await demo(gw, ADMIN, DEMO, { isDemo: false });
    v(`gw${i + 1} admin EDG: 403`, r.s === 403, r);
  }
  r = await demo(g2, ROOT, SISTEMA, { isDemo: true });
  v('gw2 tenant di sistema: 409', r.s === 409, r);
  r = await demo(g1, ROOT, SISTEMA, { isDemo: false });
  v('gw1 tenant di sistema, togliere: 200 (non è demo)', r.s === 200 && r.j?.data?.isDemo === false, r);
  r = await demo(g1, ROOT, DEMO, { isDemo: 'forse' });
  v('gw1 valore non booleano: 400', r.s === 400, r);
  r = await demo(g2, ROOT, DEMO, {});
  v('gw2 senza isDemo: 400', r.s === 400, r);
  r = await demo(g1, ROOT, 2147480001, { isDemo: true });
  v('gw1 tenant inesistente: 404', r.s === 404, r);
  const prima = (await chiama(g2, ROOT, 'GET', `/auth/tenants/${DEMO}`)).j?.data;
  r = await chiama(g2, ADMIN, 'PUT', `/auth/tenants/${DEMO}`, { name: prima?.name, isDemo: false });
  v('gw2 modifica del tenant con isDemo: ignorato, resta demo', r.s === 200 && r.j?.data?.isDemo === true, r);
  r = await chiama(g1, ROOT, 'GET', `/auth/tenants/${DEMO}`);
  v('gw1 alla fine il Tenant Demo è demo', r.j?.data?.isDemo === true, r);
  console.log(`\n${ok}/${ok + ko} ${ko ? 'KO' : 'tutto ok'}`);
})().catch(e => console.log('ERRORE', e.message));
