// Fase 7, passo 7a+7d: libreria in sola lettura per EDG Pro e gestione dei tipi di fornitore
// sotto /piattaforma (ADR117). Nel container auth-service, DOPO la ricostruzione di vigilo-service.
// Sui due gateway. Crea e poi elimina un tipo di fornitore di prova ("Prova 7a"): restano solo
// i suoi eventi nei log (che non si cancellano) e i segni d'uso di prova in Redis (sessioni prova-7a-…).
const jwt = require('/app/node_modules/jsonwebtoken');
const Redis = require('/app/node_modules/ioredis');
const E = process.env;
let ok = 0, ko = 0;
const v = (n, c, x) => { c ? ok++ : ko++; console.log(`${c ? 'OK ' : 'KO '} ${n}${!c && x !== undefined ? ' -> ' + JSON.stringify(x).slice(0, 300) : ''}`); };
const firma = o => jwt.sign(o, E.JWT_SECRET, { expiresIn: '5m', issuer: 'edg-auth-service' });
const prova = `prova-7a-${Date.now().toString(36)}`;
const edg = { accountType: 'operatore', modules: ['*'], tenantId: 1, systemTenant: true };
const root = sid => firma({ ...edg, accountId: 1, email: 'root.prova@expressdeliverygroup.com', roleId: 1, permissions: ['*'], sessionId: sid });
const admin = sid => firma({ ...edg, accountId: 3, email: 'system@expressdeliverygroup.com', roleId: 2, permissions: ['sistema.tenant', 'sistema.logs', 'vigilo.*'], sessionId: sid });
const CLIENTE = firma({ accountType: 'cliente', modules: ['vigilo'], tenantId: 2, systemTenant: false, accountId: 9, email: 'demo.admin@expressdeliverygroup.com', roleId: 2, permissions: ['vigilo.*', 'sistema.tenant'], sessionId: `${prova}-c` });
const GW = ['api-gateway-1', 'api-gateway-2'];
const chiama = async (gw, metodo, p, t, corpo) => {
  const r = await fetch(`http://${gw}:8080/api/vigilo${p}`, {
    method: metodo,
    headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json', 'User-Agent': 'prova-7a' },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  return { s: r.status, j: await r.json().catch(() => null) };
};
const pausa = ms => new Promise(r => setTimeout(r, ms));
const testo = t => typeof t === 'string' && t.trim().length > 0;

(async () => {
  const redis = new Redis(E.REDIS_URL, { lazyConnect: true, maxRetriesPerRequest: 1 });
  await redis.connect();
  const SR = `${prova}-r`, SA = `${prova}-a`, SC = `${prova}-contro`;

  // --- 7a: la libreria ---------------------------------------------------------
  for (const gw of GW) {
    const r = await chiama(gw, 'GET', '/piattaforma/libreria', root(SR));
    const d = r.j?.data;
    v(`${gw} root: GET /piattaforma/libreria 200`, r.s === 200 && d, { s: r.s, j: r.j });
    if (!d) continue;
    const cat = d.tipi.flatMap(t => t.categorie), ctrl = d.tipi.flatMap(t => t.controlli);
    v(`${gw} 5 settori, ${cat.length} categorie, ${ctrl.length} controlli (33 e 123)`, d.settori.length === 5 && cat.length === 33 && ctrl.length === 123, { s: d.settori.length, c: cat.length, k: ctrl.length });
    v(`${gw} tipi nell'ordine dei soggetti`, d.tipi.map(t => t.tipo).join() === 'veicolo,macchina,attrezzatura,sede,persona,azienda', d.tipi.map(t => t.tipo));
    v(`${gw} ogni controllo ha frasi e testi`, ctrl.every(c => testo(c.frasi.cadenza) && testo(c.frasi.preavvisi) && testo(c.frasi.tolleranza) && Object.values(c.testi).every(testo)),
      ctrl.find(c => !testo(c.frasi.cadenza) || !Object.values(c.testi).every(testo)));
    v(`${gw} ogni categoria ha i testi di campi e contatori`, cat.every(c => testo(c.testi.campi) && testo(c.testi.contatori)));
    v(`${gw} categorie dei controlli con il nome della libreria`, ctrl.every(c => c.categorie.every(k => testo(k.nome) && k.nome !== k.chiave)), ctrl.find(c => c.categorie.some(k => k.nome === k.chiave)));
    const chiaviSettori = new Set(d.settori.map(s => s.chiave));
    v(`${gw} settori delle voci fra quelli della libreria`, [...cat, ...ctrl].every(x => x.settori.every(s => chiaviSettori.has(s.chiave) && typeof s.preselezionata === 'boolean')));
    v(`${gw} numeri dei settori uguali alle voci che li citano`, d.settori.every(s =>
      s.categorie === cat.filter(c => !c.ritirata && c.settori.some(x => x.chiave === s.chiave)).length &&
      s.controlli === ctrl.filter(c => !c.ritirato && c.settori.some(x => x.chiave === s.chiave)).length), d.settori);
    v(`${gw} uso fra 0 e i tenant avviati (${d.tenantAvviati})`, [...cat, ...ctrl].every(x => Number.isInteger(x.inUso) && x.inUso >= 0 && x.inUso <= d.tenantAvviati) && d.settori.every(s => s.tenant <= d.tenantAvviati));
    v(`${gw} almeno una voce in uso (il tenant EDG usa Vigilo)`, d.tenantAvviati > 0 && ctrl.some(c => c.inUso > 0), { avviati: d.tenantAvviati });

    const a = await chiama(gw, 'GET', '/piattaforma/libreria', admin(SA));
    v(`${gw} admin EDG: 200 e stessa libreria`, a.s === 200 && JSON.stringify(a.j?.data) === JSON.stringify(d), { s: a.s });
    const c = await chiama(gw, 'GET', '/piattaforma/libreria', CLIENTE);
    v(`${gw} admin di un cliente: 403`, c.s === 403, c);
    const m = await chiama(gw, 'GET', '/piattaforma/libreria/modelli', admin(SA));
    v(`${gw} settori per l'attivazione invariati`, m.s === 200 && m.j.data.map(x => x.chiave).join() === d.settori.map(x => x.chiave).join(), m);
  }

  // --- 7d: tipi di fornitore -------------------------------------------------------
  const gw = GW[0], gw2 = GW[1];
  let r = await chiama(gw, 'GET', '/piattaforma/fornitori/tipi', root(SR));
  v('root: GET /piattaforma/fornitori/tipi 200 con l\'uso', r.s === 200 && r.j.data.length > 0 && r.j.data.every(t => Number.isInteger(t.fornitori)), r);
  r = await chiama(gw, 'GET', '/piattaforma/fornitori/tipi', admin(SA));
  v('admin EDG: gestione dei tipi 403', r.s === 403, r);
  r = await chiama(gw, 'POST', '/fornitori/tipi', root(SC), { nome: 'Prova 7a vecchia' });
  v('vecchia POST /fornitori/tipi: non c\'è più (404)', r.s === 404, r);
  r = await chiama(gw, 'POST', '/piattaforma/fornitori/tipi', root(SR), { nome: 'Prova 7a' });
  const chiave = r.j?.data?.chiave;
  v('root: nuovo tipo "Prova 7a" (201)', r.s === 201 && chiave, r);
  if (chiave) {
    r = await chiama(gw2, 'PATCH', `/piattaforma/fornitori/tipi/${chiave}`, root(SR), { attivo: false });
    v('root: disattivato sull\'altro gateway', r.s === 200 && r.j.data.attivo === false, r);
    r = await chiama(gw, 'GET', '/fornitori/tipi', root(SC));
    v('GET /fornitori/tipi: solo attivi anche per root, senza l\'uso', r.s === 200 && r.j.data.every(t => t.attivo !== false && t.fornitori === undefined) && !r.j.data.some(t => t.chiave === chiave), r);
    r = await chiama(gw, 'GET', '/piattaforma/fornitori/tipi', root(SR));
    v('gestione: il disattivato c\'è', r.s === 200 && r.j.data.some(t => t.chiave === chiave && t.attivo === false), r);
    r = await chiama(gw2, 'DELETE', `/piattaforma/fornitori/tipi/${chiave}`, root(SR));
    v('root: eliminato (204)', r.s === 204, r);
  }

  // --- nessun uso di Vigilo dalle rotte della piattaforma ----------------------------
  await pausa(2048);
  v('root sulle rotte /piattaforma: nessun segno d\'uso', (await redis.exists(`uso:${SR}:vigilo`)) === 0);
  v('admin EDG sulle rotte /piattaforma: nessun segno d\'uso', (await redis.exists(`uso:${SA}:vigilo`)) === 0);
  v('controprova: GET /fornitori/tipi è uso di Vigilo', (await redis.exists(`uso:${SC}:vigilo`)) === 1);
  await redis.quit();
  console.log(`\n${ok}/${ok + ko} ${ko ? 'KO' : 'tutto ok'}`);
})().catch(e => { console.log('ERRORE', e.stack); process.exit(1); });
