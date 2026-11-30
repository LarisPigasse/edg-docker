// Fase 4c: il comando della demo (ADR117) sul Tenant Demo VERO (id 2). Nel container auth-service,
// dopo la ricostruzione di auth-service e vigilo-service, la migrazione 20261126-01-demo.js e lo SNAPSHOT
// del tenant 2. In sottofondo: nohup node /tmp/prove-4c.js > /tmp/prove-4c.out 2>&1 &  (dura circa 2 minuti)
// Sostituisce i dati del Tenant Demo con la demo Autotrasporto generata; lascia le email "solo nell'app".
const jwt = require('/app/node_modules/jsonwebtoken');
const E = process.env;
const DEMO = 2, SISTEMA = 1;
let ok = 0, ko = 0;
const v = (n, c, x) => { c ? ok++ : ko++; console.log(`${c ? 'OK ' : 'KO '} ${n}${!c && x !== undefined ? ' -> ' + JSON.stringify(x).slice(0, 400) : ''}`); };
const firma = o => jwt.sign(o, E.JWT_SECRET, { expiresIn: '10m', issuer: 'edg-auth-service' });
const ROOT = firma({ accountType: 'operatore', modules: ['*'], tenantId: SISTEMA, systemTenant: true, accountId: 1, email: 'root.prova@expressdeliverygroup.com', roleId: 1, permissions: ['*'] });
const ADMIN = firma({ accountType: 'operatore', modules: ['*'], tenantId: SISTEMA, systemTenant: true, accountId: 3, email: 'system@expressdeliverygroup.com', roleId: 2, permissions: ['sistema.tenant', 'sistema.logs', 'vigilo.*'] });
const [G1, G2] = ['http://api-gateway-1:8080', 'http://api-gateway-2:8080'];
const req = async (gw, tok, metodo, percorso, corpo) => {
  const r = await fetch(gw + percorso, { method: metodo, headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json', 'User-Agent': 'prova-4c' }, ...(corpo ? { body: JSON.stringify(corpo) } : {}) });
  let j = null; try { j = await r.json(); } catch {}
  return { s: r.status, j };
};
const P = id => `/api/vigilo/piattaforma/tenant/${id}/demo`;
const pausa = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  let r = await req(G1, ADMIN, 'GET', P(DEMO));
  v('gw1 admin EDG legge lo stato e i settori', r.s === 200 && r.j.data.settori.some(s => s.chiave === 'trasporto' && s.disponibile) && r.j.data.settori.some(s => !s.disponibile), r);
  r = await req(G2, ADMIN, 'POST', P(DEMO), { settore: 'trasporto', conferma: DEMO });
  v('gw2 admin EDG non può crearla: 403', r.s === 403, r);
  r = await req(G1, ROOT, 'POST', P(SISTEMA), { settore: 'trasporto', conferma: SISTEMA });
  v('gw1 tenant di sistema: 409', r.s === 409, r);
  r = await req(G2, ROOT, 'POST', P(DEMO), { settore: 'trasporto', conferma: 999 });
  v('gw2 conferma sbagliata: 400', r.s === 400, r);
  r = await req(G1, ROOT, 'POST', P(DEMO), { settore: 'agricoltura', conferma: DEMO });
  v('gw1 settore senza demo: 400', r.s === 400, r);
  // un tenant non demo: tolgo il segno, provo, lo rimetto
  await req(G1, ROOT, 'PATCH', `/auth/tenants/${DEMO}/demo`, { isDemo: false });
  r = await req(G2, ROOT, 'POST', P(DEMO), { settore: 'trasporto', conferma: DEMO });
  v('gw2 tenant non demo: 409', r.s === 409 && /demo/.test(r.j?.message ?? ''), r);
  await req(G1, ROOT, 'PATCH', `/auth/tenants/${DEMO}/demo`, { isDemo: true });
  r = await req(G1, ROOT, 'PATCH', P(DEMO) + '/email', { ore: 2 });
  v('gw1 email riaccese per 2 ore (prima della ricreazione)', r.s === 200 && !!r.j.data.emailFino, r);

  // la ricreazione vera
  r = await req(G1, ROOT, 'POST', P(DEMO), { settore: 'trasporto', conferma: DEMO });
  v('gw1 root avvia la demo: 202, fase eliminazione', r.s === 202 && r.j.data.fase === 'eliminazione' && r.j.data.settore === 'trasporto', r);
  const partita = Date.now();
  r = await req(G2, ROOT, 'POST', P(DEMO), { settore: 'trasporto', conferma: DEMO });
  v('gw2 seconda richiesta mentre lavora: 409', r.s === 409, r);
  const fasi = new Set();
  let stato = null;
  for (let i = 0; i < 128; i++) {
    await pausa(2000);
    const g = await req(i % 2 ? G2 : G1, ADMIN, 'GET', P(DEMO));
    stato = g.j?.data;
    if (stato?.lavoro) fasi.add(stato.lavoro.fase);
    if (stato?.lavoro && ['fatta', 'errore'].includes(stato.lavoro.fase)) break;
  }
  console.log('fasi viste:', [...fasi].join(' → '), `— ${Math.round((Date.now() - partita) / 1000)} s`);
  v('la demo è fatta, senza voci non riuscite', stato?.lavoro?.fase === 'fatta' && stato.lavoro.esito.problemi.length === 0, stato?.lavoro);
  const c = stato?.lavoro?.esito?.conteggi ?? {};
  console.log(JSON.stringify(c));
  v('Demo Utente collegato all’addetto, con le sue 2 segnalazioni', c['account collegati'] === 1 && c.segnalazioni === 2, c);
  v('soggetti 22, registrazioni ≥ 64, rifornimenti ≥ 256, 3 PDF', c.soggetti === 22 && c.registrazioni >= 64 && c.rifornimenti >= 256 && c.documenti === 3, c);
  v('salvata nelle impostazioni: settore, quando, conteggi', stato?.creata?.settore === 'trasporto' && !!stato.creata.creataIl && stato.creata.conteggi.soggetti === 22, stato?.creata);
  v('dopo la ricreazione le email sono di nuovo solo nell’app', stato?.emailFino === null, stato);

  r = await req(G2, ROOT, 'PATCH', P(DEMO) + '/email', { ore: 1 });
  v('gw2 riaccese per 1 ora', r.s === 200 && Date.parse(r.j.data.emailFino) > Date.now() + 3500e3, r);
  r = await req(G1, ADMIN, 'GET', P(DEMO));
  v('gw1 lo stato mostra fino a quando', !!r.j?.data?.emailFino, r);
  r = await req(G1, ADMIN, 'PATCH', P(DEMO) + '/email', { ore: 1 });
  v('gw1 admin EDG non può riaccenderle: 403', r.s === 403, r);
  r = await req(G2, ROOT, 'PATCH', P(DEMO) + '/email', { ore: 257 });
  v('gw2 oltre il limite: 400', r.s === 400, r);
  r = await req(G1, ROOT, 'PATCH', P(DEMO) + '/email', { ore: 0 });
  v('gw1 di nuovo solo nell’app', r.s === 200 && r.j.data.emailFino === null, r);
  console.log(`\n${ok}/${ok + ko} ${ko ? 'KO' : 'tutto ok'}`);
})().catch(e => console.log('ERRORE', e.stack));
