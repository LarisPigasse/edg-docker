// Fase 5 (ADR117): il generatore della demo per QUALSIASI settore, su un tenant FINTO (2147480002),
// mai sul Tenant Demo. Nel container vigilo-service, DOPO la ricostruzione:
//   node /tmp/prove-5.js agricoltura      (o trasporto, edilizia, logistica…)
// Le attese escono dalla definizione del settore: conteggi, stati alla fine, mezzi fermi, contatori
// per unità, stagione dei mezzi a ore, stessa impronta in due giri. Alla fine lo lascia vuoto.
const D = '/app/dist';
const { sequelize } = require(`${D}/config/database`);
const { eliminaDatiTenant, riepilogoDati } = require(`${D}/domini/piattaforma/piattaforma.service`);
const avvio = require(`${D}/domini/avvio/avvio.service`);
const { generaDemo } = require(`${D}/domini/demo/generatore`);
const { settoreDemo } = require(`${D}/domini/demo/settori`);
const { capacitaDi } = require(`${D}/core/middleware/permessi`);
const { oggiInItalia } = require(`${D}/core/utils/oggi`);

const SETTORE = process.argv[2] || 'trasporto';
const d = settoreDemo(SETTORE);
if (!d) { console.log('settore sconosciuto:', SETTORE); process.exit(1); }
const T = 2147480002;
const OGGI = oggiInItalia();
let ok = 0, ko = 0;
const v = (n, c, x) => { c ? ok++ : ko++; console.log(`${c ? 'OK ' : 'KO '} ${n}${!c && x !== undefined ? ' -> ' + JSON.stringify(x).slice(0, 600) : ''}`); };
const ctxDi = (idTenant, id, email, permessi) => ({
  idTenant, oggi: OGGI, capacita: capacitaDi(permessi),
  utente: { id, email, role: 'cliente', tenantId: idTenant, roleId: 0, permissions: permessi, systemTenant: idTenant === 1 },
});
const ROOT = ctxDi(1, 1, 'root.prova@expressdeliverygroup.com', ['*']);
const ADMIN = ctxDi(T, 900501, 'prova.5@esempio.it', ['vigilo.*']);
const somma = r => r.reduce((a, x) => a + x.righe, 0);
const q = async (sql, bind = [T]) => (await sequelize.query(sql, { bind, type: 'SELECT' }));
const nomeDi = k => d.soggetti.find(s => s.k === k)?.nome;

async function svuota() {
  const rp = await riepilogoDati(T);
  if (somma(rp.dati) + somma(rp.configurazione) > 0) await eliminaDatiTenant(ROOT, T, 'tutto');
}
async function giro(n) {
  await svuota();
  const modelli = [...d.modelli];
  const p = await avvio.proposta(ADMIN, modelli);
  const scelta = { modelli, categorie: p.categorie.map(c => c.lib.chiave), controlli: p.controlli.map(c => c.lib.chiave) };
  const av = await avvio.avvia(ADMIN, scelta);
  v(`giro ${n}: avvio ${modelli.join('+')} (${av.categorieCreate} categorie, ${av.controlliCreati} controlli)`, av.categorieCreate > 0 && av.controlliCreati > 0, av);
  const e = await generaDemo({ idTenant: T, nomeTenant: `Prova demo 5 ${d.nome}`, definizione: d, admin: { id: 900501, email: 'prova.5@esempio.it' }, addetto: null });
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
  console.log('oggi', OGGI, '— settore', d.nome);
  const a = await giro(1);
  const c = a.e.conteggi;
  const conUso = d.soggetti.filter(s => s.uso);
  v(`soggetti ${d.soggetti.length + 1} (definizione + azienda)`, c.soggetti === d.soggetti.length + 1, c);
  v(`fornitori ${d.fornitori.length + 1} (+ distributore)`, c.fornitori === d.fornitori.length + 1, c);
  v(`letture: ${conUso.length} mezzi con un contatore, una al mese`, c.letture >= conUso.length * 16 && c.letture <= conUso.length * 18, c);
  v(`assegnazioni ${d.assegnazioni.length}`, c.assegnazioni === d.assegnazioni.length, c);
  v('storico: almeno 32 registrazioni; esiti negativi e rinvii se previsti', c.registrazioni >= 32 && (c['esiti negativi'] ?? 0) <= 1 && (c.rinvii ?? 0) <= 1, c);
  v(`scadenze manuali ${d.manuali.length}, date nel futuro, stati voluti ${Object.keys(d.stati).length}`, (c['scadenze aggiunte'] ?? 0) + (c['scadenze già presenti'] ?? 0) === d.manuali.length && c['date nel futuro'] > 0 && c['stati voluti'] === Object.keys(d.stati).length, c);
  v(`guasti: ${d.guastiRiparati.length} riparati e ${d.guastiAperti.length} aperti`, c['guasti riparati'] === d.guastiRiparati.length && c['guasti aperti'] === d.guastiAperti.length, c);
  v('rifornimenti: almeno 64', c.rifornimenti >= 64, c);
  v(`costi di ${d.costi.length} anni, ${d.stime.length} stime, ${d.documenti.length} documenti`, c['anni dei costi'] === d.costi.length && c.stime === d.stime.length && c.documenti === d.documenti.length, c);
  v('senza addetto: nessuna segnalazione né collegamento', !c.segnalazioni && !c['account collegati'], c);

  const fasce = (await q(`SELECT
      count(*) FILTER (WHERE scade_il < '${OGGI}')::int passate,
      count(*) FILTER (WHERE scade_il > '${OGGI}' AND scade_il <= ('${OGGI}'::date + 8))::int entro8,
      count(*) FILTER (WHERE scade_il > ('${OGGI}'::date + 8) AND scade_il <= ('${OGGI}'::date + 32))::int entro32
    FROM scadenze WHERE id_tenant = $1 AND chiusa_il IS NULL AND scade_il IS NOT NULL`))[0];
  v('alla fine: almeno 6 passate (scadute o in tolleranza), 2 entro 8 giorni, 2 entro 32', fasce.passate >= 6 && fasce.entro8 >= 2 && fasce.entro32 >= 2, fasce);
  const daFermare = d.guastiAperti.filter(g => g.bloccaUso).map(g => nomeDi(g.k));
  const fermi = await q("SELECT nome FROM soggetti WHERE id_tenant = $1 AND stato = 'fermo' ORDER BY nome");
  v(`fermi per un guasto che blocca l’uso: ${daFermare.join(', ') || 'nessuno'}`, JSON.stringify(fermi.map(x => x.nome)) === JSON.stringify([...daFermare].sort()), fermi);

  // contatori: ogni mezzo con uso ha il contatore della sua unità, con letture crescenti fino a oggi
  const cont = await q("SELECT s.nome, k.unita, count(l.*)::int n, min(l.valore)::numeric a, max(l.valore)::numeric b, max(l.letto_il) u FROM contatori k JOIN soggetti s ON s.id_soggetto = k.id_soggetto LEFT JOIN letture l ON l.id_contatore = k.id_contatore WHERE k.id_tenant = $1 GROUP BY s.nome, k.unita");
  const attesi = conUso.map(s => `${s.nome}|${s.uso.unita}`).sort();
  const conLetture = cont.filter(x => x.n > 0).map(x => `${x.nome}|${x.unita}`).sort();
  v(`contatori con letture: ${conUso.filter(s => s.uso.unita === 'ore').length} a ore, ${conUso.filter(s => s.uso.unita === 'km').length} a km`, JSON.stringify(conLetture) === JSON.stringify(attesi), { attesi, conLetture });
  const sbagliati = cont.filter(x => x.n > 0 && !(Number(x.b) > Number(x.a) && x.u <= OGGI));
  v('letture crescenti e mai dopo oggi', sbagliati.length === 0, sbagliati);

  // stagione: chi lavora a ore con la stagione e fa rifornimento consuma, al mese, più del doppio
  // nei mesi di punta (peso massimo) che in quelli di calma (peso minimo). Vale per ogni stagione.
  const stagionali = conUso.filter(s => s.uso.unita === 'ore' && s.uso.stagione && d.rifornimenti[s.k]);
  for (const s of stagionali) {
    const pesi = s.uso.stagione, max = Math.max(...pesi), min = Math.min(...pesi);
    const punta = pesi.map((p, i) => (p === max ? i + 1 : 0)).filter(Boolean);
    const calma = pesi.map((p, i) => (p === min ? i + 1 : 0)).filter(Boolean);
    const st = (await q(`SELECT
        coalesce(sum(r.litri) FILTER (WHERE extract(month FROM r.fatto_il) = ANY($3)), 0)::numeric punta,
        coalesce(sum(r.litri) FILTER (WHERE extract(month FROM r.fatto_il) = ANY($4)), 0)::numeric calma
      FROM rifornimenti r JOIN soggetti s ON s.id_soggetto = r.id_soggetto
      WHERE r.id_tenant = $1 AND r.voce = 'carburante' AND s.nome = $2`, [T, s.nome, punta, calma]))[0];
    const alMese = { punta: Number(st.punta) / punta.length, calma: Number(st.calma) / calma.length };
    v(`stagione di ${s.nome}: litri al mese nella punta > 2 × nella calma`, alMese.punta > 2 * alMese.calma, { ...alMese, mesiPunta: punta.join(','), mesiCalma: calma.join(',') });
  }

  const possesso = (await q('SELECT count(*)::int n FROM soggetti WHERE id_tenant = $1 AND possesso IS NOT NULL'))[0];
  const conPossesso = d.soggetti.filter(s => s.possesso).length;
  v(`costo di possesso su ${conPossesso} soggetti`, possesso.n === conPossesso, possesso);
  const pdf = (await q("SELECT count(*)::int n, min(dimensione)::int d FROM allegati WHERE id_tenant = $1 AND entita = 'registrazione' AND tipo_mime = 'application/pdf'"))[0];
  v(`${d.documenti.length} PDF sulle registrazioni`, pdf.n === d.documenti.length && pdf.d > 256, pdf);
  const ricavi = (await q('SELECT count(*)::int n FROM costi_aziendali WHERE id_tenant = $1 AND ricavi > 0'))[0];
  v('ricavi negli anni che li hanno', ricavi.n === d.costi.filter(x => x.ricavi > 0).length, ricavi);
  const prezzi = (await q('SELECT count(*) FILTER (WHERE prezzo IS NOT NULL)::int p, count(*) FILTER (WHERE costo_reale IS NOT NULL)::int r FROM stime_costi WHERE id_tenant = $1'))[0];
  v('stime: prezzi e costi reali come da definizione', prezzi.p === d.stime.filter(x => x.prezzo != null).length && prezzi.r === d.stime.filter(x => x.reale != null).length, prezzi);

  const b = await giro(2);
  v('secondo giro: stessi conteggi', JSON.stringify(b.e.conteggi) === JSON.stringify(a.e.conteggi), b.e.conteggi);
  v('secondo giro: stessa impronta (registrazioni, rifornimenti, letture, scadenze aperte)', b.impronta === a.impronta, [a.impronta.slice(0, 200), b.impronta.slice(0, 200)]);

  await svuota();
  const fine = await riepilogoDati(T);
  v('alla fine il tenant finto è vuoto', somma(fine.dati) + somma(fine.configurazione) === 0, fine);
  console.log(`\n${d.nome}: ${ok}/${ok + ko} ${ko ? 'KO' : 'tutto ok'} — durate ${a.e.durataMs} e ${b.e.durataMs} ms`);
  await sequelize.close();
  process.exit(0);
})().catch(e => { console.log('ERRORE', e.stack); process.exit(1); });
