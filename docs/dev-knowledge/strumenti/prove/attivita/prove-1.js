// Attività del tenant, fase 1 (ADR133): GET /api/log/attivita e /attivita/persone.
// Nel container auth-service, DOPO la ricostruzione di log-service. Sui due gateway.
// Solo letture: non scrive niente (a parte gli eventi tecnici delle richieste).
const jwt = require('/app/node_modules/jsonwebtoken');
const E = process.env;
let ok = 0, ko = 0;
const v = (n, c, x) => { c ? ok++ : ko++; console.log(`${c ? 'OK ' : 'KO '} ${n}${!c && x !== undefined ? ' -> ' + JSON.stringify(x).slice(0, 300) : ''}`); };
const firma = o => jwt.sign(o, E.JWT_SECRET, { expiresIn: '5m', issuer: 'edg-auth-service' });
const sid = `prova-attivita-${Date.now().toString(36)}`;
const cliente = permessi => firma({ accountType: 'cliente', modules: ['vigilo'], tenantId: 2, systemTenant: false, accountId: 9, email: 'demo.admin@expressdeliverygroup.com', roleId: 2, permissions: permessi, sessionId: sid });
const ADMIN = cliente(['vigilo.*', 'account.assistenze', 'account.attivita']);
const SENZA = cliente(['vigilo.*', 'account.assistenze']);
const GW = ['api-gateway-1', 'api-gateway-2'];
const leggi = async (gw, p, t) => {
  const r = await fetch(`http://${gw}:8080/api/log${p}`, { headers: { Authorization: `Bearer ${t}`, 'User-Agent': 'prova-attivita' } });
  return { s: r.status, j: await r.json().catch(() => null) };
};
const CHIAVI = 'chi,cosa,edg,esito,id,modulo,quando,tipo';

(async () => {
  for (const gw of GW) {
    const r = await leggi(gw, '/attivita', ADMIN);
    v(`${gw} admin del cliente: 200 con voci`, r.s === 200 && Array.isArray(r.j?.voci) && r.j.voci.length > 0 && r.j.totale > 0, { s: r.s, j: r.j });
    if (r.s !== 200) continue;
    const voci = r.j.voci;
    v(`${gw} 32 righe di base`, r.j.righe === 32 && voci.length <= 32, r.j.righe);
    v(`${gw} solo i campi per il cliente (niente IP, browser, stato)`, voci.every(x => Object.keys(x).sort().join() === CHIAVI), Object.keys(voci[0]));
    v(`${gw} solo i tre tipi ammessi`, voci.every(x => ['modifiche', 'accessi', 'assistenza'].includes(x.tipo)));
    v(`${gw} dalla più recente`, voci.every((x, i) => i === 0 || voci[i - 1].quando >= x.quando));
    const tutte = await leggi(gw, '/attivita?righe=1024', ADMIN);
    const T = tutte.j.voci;
    v(`${gw} righe=1024 accettato`, tutte.j.righe === 1024 && T.length === Math.min(1024, tutte.j.totale), { righe: tutte.j.righe, n: T.length });
    v(`${gw} niente richieste tecniche, consultazioni o accessi ai moduli`, T.every(x => !/http|GET |POST |consult|Ha aperto|accesso a /i.test(x.cosa)), T.find(x => /http|GET |POST |consult|Ha aperto/i.test(x.cosa)));
    v(`${gw} nel testo non c'è l'email di chi agisce`, T.every(x => x.edg || !x.cosa.includes(x.chi)), T.find(x => !x.edg && x.cosa.includes(x.chi)));
    v(`${gw} l'assistenza è sempre "Assistenza EDG", mai un'email`, T.filter(x => x.edg).every(x => x.chi.startsWith('Assistenza EDG') && !x.chi.includes('@')), T.filter(x => x.edg).slice(0, 2));
    v(`${gw} nessun nome di tenant nei testi`, T.every(x => !x.cosa.includes('nel tenant')));
    const altro = await leggi(gw, '/attivita?tenantId=1&righe=8', ADMIN);
    v(`${gw} ?tenantId=1 non conta: stesso totale`, altro.j?.totale === r.j.totale, { a: altro.j?.totale, b: r.j.totale });
    for (const tipo of ['accessi', 'assistenza', 'modifiche']) {
      const x = await leggi(gw, `/attivita?tipo=${tipo}&righe=256`, ADMIN);
      v(`${gw} tipo=${tipo}: solo quel tipo (${x.j?.totale})`, x.s === 200 && x.j.voci.every(y => y.tipo === tipo), x.j?.voci?.find(y => y.tipo !== tipo));
    }
    const strano = await leggi(gw, '/attivita?tipo=SYSTEM&righe=8', ADMIN);
    v(`${gw} tipo sconosciuto = tutti i tipi ammessi`, strano.j?.totale === r.j.totale, strano.j?.totale);
    const acc = await leggi(gw, '/attivita?tipo=accessi&righe=64', ADMIN);
    v(`${gw} accessi in parole (Ingresso, Uscita, Ingresso non riuscito…)`, acc.j.voci.every(x => /^(Ingresso|Uscita)/.test(x.cosa)), acc.j.voci.find(x => !/^(Ingresso|Uscita)/.test(x.cosa)));
    const p = await leggi(gw, '/attivita/persone', ADMIN);
    v(`${gw} persone: elenco di email del cliente`, p.s === 200 && Array.isArray(p.j) && p.j.length > 0 && p.j.every(x => x.includes('@')), { s: p.s, n: p.j?.length });
    const una = p.j?.[0];
    if (una) {
      const f = await leggi(gw, `/attivita?persona=${encodeURIComponent(una)}&righe=256`, ADMIN);
      v(`${gw} filtro persona: solo le sue`, f.j.voci.every(x => x.chi === una), f.j.voci.find(x => x.chi !== una));
    }
    const c = await leggi(gw, `/attivita?cerca=${encodeURIComponent('.*(')}`, ADMIN);
    v(`${gw} cerca: testo letterale, niente errori`, c.s === 200, c);
    const pag2 = await leggi(gw, '/attivita?pagina=2&righe=8', ADMIN);
    v(`${gw} pagina 2: le voci dalla 9 alla 16`, pag2.j.voci.map(x => x.id).join() === T.slice(8, 16).map(x => x.id).join());
    const ieri = new Date(Date.now() - 86400000).toISOString();
    const d = await leggi(gw, `/attivita?dal=${encodeURIComponent(ieri)}&righe=256`, ADMIN);
    v(`${gw} dal: solo dopo la data`, d.j.voci.every(x => x.quando >= ieri), d.j.voci.find(x => x.quando < ieri));
    const piat = await leggi(gw, '/attivita?modulo=piattaforma&righe=1024', ADMIN);
    v(`${gw} modulo=piattaforma: solo fuori dai moduli (${piat.j?.totale})`, piat.s === 200 && piat.j.totale > 0 && piat.j.voci.every(x => x.modulo === null), piat.j?.voci?.find(x => x.modulo !== null));
    const vig = await leggi(gw, '/attivita?modulo=vigilo&righe=1024', ADMIN);
    v(`${gw} modulo=vigilo: solo Vigilo (${vig.j?.totale}), e i due fanno il totale`, vig.s === 200 && vig.j.voci.every(x => x.modulo === 'vigilo') && vig.j.totale + piat.j.totale === r.j.totale, { v: vig.j?.totale, p: piat.j?.totale, t: r.j.totale });
    const nes = await leggi(gw, '/attivita?modulo=..%2F', ADMIN);
    v(`${gw} modulo non valido: nessuna voce, nessun errore`, nes.s === 200 && nes.j.totale === 0, nes);
    const no = await leggi(gw, '/attivita', SENZA);
    v(`${gw} senza account.attivita: 403`, no.s === 403, no);
    const nop = await leggi(gw, '/attivita/persone', SENZA);
    v(`${gw} persone senza account.attivita: 403`, nop.s === 403, nop);
  }
  console.log(`\n${ok} OK, ${ko} KO`);
  process.exit(ko ? 1 : 0);
})();
