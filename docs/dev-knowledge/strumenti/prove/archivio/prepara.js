// Archivio dei log (ADR137): prepara gli eventi di prova. Nel container
// LOG-SERVICE, DOPO la ricostruzione di log-service e auth-service.
// Tenant finto 2147483001 (non esiste in auth: vale il predefinito, 512 giorni):
//   48 eventi a novembre 2024 e 16 a dicembre 2024 (da archiviare),
//   2 eventi di adesso (devono restare). Poi si lancia prove.js nel container auth-service.
// Con PULISCI=1 toglie gli eventi e gli archivi di prova rimasti.
const mongoose = require('/app/node_modules/mongoose');
const fs = require('fs');
const E = process.env;
const T = 2147483001;

(async () => {
  await mongoose.connect(E.MONGODB_URI);
  const log = mongoose.connection.db.collection('azionelogs');
  await log.deleteMany({ 'origine.dettagli.tenantId': T });
  fs.rmSync(`/app/archivio/${T}`, { recursive: true, force: true });
  if (E.PULISCI === '1') {
    console.log('pulito: eventi e archivi del tenant', T);
    return mongoose.disconnect();
  }
  const ev = (quando, i) => ({
    timestamp: quando,
    categoria: 'DATA',
    sottoCategoria: 'prova.archivio',
    criticita: 'info',
    origine: { tipo: 'utente', id: '9', dettagli: { email: 'prova.archivio@example.com', tenantId: T } },
    azione: { tipo: 'custom', entita: 'prova', idEntita: 'prova.archivio', operazione: `Evento di prova ${i}`, dettagli: { i } },
    risultato: { esito: 'successo', messaggio: `Evento di prova ${i}` },
    contesto: { ambiente: 'development' },
    tags: ['prova'],
  });
  const vecchi = [];
  for (let i = 0; i < 48; i++) vecchi.push(ev(new Date(Date.UTC(2024, 10, 1 + (i % 28), 10, i)), i));
  for (let i = 0; i < 16; i++) vecchi.push(ev(new Date(Date.UTC(2024, 11, 1 + i, 9, i)), 100 + i));
  await log.insertMany(vecchi);
  await log.insertMany([ev(new Date(), 900), ev(new Date(), 901)]);
  console.log('inseriti:', await log.countDocuments({ 'origine.dettagli.tenantId': T }), '(64 vecchi + 2 di adesso)');
  await mongoose.disconnect();
})().catch(async e => {
  console.log('ERRORE', e.message);
  process.exit(1);
});
