// Fase 4, passo 4b: il generatore della demo (ADR117) su un tenant FINTO (2147480002), mai sul Tenant Demo.
// Nel container vigilo-service, DOPO la ricostruzione: node /tmp/prove-4b.js
// Due giri (svuota, avvia base+trasporto con tutte le voci proposte, genera): conteggi, stati alla fine,
// stessa impronta nei due giri (la demo esce sempre uguale), durata. Alla fine lo lascia vuoto.
const D = '/app/dist';
const { sequelize } = require(`${D}/config/database`);
const { eliminaDatiTenant, riepilogoDati } = require(`${D}/domini/piattaforma/piattaforma.service`);
const avvio = require(`${D}/domini/avvio/avvio.service`);
const { generaDemo } = require(`${D}/domini/demo/generatore`);
const { settoreDemo } = require(`${D}/domini/demo/settori`);
const { capacitaDi } = require(`${D}/core/middleware/permessi`);
const { oggiInItalia } = require(`${D}/core/utils/oggi`);

const T = 2147480002;
const OGGI = oggiInItalia();
let ok = 0, ko = 0;
const v = (n, c, x) => { c ? ok++ : ko++; console.log(`${c ? 'OK ' : 'KO '} ${n}${!c && x !== undefined ? ' -> ' + JSON.stringify(x).slice(0, 600) : ''}`); };
const ctxDi = (idTenant, id, email, permessi) => ({
  idTenant, oggi: OGGI, capacita: capacitaDi(permessi),
  utente: { id, email, role: 'cliente', tenantId: idTenant, roleId: 0, permissions: permessi, systemTenant: idTenant === 1 },
});
const ROOT = ctxDi(1, 1, 'root.prova@expressdeliverygroup.com', ['*']);
const ADMIN = ctxDi(T, 900401, 'prova.4b@esempio.it', ['vigilo.*']);
const somma = r => r.reduce((a, x) => a + x.righe, 0);
const q = async (sql) => (await sequelize.query(sql, { bind: [T], type: 'SELECT' }));

async function svuota() {
  const rp = await riepilogoDati(T);
  if (somma(rp.dati) + somma(rp.configurazione) > 0) await eliminaDatiTenant(ROOT, T, 'tutto');
}
async function giro(n) {
  await svuota();
  const p = await avvio.proposta(ADMIN, ['base', 'trasporto']);
  const scelta = { modelli: ['base', 'trasporto'], categorie: p.categorie.map(c => c.lib.chiave), controlli: p.controlli.map(c => c.lib.chiave) };
  const av = await avvio.avvia(ADMIN, scelta);
  v(`giro ${n}: avvio (${av.categorieCreate} categorie, ${av.controlliCreati} controlli)`, av.categorieCreate > 0 && av.controlliCreati > 0, av);
  const e = await generaDemo({ idTenant: T, nomeTenant: 'Prova demo 4b', definizione: settoreDemo('trasporto'), admin: { id: 900401, email: 'prova.4b@esempio.it' }, addetto: null });
  console.log(`giro ${n}: ${e.durataMs} ms, dal ${e.inizio} al ${e.oggi}`, JSON.stringify(e.conteggi));
  v(`giro ${n}: nessun problema`, e.problemi.length === 0, e.problemi);
  const impronta = JSON.stringify({
    reg: await q('SELECT count(*)::int n, coalesce(sum(importo),0)::numeric s, min(eseguita_il) a, max(eseguita_il) b FROM registrazioni WHERE id_tenant = $1'),
    rif: await q('SELECT count(*)::int n, sum(importo)::numeric s, sum(litri)::numeric l FROM rifornimenti WHERE id_tenant = $1'),
    let: await q('SELECT count(*)::int n, sum(valore)::numeric s FROM letture WHERE id_tenant = $1'),
    ape: await q("SELECT string_agg(s.nome || '|' || coalesce(k.nome, '') || '|' || coalesce(x.scade_il::text, '-'), ';' ORDER BY s.nome, k.nome, x.scade_il) a FROM scadenze x JOIN soggetti s ON s.id_soggetto = x.id_soggetto LEFT JOIN controlli k ON k.id_controllo = x.id_controllo WHERE x.id_tenant = $1 AND x.chiusa_il IS NULL"),
  });
  return { e, impronta };
}

(async () => {
  console.log('oggi', OGGI);
  const a = await giro(1);
  const c = a.e.conteggi;
  v('soggetti 22 (2 sedi, azienda, 7 persone, 9 veicoli, 3 attrezzature)', c.soggetti === 22, c);
  v('fornitori 16 (15 + distributore)', c.fornitori === 16, c);
  v('letture: 7 mezzi con i km, una al mese', c.letture >= 7 * 16 && c.letture <= 7 * 18, c);
  v('assegnazioni 9', c.assegnazioni === 9, c);
  v('storico: almeno 64 registrazioni, un esito negativo, un rinvio', c.registrazioni >= 64 && c['esiti negativi'] === 1 && c.rinvii === 1, c);
  v('scadenze aggiunte o già presenti 14, date nel futuro, stati voluti 10', (c['scadenze aggiunte'] ?? 0) + (c['scadenze già presenti'] ?? 0) === 14 && c['date nel futuro'] > 0 && c['stati voluti'] === 10, c);
  v('guasti: 7 riparati e 2 aperti', c['guasti riparati'] === 7 && c['guasti aperti'] === 2, c);
  v('rifornimenti: almeno 256', c.rifornimenti >= 256, c);
  v('costi di 2 anni, 3 stime, 3 documenti', c['anni dei costi'] === 2 && c.stime === 3 && c.documenti === 3, c);
  v('senza addetto: nessuna segnalazione né collegamento', !c.segnalazioni && !c['account collegati'], c);

  const fasce = (await q(`SELECT
      count(*) FILTER (WHERE scade_il < '${OGGI}')::int passate,
      count(*) FILTER (WHERE scade_il > '${OGGI}' AND scade_il <= ('${OGGI}'::date + 8))::int entro8,
      count(*) FILTER (WHERE scade_il > ('${OGGI}'::date + 8) AND scade_il <= ('${OGGI}'::date + 32))::int entro32
    FROM scadenze WHERE id_tenant = $1 AND chiusa_il IS NULL AND scade_il IS NOT NULL`))[0];
  v('alla fine: almeno 6 passate (scadute o in tolleranza), 2 entro 8 giorni, 2 entro 32', fasce.passate >= 6 && fasce.entro8 >= 2 && fasce.entro32 >= 2, fasce);
  const fermo = (await q("SELECT count(*)::int n FROM soggetti WHERE id_tenant = $1 AND nome = 'DAF XF 01' AND stato = 'fermo'"))[0];
  v('il DAF è fermo per il guasto aperto che blocca l’uso', fermo.n === 1, fermo);
  const furgoni = (await q("SELECT count(*)::int n FROM soggetti s JOIN categorie k ON k.id_categoria = s.id_categoria WHERE s.id_tenant = $1 AND s.nome IN ('Furgone Demo', 'Furgone Ufficio') AND k.nome = 'Furgoni e autocarri fino a 3,5 t'"))[0];
  v('i due furgoni nella categoria giusta', furgoni.n === 2, furgoni);
  const possesso = (await q("SELECT count(*)::int n FROM soggetti WHERE id_tenant = $1 AND possesso IS NOT NULL"))[0];
  v('costo di possesso su 8 mezzi + la sponda', possesso.n === 9, possesso);
  const pdf = (await q("SELECT count(*)::int n, min(dimensione)::int d FROM allegati WHERE id_tenant = $1 AND entita = 'registrazione' AND tipo_mime = 'application/pdf'"))[0];
  v('3 PDF sulle registrazioni', pdf.n === 3 && pdf.d > 256, pdf);
  const ricavi = (await q('SELECT count(*)::int n FROM costi_aziendali WHERE id_tenant = $1 AND ricavi > 0'))[0];
  v('ricavi in tutti e due gli anni', ricavi.n === 2, ricavi);
  const prezzi = (await q('SELECT count(*) FILTER (WHERE prezzo IS NOT NULL)::int p, count(*) FILTER (WHERE costo_reale IS NOT NULL)::int r FROM stime_costi WHERE id_tenant = $1'))[0];
  v('stime: 2 con il prezzo, 1 con il costo reale', prezzi.p === 2 && prezzi.r === 1, prezzi);

  const b = await giro(2);
  v('secondo giro: stessi conteggi', JSON.stringify(b.e.conteggi) === JSON.stringify(a.e.conteggi), b.e.conteggi);
  v('secondo giro: stessa impronta (registrazioni, rifornimenti, letture, scadenze aperte)', b.impronta === a.impronta, [a.impronta.slice(0, 200), b.impronta.slice(0, 200)]);

  await svuota();
  const fine = await riepilogoDati(T);
  v('alla fine il tenant finto è vuoto', somma(fine.dati) + somma(fine.configurazione) === 0, fine);
  console.log(`\n${ok}/${ok + ko} ${ko ? 'KO' : 'tutto ok'} — durate ${a.e.durataMs} e ${b.e.durataMs} ms`);
  await sequelize.close();
  process.exit(0);
})().catch(e => { console.log('ERRORE', e.stack); process.exit(1); });
