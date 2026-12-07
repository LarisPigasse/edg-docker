// Testi delle attività e piccole correzioni (ADR134). Nel container auth-service,
// DOPO la ricostruzione di vigilo-service. Scrive solo la nota di una scadenza del
// demo (la cambia e la rimette com'era): due righe "Scadenza modificata" nel registro.
const jwt = require('/app/node_modules/jsonwebtoken');
const E = process.env;
let ok = 0, ko = 0;
const v = (n, c, x) => { c ? ok++ : ko++; console.log(`${c ? 'OK ' : 'KO '} ${n}${!c && x !== undefined ? ' -> ' + JSON.stringify(x).slice(0, 300) : ''}`); };
const T = jwt.sign({ accountType: 'cliente', modules: ['vigilo'], tenantId: 2, systemTenant: false, accountId: 9, email: 'demo.admin@expressdeliverygroup.com', roleId: 2, permissions: ['vigilo.*', 'account.attivita'], sessionId: `prova-134-${Date.now().toString(36)}` }, E.JWT_SECRET, { expiresIn: '5m', issuer: 'edg-auth-service' });
const GW = 'http://api-gateway-1:8080';
const chiama = async (metodo, p, corpo) => {
  const r = await fetch(GW + p, { method: metodo, headers: { Authorization: `Bearer ${T}`, 'Content-Type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined });
  return { s: r.status, j: await r.json().catch(() => null) };
};
const pausa = ms => new Promise(r => setTimeout(r, ms));
const NESSUNO = '00000000-0000-4000-8000-000000000000';

(async () => {
  // non trovato/a, accordato
  for (const [p, atteso] of [[`/api/vigilo/scadenze/${NESSUNO}`, 'Scadenza non trovata'], [`/api/vigilo/soggetti/${NESSUNO}`, 'Soggetto non trovato'], [`/api/vigilo/fornitori/${NESSUNO}`, 'Fornitore non trovato']]) {
    const r = await chiama('GET', p);
    const m = r.j?.message ?? r.j?.error ?? JSON.stringify(r.j);
    v(`404 "${atteso}"`, r.s === 404 && String(m).includes(atteso), { s: r.s, m });
  }
  // segna letti: un tipo non valido si rifiuta (senza segnare niente)
  const t = await chiama('POST', '/api/vigilo/avvisi/letti?tipo=astronave');
  v('POST /avvisi/letti?tipo=astronave: 400', t.s === 400, t);

  // scadenza: modifica senza cambiamenti = nessuna riga; con un cambiamento = testo nuovo
  const el = await chiama('GET', '/api/vigilo/scadenze?ordina=urgenza&pagina=1&righe=8');
  const s = el.j?.data?.righe?.find(x => x.soggetto) ?? el.j?.data?.voci?.find(x => x.soggetto) ?? el.j?.data?.[0];
  v('una scadenza del demo con soggetto', !!s?.uuid, el.j && Object.keys(el.j.data ?? {}));
  if (s?.uuid) {
    const quante = async () => (await chiama('GET', '/api/log/attivita?tipo=modifiche&righe=8')).j;
    const prima = await quante();
    const d = await chiama('GET', `/api/vigilo/scadenze/${s.uuid}`);
    const nota = d.j?.data?.note ?? null;
    const r0 = await chiama('PATCH', `/api/vigilo/scadenze/${s.uuid}`, { note: nota ?? '' });
    await pausa(1500);
    const dopo0 = await quante();
    v('PATCH con gli stessi valori: 200 e nessuna riga nuova', r0.s === 200 && dopo0.totale === prima.totale, { s: r0.s, prima: prima.totale, dopo: dopo0.totale });
    const r1 = await chiama('PATCH', `/api/vigilo/scadenze/${s.uuid}`, { note: `${nota ?? ''} (prova 134)`.trim() });
    await pausa(1500);
    const dopo1 = await quante();
    const riga = dopo1.voci[0];
    v('PATCH con un cambiamento: una riga in più', r1.s === 200 && dopo1.totale === prima.totale + 1, { s: r1.s, prima: prima.totale, dopo: dopo1.totale });
    v(`testo "Scadenza modificata: <titolo> · <soggetto>"`, /^Scadenza modificata: .+ · .+/.test(riga?.cosa ?? ''), riga?.cosa);
    const r2 = await chiama('PATCH', `/api/vigilo/scadenze/${s.uuid}`, { note: nota ?? '' });
    v('nota rimessa com’era', r2.s === 200 && (r2.j?.data?.note ?? null) === (nota || null), { s: r2.s, n: r2.j?.data?.note });
  }
  console.log(`\n${ok} OK, ${ko} KO`);
  process.exit(ko ? 1 : 0);
})();
