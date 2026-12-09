// Le persone del cliente (ADR136). Nel container auth-service, DOPO la migrazione
// 2026-12-07-persone-del-cliente.sql e la ricostruzione di auth-service,
// vigilo-service e dei due gateway. Lavora sul Tenant Demo (tenant 2) come
// demo.admin: crea account di prova @example.com, li elimina alla fine e
// rimette tenants.maxAccounts com'era. Restano le righe nel registro.
const jwt = require('/app/node_modules/jsonwebtoken');
const mysql = require('/app/node_modules/mysql2/promise');
const E = process.env;
let ok = 0, ko = 0;
const v = (n, c, x) => { c ? ok++ : ko++; console.log(`${c ? 'OK ' : 'KO '} ${n}${!c && x !== undefined ? ' -> ' + JSON.stringify(x).slice(0, 300) : ''}`); };
const TENANT = 2, ADMIN = 9;
const firma = (extra = {}) => jwt.sign({ accountType: 'cliente', modules: ['vigilo'], tenantId: TENANT, systemTenant: false, accountId: ADMIN, email: 'demo.admin@expressdeliverygroup.com', roleId: 2, permissions: ['vigilo.*', 'account.attivita', 'account.persone'], sessionId: `prova-136-${Date.now().toString(36)}`, ...extra }, E.JWT_SECRET, { expiresIn: '5m', issuer: 'edg-auth-service' });
const ADMIN_T = firma();
const GW = ['http://api-gateway-1:8080', 'http://api-gateway-2:8080'];
const chiama = async (metodo, p, corpo, token = ADMIN_T, gw = GW[0]) => {
  const r = await fetch(gw + p, { method: metodo, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined });
  return { s: r.status, j: await r.json().catch(() => null) };
};
const P = '/auth/persone';
const PW = 'Prova-136-Sicura!';
const pausa = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const db = await mysql.createConnection({ host: E.DB_HOST, port: Number(E.DB_PORT || 3306), user: E.DB_USER, password: E.DB_PASSWORD, database: E.DB_NAME });
  const [[t]] = await db.query('SELECT maxAccounts FROM tenants WHERE id = ?', [TENANT]);
  const maxPrima = t.maxAccounts;
  const creati = [];
  try {
    // --- chi può ---------------------------------------------------------------
    for (const gw of GW) {
      const r = await chiama('GET', P, null, ADMIN_T, gw);
      v(`elenco su ${gw.slice(7, 20)}: 200 con voci, attivi, limite`, r.s === 200 && Array.isArray(r.j?.data?.voci) && r.j.data.limite >= 1, r);
    }
    const senza = firma({ permissions: ['vigilo.*'] });
    v('senza account.persone: 403', (await chiama('GET', P, null, senza)).s === 403);
    const edg = firma({ tenantId: 1, systemTenant: true, accountType: 'operatore', permissions: ['*'] });
    v('tenant di sistema (anche root): 403', (await chiama('GET', P, null, edg)).s === 403);
    const ruoli = await chiama('GET', `${P}/ruoli`);
    const nomi = (ruoli.j?.data ?? []).map(r => r.nome);
    v('ruoli: admin, operatore, guest, addetto e niente root', JSON.stringify(nomi) === JSON.stringify(['admin', 'operatore', 'guest', 'addetto']), nomi);
    const id = n => ruoli.j.data.find(r => r.nome === n).id;
    const [[root]] = await db.query("SELECT id FROM roles WHERE name = 'root'");

    // --- limite: attivi + 2 ------------------------------------------------------
    const el = (await chiama('GET', P)).j.data;
    await db.query('UPDATE tenants SET maxAccounts = ? WHERE id = ?', [el.attivi + 2, TENANT]);
    const nuovo = (lettera, ruolo = id('operatore'), extra = {}) => chiama('POST', P, { nome: 'Prova', cognome: `Persone ${lettera}`, email: `prova.persone.${lettera}@example.com`, ruolo, password: PW, ...extra });
    v('password debole: 400', (await nuovo('x', id('operatore'), { password: 'abcdefgh' })).s === 400);
    v('ruolo root: 400', (await nuovo('x', root.id)).s === 400);
    const dup = await chiama('POST', P, { email: 'demo.operatore@expressdeliverygroup.com', ruolo: id('guest'), password: PW });
    v('email già usata: 409 "Email non disponibile" (senza dire dove)', dup.s === 409 && /Email non disponibile/.test(dup.j?.error ?? dup.j?.message ?? ''), dup);
    const a = await nuovo('a');
    v('nuovo account A: 201, operatore, attivo, eliminabile', a.s === 201 && a.j?.data?.ruolo?.nome === 'operatore' && a.j.data.attivo && a.j.data.eliminabile, a);
    if (a.j?.data?.uuid) creati.push(a.j.data.uuid);
    const b = await nuovo('b', id('admin'));
    v('nuovo account B (admin): 201', b.s === 201, b);
    if (b.j?.data?.uuid) creati.push(b.j.data.uuid);
    const c = await nuovo('c');
    v('oltre il limite: 409 con il messaggio per il cliente', c.s === 409 && /numero massimo/.test(c.j?.message ?? ''), c);
    if (c.j?.data?.uuid) creati.push(c.j.data.uuid);
    const dopo = (await chiama('GET', P)).j.data;
    v('elenco: attivi = limite', dopo.attivi === dopo.limite, { attivi: dopo.attivi, limite: dopo.limite });

    // --- regole su sé stessi ------------------------------------------------------
    const io = dopo.voci.find(x => x.tu);
    v('elenco: chi guarda è segnato "tu"', !!io);
    v('il proprio ruolo: 403', (await chiama('PUT', `${P}/${io.uuid}`, { ruolo: id('guest') })).s === 403);
    v('disattivare sé stessi: 403', (await chiama('PATCH', `${P}/${io.uuid}/attivo`, { attivo: false })).s === 403);
    v('la propria password: 403', (await chiama('POST', `${P}/${io.uuid}/password`, { password: PW })).s === 403);
    v('eliminare sé stessi: 403', (await chiama('DELETE', `${P}/${io.uuid}`)).s === 403);

    // --- B: modifica, password, stato, sessioni ----------------------------------
    const ub = b.j.data.uuid;
    const m = await chiama('PUT', `${P}/${ub}`, { nome: 'Provata', ruolo: id('guest') });
    v('modifica B: nome e ruolo guest', m.s === 200 && m.j.data.nome === 'Provata' && m.j.data.ruolo.nome === 'guest', m);
    v('nuova password per B: 200', (await chiama('POST', `${P}/${ub}/password`, { password: PW + '2' })).s === 200);
    v('chiudi sessioni di B: 200', (await chiama('POST', `${P}/${ub}/sessioni/chiudi`)).s === 200);
    v('disattiva B: 200', (await chiama('PATCH', `${P}/${ub}/attivo`, { attivo: false })).s === 200);
    const c2 = await nuovo('c');
    v('con B disattivato c\'è posto: C creato', c2.s === 201, c2);
    if (c2.j?.data?.uuid) creati.push(c2.j.data.uuid);
    const r2 = await chiama('PATCH', `${P}/${ub}/attivo`, { attivo: true });
    v('riattivare B oltre il limite: 409', r2.s === 409, r2);
    const altroTenant = await db.query('SELECT uuid FROM accounts WHERE tenantId <> ? LIMIT 1', [TENANT]);
    v('account di un altro tenant: 404', (await chiama('PUT', `${P}/${altroTenant[0][0].uuid}`, { nome: 'X' })).s === 404);

    // --- accesso assistito in sola lettura: niente scritture --------------------
    const assist = firma({ assistenza: { id: 1, modo: 'assistenza', operatore: { id: 1, email: 'x@example.com', nome: 'Prova' }, tenant: { id: TENANT, nome: 'Demo' }, scade: new Date(Date.now() + 60000).toISOString() } });
    const sa = await chiama('POST', P, { email: 'prova.persone.z@example.com', ruolo: id('guest'), password: PW }, assist);
    v('in assistenza una scrittura è rifiutata (403)', sa.s === 403, sa);

    // --- eliminare: mai usato sì, già usato no; Vigilo scollega ------------------
    const ua = a.j.data.uuid;
    const [[accA]] = await db.query('SELECT id FROM accounts WHERE uuid = ?', [ua]);
    const vig = await chiama('GET', '/api/vigilo/soggetti?tipo=persona&righe=64');
    const persone = vig.j?.data?.voci ?? vig.j?.data?.righe ?? vig.j?.data ?? [];
    let persona = null;
    for (const p of persone) {
      const d = await chiama('GET', `/api/vigilo/soggetti/${p.uuid}`);
      if (d.s === 200 && !d.j?.data?.account) { persona = p; break; }
    }
    v('Vigilo: una persona senza account', !!persona, Object.keys(vig.j?.data ?? {}));
    if (persona) {
      const col = await chiama('PUT', `/api/vigilo/soggetti/${persona.uuid}/account`, { account: accA.id });
      v('Vigilo: A collegato alla persona', col.s === 200, col);
    }
    const ec = await chiama('DELETE', `${P}/${c2.j.data.uuid}`);
    v('elimina C (mai usato): 200', ec.s === 200, ec);
    await db.query('UPDATE accounts SET lastLogin = NOW() WHERE uuid = ?', [ub]);
    const eb = await chiama('DELETE', `${P}/${ub}`);
    v('elimina B già usato: 409 "si disattiva"', eb.s === 409, eb);
    await db.query('UPDATE accounts SET lastLogin = NULL WHERE uuid = ?', [ub]);
    const ea = await chiama('DELETE', `${P}/${ua}`);
    v('elimina A (mai usato, collegato in Vigilo): 200', ea.s === 200, ea);
    if (persona) {
      const d = await chiama('GET', `/api/vigilo/soggetti/${persona.uuid}`);
      v('Vigilo: la persona non ha più l\'account', d.s === 200 && !d.j?.data?.account, d.j?.data?.account);
      // la rotta interna: già scollegato (0), e senza segreto non si entra
      const VI = 'http://vigilo-service:3006/internal/account';
      const di = await fetch(`${VI}/${accA.id}?tenant=${TENANT}`, { method: 'DELETE', headers: { 'x-gateway-secret': E.GATEWAY_SECRET } }).then(r => r.json());
      v('Vigilo interna: nessuna persona ancora collegata ad A', di?.data?.scollegate === 0, di);
      const ns = await fetch(`${VI}/${accA.id}?tenant=${TENANT}`, { method: 'DELETE' });
      v('Vigilo interna senza segreto: 403', ns.status === 403, ns.status);
    }

    // --- registro: le Attività del cliente ----------------------------------------
    await pausa(1500);
    const att = await chiama('GET', '/api/log/attivita?tipo=modifiche&righe=32');
    const testi = (att.j?.voci ?? []).map(x => x.cosa);
    v('Attività: "Account creato: Prova Persone a (prova.persone.a@example.com), ruolo operatore"', testi.some(x => /^Account creato: Prova Persone a \(prova\.persone\.a@example\.com\), ruolo operatore$/.test(x)), testi);
    v('Attività: modifica, password, disattivazione, eliminazione', ['Account modificato: Provata Persone b', 'Password reimpostata: Provata Persone b', 'Account disattivato: Provata Persone b', 'Account eliminato: Prova Persone a'].every(p => testi.some(x => x.startsWith(p))), testi);
  } catch (e) {
    v('eccezione', false, String(e && e.stack));
  } finally {
    // pulizia: gli account di prova rimasti e il limite com'era
    const [resti] = await db.query("SELECT uuid FROM accounts WHERE email LIKE 'prova.persone.%@example.com'");
    for (const r of resti) {
      await db.query('UPDATE accounts SET lastLogin = NULL WHERE uuid = ?', [r.uuid]);
      const d = await chiama('DELETE', `${P}/${r.uuid}`);
      if (d.s !== 200) console.log('pulizia non riuscita per', r.uuid, d.s);
    }
    await db.query('UPDATE tenants SET maxAccounts = ? WHERE id = ?', [maxPrima, TENANT]);
    await db.end();
  }
  console.log(`\n${ok} OK, ${ko} KO`);
  process.exit(ko ? 1 : 0);
})();
