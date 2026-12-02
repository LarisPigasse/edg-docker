// Dalle analisi: coppie (tolta, vince) — la classe tolta perché una successiva la sostituisce
const { extendTailwindMerge } = require('tailwind-merge');
const twMerge = extendTailwindMerge(require('./config.js'));
const r = require('./rapporto.json');
const classi = s => s.split(/\s+/).filter(Boolean);
const coppie = new Map();
const aggiungi = (d, k, dove) => { const key = d + ' -> ' + k; const e = coppie.get(key) ?? { tolta: d, vince: k, dove: new Set() }; e.dove.add(dove); coppie.set(key, e); };
for (const c of r.casiA) {
  const cl = classi(c.unione);
  for (const d of c.tolte) {
    const i = cl.lastIndexOf(d);
    for (const k of cl.slice(i + 1)) if (k !== d && twMerge(d + ' ' + k) === k) aggiungi(d, k, c.dove);
  }
}
for (const c of r.casiB) {
  const p = classi(c.passate);
  for (const d of c.tolte) for (const k of p) if (twMerge(d + ' ' + k) === k) aggiungi(d, k, c.dove + ' (passata a ' + c.componente.split(' ')[0] + ')');
}
const out = [...coppie.values()].map(e => ({ tolta: e.tolta, vince: e.vince, dove: [...e.dove] }));
console.log(JSON.stringify(out));
