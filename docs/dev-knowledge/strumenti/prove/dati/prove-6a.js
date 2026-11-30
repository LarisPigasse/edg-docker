// Fase 6, passo 6a: accessi assistiti filtrati per tenant (ADR117 fase 6). Nel container auth-service,
// DOPO la ricostruzione di auth-service. Sui due gateway. Solo letture: non cambia niente.
const jwt = require('/app/node_modules/jsonwebtoken');
const E = process.env;
const DEMO = 2, SISTEMA = 1;
let ok = 0, ko = 0;
const v = (n, c, x) => { c ? ok++ : ko++; console.log(`${c ? 'OK ' : 'KO '} ${n}${!c && x !== undefined ? ' -> ' + JSON.stringify(x).slice(0, 300) : ''}`); };
const firma = o => jwt.sign(o, E.JWT_SECRET, { expiresIn: '5m', issuer: 'edg-auth-service' });
const base = { accountType: 'operatore', modules: ['*'], tenantId: SISTEMA, systemTenant: true };
const ROOT = firma({ ...base, accountId: 1, email: 'root.prova@expressdeliverygroup.com', roleId: 1, permissions: ['*'] });
const ADMIN = firma({ ...base, accountId: 3, email: 'system@expressdeliverygroup.com', roleId: 2, permissions: ['sistema.tenant', 'sistema.assistenza'] });
const SENZA = firma({ ...base, accountId: 3, email: 'system@expressdeliverygroup.com', roleId: 2, permissions: ['sistema.tenant'] });
const GW = ['http://api-gateway-1:8080', 'http://api-gateway-2:8080'];
const leggi = async (gw, tok, q) => {
  const r = await fetch(`${gw}/auth/assistenza${q}`, { headers: { Authorization: 'Bearer ' + tok } });
  let j = null; try { j = await r.json(); } catch {}
  return { s: r.status, j };
};
(async () => {
  for (const [i, gw] of GW.entries()) {
    const g = `gw${i + 1}`;
    const tutte = await leggi(gw, ROOT, '?aperte=false&limit=256');
    v(`${g} senza filtro: 200`, tutte.s === 200 && Array.isArray(tutte.j?.data), tutte);
    const nel2 = (tutte.j?.data ?? []).filter(a => a.tenant?.id === DEMO).length;
    let r = await leggi(gw, ADMIN, `?aperte=false&tenantId=${DEMO}&limit=8`);
    v(`${g} tenant ${DEMO}, ultime 8: solo quel tenant`, r.s === 200 && r.j.data.length === Math.min(8, nel2) && r.j.data.every(a => a.tenant?.id === DEMO), { s: r.s, n: r.j?.data?.length, nel2 });
    r = await leggi(gw, ROOT, `?aperte=false&tenantId=${SISTEMA}`);
    v(`${g} tenant ${SISTEMA}: solo quel tenant`, r.s === 200 && r.j.data.every(a => a.tenant?.id === SISTEMA), r);
    r = await leggi(gw, ROOT, `?aperte=true&tenantId=${DEMO}`);
    v(`${g} aperte del tenant: tutte aperte e del tenant`, r.s === 200 && r.j.data.every(a => a.stato === 'aperta' && a.tenant?.id === DEMO), r);
    r = await leggi(gw, ROOT, '?tenantId=abc');
    v(`${g} tenantId non numerico: 400`, r.s === 400, r);
    r = await leggi(gw, SENZA, `?tenantId=${DEMO}`);
    v(`${g} senza sistema.assistenza: 403`, r.s === 403, r);
  }
  console.log(`\n${ok}/${ok + ko} ${ko ? 'KO' : 'tutto ok'}`);
})().catch(e => { console.log('ERRORE', e.stack); process.exit(1); });
