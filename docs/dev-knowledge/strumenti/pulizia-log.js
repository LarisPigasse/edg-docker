// pulizia-log.js — svuota i log dell'ambiente LOCALE (ADR137, punto a)
//
// Nel container log-service, con comando.sh:
//   bash comando.sh pulizia-log.js [VAR=valore ...] > cmd.txt   → exec-in-container log-service
// Senza ESEGUI=1 è solo un'anteprima: conta che cosa si toglierebbe, per tenant
// e categoria, e non tocca niente.
//   TENANT=2           solo i log del tenant 2
//   PIATTAFORMA=1      solo i log senza tenant (piattaforma, processi)
//   PRIMA_DEL=2026-12-01  solo quelli prima di quel giorno (escluso)
//   CATEGORIA=SYSTEM   solo una categoria (AUTH, DATA, EMAIL, SYSTEM, AUDIT, SECURITY, USO)
//   ESEGUI=1           elimina davvero
// Senza filtri si toglie tutto. Si rifiuta se NODE_ENV non è "development":
// mai in produzione (lì varrà l'archiviazione mensile, ADR137).
const mongoose = require('/app/node_modules/mongoose');
const E = process.env;
const CATEGORIE = ['AUTH', 'DATA', 'EMAIL', 'SYSTEM', 'AUDIT', 'SECURITY', 'USO'];

(async () => {
  if (E.NODE_ENV !== 'development') {
    console.log(`Rifiutato: NODE_ENV è "${E.NODE_ENV}", questo script vale solo nell'ambiente locale (development).`);
    process.exit(1);
  }
  const filtro = {};
  const descrizione = [];
  if (E.TENANT && E.PIATTAFORMA) {
    console.log('TENANT e PIATTAFORMA insieme non hanno senso: scegline uno.');
    process.exit(1);
  }
  if (E.TENANT) {
    const t = Number(E.TENANT);
    if (!Number.isInteger(t) || t < 1) throw new Error(`TENANT non valido: ${E.TENANT}`);
    filtro['origine.dettagli.tenantId'] = t;
    descrizione.push(`tenant ${t}`);
  }
  if (E.PIATTAFORMA) {
    filtro['origine.dettagli.tenantId'] = { $exists: false };
    descrizione.push('senza tenant');
  }
  if (E.PRIMA_DEL) {
    const d = new Date(`${E.PRIMA_DEL}T00:00:00`);
    if (Number.isNaN(d.getTime())) throw new Error(`PRIMA_DEL non valido: ${E.PRIMA_DEL} (AAAA-MM-GG)`);
    filtro.timestamp = { $lt: d };
    descrizione.push(`prima del ${E.PRIMA_DEL}`);
  }
  if (E.CATEGORIA) {
    if (!CATEGORIE.includes(E.CATEGORIA)) throw new Error(`CATEGORIA non valida: ${E.CATEGORIA} (${CATEGORIE.join(', ')})`);
    filtro.categoria = E.CATEGORIA;
    descrizione.push(`categoria ${E.CATEGORIA}`);
  }

  await mongoose.connect(E.MONGODB_URI);
  const log = mongoose.connection.db.collection('azionelogs');
  const totale = await log.countDocuments({});
  const gruppi = await log
    .aggregate([{ $match: filtro }, { $group: { _id: { tenant: '$origine.dettagli.tenantId', categoria: '$categoria' }, n: { $sum: 1 } } }, { $sort: { '_id.tenant': 1, '_id.categoria': 1 } }])
    .toArray();
  const daTogliere = gruppi.reduce((a, g) => a + g.n, 0);
  console.log(`Log nel database: ${totale}. Filtro: ${descrizione.join(', ') || 'nessuno (tutto)'}.`);
  console.log(`Da togliere: ${daTogliere}`);
  for (const g of gruppi) console.log(`  tenant ${String(g._id.tenant ?? '—').padStart(10)}  ${String(g._id.categoria ?? '—').padEnd(8)}  ${String(g.n).padStart(8)}`);
  if (E.ESEGUI !== '1') {
    console.log('\nSolo anteprima: niente è stato eliminato. Per eliminare aggiungi ESEGUI=1.');
  } else {
    const r = await log.deleteMany(filtro);
    console.log(`\nEliminati: ${r.deletedCount}. Restano: ${await log.countDocuments({})}.`);
  }
  await mongoose.disconnect();
})().catch(async e => {
  console.log('ERRORE', e.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
