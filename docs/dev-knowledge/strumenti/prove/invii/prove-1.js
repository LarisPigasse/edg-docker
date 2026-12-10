// Email del tenant sospese (2026-12-10). Nel container auth-service, DOPO la
// migrazione 20261210-01-invii e la ricostruzione di vigilo-service. Lavora sul
// Tenant Demo (tenant 2): sospende e riprende le due parti e alla fine rimette
// lo stato di prima. Restano le righe nelle Attività del tenant.
// Il Tenant Demo è un tenant demo: "attive" resta false (email solo nell'app).
const jwt = require('/app/node_modules/jsonwebtoken');
const mysql = require('/app/node_modules/mysql2/promise');
const E = process.env;
let ok = 0, ko = 0;
const v = (n, c, x) => { c ? ok++ : ko++; console.log(`${c ? 'OK ' : 'KO '} ${n}${!c && x !== undefined ? ' -> ' + JSON.stringify(x).slice(0, 300) : ''}`); };
const TENANT = 2;
const firma = extra => jwt.sign({ sessionId: `prova-invii-${Date.now().toString(36)}`, ...extra }, E.JWT_SECRET, { expiresIn: '5m', issuer: 'edg-auth-service' });
const cliente = permissions => firma({ accountType: 'cliente', modules: ['vigilo'], tenantId: TENANT, systemTenant: false, accountId: 9, email: 'demo.admin@expressdeliverygroup.com', roleId: 2, permissions });
const GW = ['http://api-gateway-1:8080', 'http://api-gateway-2:8080'];
const chiama = async (metodo, p, corpo, token, gw = GW[0]) => {
  const r = await fetch(gw + p, { method: metodo, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined });
  return { s: r.status, j: await r.json().catch(() => null) };
};
const C = '/api/vigilo/impostazioni/invii', P = `/api/vigilo/piattaforma/tenant/${TENANT}/invii`;
const pausa = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const db = await mysql.createConnection({ host: E.DB_HOST, port: Number(E.DB_PORT || 3306), user: E.DB_USER, password: E.DB_PASSWORD, database: E.DB_NAME });
  const [[root]] = await db.query("SELECT a.id, a.email, a.roleId FROM accounts a JOIN roles r ON r.id = a.roleId JOIN tenants t ON t.id = a.tenantId WHERE r.name = 'root' AND t.isSystem = 1 AND a.isActive = 1 ORDER BY a.id LIMIT 1");
  await db.end();
  const ROOT = firma({ accountType: 'operatore', modules: ['vigilo'], tenantId: 1, systemTenant: true, accountId: root.id, email: root.email, roleId: root.roleId, permissions: ['*'] });
  const ADMIN_EDG = firma({ accountType: 'operatore', modules: ['vigilo'], tenantId: 1, systemTenant: true, accountId: root.id, email: 'prova.edg@example.com', roleId: 2, permissions: ['sistema.tenant', 'sistema.moduli'] });
  const ADMIN = cliente(['vigilo.*', 'account.attivita']);
  const OPERATORE = cliente(['vigilo.read', 'vigilo.write']);
  const prima = (await chiama('GET', C, null, ADMIN)).j?.data;
  try {
    for (const gw of GW) {
      const r = await chiama('GET', C, null, OPERATORE, gw);
      v(`stato per chiunque usi Vigilo su ${gw.slice(7, 20)}: 200`, r.s === 200 && 'cliente' in (r.j?.data ?? {}) && 'edg' in r.j.data, r);
    }
    // si parte puliti
    await chiama('PATCH', P, { sospese: false }, ROOT);
    await chiama('PATCH', C, { sospese: false }, ADMIN);
    v('senza vigilo.config non si sospende: 403', (await chiama('PATCH', C, { sospese: true }, OPERATORE)).s === 403);
    v('corpo sbagliato: 400', (await chiama('PATCH', C, { sospese: 'forse' }, ADMIN)).s === 400);

    const a = await chiama('PATCH', C, { sospese: true }, ADMIN);
    v('il cliente sospende: 200, parte cliente con data e chi', a.s === 200 && a.j?.data?.cliente?.da === 9 && !!a.j.data.cliente.il && a.j.data.edg === null && a.j.data.attive === false, a.j?.data);
    const a2 = await chiama('PATCH', C, { sospese: true }, ADMIN);
    v('di nuovo sospese: nessun cambio (stessa data)', a2.s === 200 && a2.j?.data?.cliente?.il === a.j?.data?.cliente?.il);

    const e = await chiama('GET', P, null, ADMIN_EDG);
    v('EDG (sistema.tenant) vede la sospensione del cliente', e.s === 200 && e.j?.data?.cliente?.da === 9, e.j?.data);
    v('admin EDG non root non sospende: 403', (await chiama('PATCH', P, { sospese: true }, ADMIN_EDG)).s === 403);
    v('il cliente non usa la rotta di EDG: 403', (await chiama('PATCH', P, { sospese: true }, ADMIN)).s === 403);
    const r = await chiama('PATCH', P, { sospese: true }, ROOT);
    v('root sospende la parte di EDG: 200', r.s === 200 && r.j?.data?.edg?.da === root.id && r.j.data.cliente?.da === 9, r.j?.data);

    const c = await chiama('PATCH', C, { sospese: false }, ADMIN);
    v('il cliente riprende la sua parte, quella di EDG resta', c.s === 200 && c.j?.data?.cliente === null && !!c.j.data.edg && c.j.data.attive === false, c.j?.data);
    await pausa(1500);
    const att = await chiama('GET', '/api/log/attivita?tipo=modifiche&righe=8', null, ADMIN);
    const voci = att.j?.voci ?? att.j?.data?.voci ?? [];
    const daEdg = voci.find(x => /sospese da EDG/.test(x.cosa ?? ''));
    v('Attività del cliente: "sospese da EDG" con autore Assistenza EDG', !!daEdg && /^Assistenza EDG/.test(daEdg.chi ?? ''), voci.slice(0, 4).map(x => [x.cosa, x.chi]));
    v('Attività del cliente: la sua sospensione e la ripresa', voci.some(x => /sospese dall’amministratore/.test(x.cosa ?? '')) && voci.some(x => /^Email degli avvisi riprese$/.test(x.cosa ?? '')), voci.slice(0, 4).map(x => x.cosa));

    const f = await chiama('PATCH', P, { sospese: false }, ROOT);
    v('root riprende: nessuna sospensione', f.s === 200 && f.j?.data?.edg === null && f.j.data.cliente === null, f.j?.data);
  } catch (err) {
    ko++;
    console.log('ERRORE', err.message);
  } finally {
    // lo stato di prima
    if (prima) {
      await chiama('PATCH', C, { sospese: !!prima.cliente }, ADMIN);
      await chiama('PATCH', P, { sospese: !!prima.edg }, ROOT);
      const dopo = (await chiama('GET', C, null, ADMIN)).j?.data;
      v('stato rimesso com’era', !!dopo && !!dopo.cliente === !!prima.cliente && !!dopo.edg === !!prima.edg, { prima, dopo });
    }
    console.log(`\n${ok} OK, ${ko} KO`);
  }
})();
