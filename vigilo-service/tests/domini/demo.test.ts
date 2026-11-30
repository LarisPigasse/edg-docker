// Demo dei settori (fase 4, ADR117): numeri ripetibili, calendario relativo a oggi,
// pianificazione, definizione Autotrasporto coerente con la libreria, PDF di prova
import fs from 'fs';
import path from 'path';
import { LIBRERIA } from '../../src/libreria';
import { creaCalendario, curvaUso, pesiStagione, quandoUso, usoAl } from '../../src/domini/demo/calendario';
import { creaCasuale, semeDi } from '../../src/domini/demo/casuale';
import { pdfDiProva } from '../../src/domini/demo/documenti';
import { pianoLetture, pianoRifornimenti } from '../../src/domini/demo/pianifica';
import { SETTORI_DEMO } from '../../src/domini/demo/settori';
import { autotrasporto } from '../../src/domini/demo/settori/autotrasporto';

const OGGI = '2026-11-26';

describe('numeri casuali ripetibili', () => {
  test('stesso seme, stessa sequenza; semi diversi, sequenze diverse', () => {
    const a = creaCasuale(1103), b = creaCasuale(1103), c = creaCasuale(1104);
    const sa = Array.from({ length: 16 }, () => a.numero());
    expect(Array.from({ length: 16 }, () => b.numero())).toEqual(sa);
    expect(Array.from({ length: 16 }, () => c.numero())).not.toEqual(sa);
  });
  test('il seme di una voce dipende solo dalla voce', () => {
    expect(semeDi(1103, 'sway1|Tagliando')).toBe(semeDi(1103, 'sway1|Tagliando'));
    expect(semeDi(1103, 'sway1|Tagliando')).not.toBe(semeDi(1103, 'sway2|Tagliando'));
    expect(semeDi(1103, 'sway1|Tagliando')).not.toBe(semeDi(1104, 'sway1|Tagliando'));
  });
  test('tra, circa e scegli restano nei limiti', () => {
    const r = creaCasuale(7);
    for (let i = 0; i < 256; i++) {
      const t = r.tra(-12, 3);
      expect(t).toBeGreaterThanOrEqual(-12);
      expect(t).toBeLessThanOrEqual(3);
      const x = r.circa(1000, 0.16);
      expect(x).toBeGreaterThanOrEqual(840);
      expect(x).toBeLessThanOrEqual(1160);
      expect(['a', 'b']).toContain(r.scegli(['a', 'b']));
    }
  });
});

describe('calendario della demo', () => {
  const c = creaCalendario(OGGI, 16);
  test('inizio al primo del mese di 16 mesi fa; frazioni dentro il periodo', () => {
    expect(c.inizio).toBe('2025-07-01');
    expect(c.frazione(0)).toBe(c.inizio);
    expect(c.frazione(1)).toBe(OGGI);
    expect(c.frazione(2)).toBe(OGGI);
    expect(c.daOggi(-1)).toBe('2026-11-25');
  });
  test('annoFa rispetta i mesi corti e i bisestili; mesi rispetta la fine del mese', () => {
    expect(c.annoFa(2, 2, 29)).toBe('2024-02-29');
    expect(c.annoFa(1, 2, 29)).toBe('2025-02-28');
    expect(c.mesi('2026-01-31', 1)).toBe('2026-02-28');
  });
  test('i km crescono, si interpolano e la soglia si trova', () => {
    const curva = curvaUso(c, creaCasuale(1), 100000, 10000);
    for (let i = 1; i < curva.length; i++) expect(curva[i][1]).toBeGreaterThan(curva[i - 1][1]);
    expect(curva[0][0]).toBe('2025-06-01');
    expect(curva[curva.length - 1][0] > OGGI).toBe(true);
    const meta = usoAl(curva, '2026-01-15');
    expect(meta).toBeGreaterThan(usoAl(curva, '2026-01-01'));
    const g = quandoUso(c, curva, meta);
    expect(g).not.toBeNull();
    expect(usoAl(curva, g!)).toBeGreaterThanOrEqual(meta);
  });
});

describe('pianificazione', () => {
  const c = creaCalendario(OGGI, 16);
  const curva = curvaUso(c, creaCasuale(2), 245000, 10500);
  test('una lettura al mese, mai dopo oggi, valori crescenti', () => {
    const l = pianoLetture(c, creaCasuale(3), curva);
    expect(l.length).toBe(17);
    for (let i = 1; i < l.length; i++) expect(l[i].valore).toBeGreaterThanOrEqual(l[i - 1].valore);
    expect(l.every(x => x.lettoIl >= c.inizio && x.lettoIl <= OGGI)).toBe(true);
  });
  test('rifornimenti ripetibili, nel periodo, ordinati; gli ultimi due pieni all’addetto solo se suoi', () => {
    const p = autotrasporto.rifornimenti.sway1;
    const a = pianoRifornimenti(c, creaCasuale(4), p, { unita: 'km', curva }, false);
    expect(pianoRifornimenti(c, creaCasuale(4), p, { unita: 'km', curva }, false)).toEqual(a);
    expect(a.every(x => x.fattoIl >= c.inizio && x.fattoIl <= OGGI)).toBe(true);
    expect(a.map(x => x.fattoIl)).toEqual([...a.map(x => x.fattoIl)].sort());
    const voci = new Set(a.map(x => x.voce));
    expect([...voci].sort()).toEqual(['adblue', 'carburante', 'pedaggi']);
    expect(a.some(x => x.addetto)).toBe(false);
    const suoi = pianoRifornimenti(c, creaCasuale(4), p, { unita: 'km', curva }, true);
    const pieni = suoi.filter(x => x.voce === 'carburante');
    expect(pieni.slice(-2).every(x => x.addetto)).toBe(true);
    expect(suoi.filter(x => x.addetto)).toHaveLength(2);
  });
  test('stagione: pesi a media 1; un mezzo a ore lavora e fa il pieno soprattutto d’estate', () => {
    const pesi = pesiStagione([1, 1, 2, 4, 8, 8, 8, 8, 4, 2, 1, 1]);
    expect(pesi.reduce((a, b) => a + b, 0)).toBeCloseTo(12);
    expect(pesiStagione(undefined)).toEqual(Array(12).fill(1));
    const ore = curvaUso(c, creaCasuale(6), 2048, 64, [1, 1, 2, 4, 8, 8, 8, 8, 4, 2, 1, 1]);
    const delta = (a: string, b: string) => usoAl(ore, b) - usoAl(ore, a);
    expect(delta('2026-07-01', '2026-08-01')).toBeGreaterThan(4 * delta('2026-01-01', '2026-02-01'));
    const pieni = pianoRifornimenti(c, creaCasuale(7), { consumo: 12, pieno: 128, prezzo: 1.32 }, { unita: 'ore', curva: ore }, false).filter(x => x.voce === 'carburante');
    const estate = pieni.filter(x => /-0[5-8]-/.test(x.fattoIl)).length;
    const inverno = pieni.filter(x => /-(0[1-2]|1[1-2])-/.test(x.fattoIl)).length;
    expect(estate).toBeGreaterThan(2 * inverno);
    const litri = pieni.reduce((a, x) => a + (x.litri ?? 0), 0);
    const attese = (usoAl(ore, OGGI) - usoAl(ore, c.inizio)) * 12;
    expect(litri / attese).toBeGreaterThan(0.84);
    expect(litri / attese).toBeLessThan(1.16);
  });
  test('i semirimorchi hanno solo i lavaggi', () => {
    const l = pianoRifornimenti(c, creaCasuale(5), autotrasporto.rifornimenti.schmitz, null, false);
    expect(l.length).toBeGreaterThan(0);
    expect(l.every(x => x.voce === 'altro')).toBe(true);
  });
});

describe.each(Object.values(SETTORI_DEMO).map(d => [d.nome, d] as const))('definizione %s', (_nome, d) => {
  const c = creaCalendario(OGGI, 16);
  const chiavi = new Set(['azienda', ...d.soggetti.map(s => s.k)]);
  const tipoDi = (k: string) => (k === 'azienda' ? 'azienda' : d.soggetti.find(s => s.k === k)!.tipo);

  test('registrata con la chiave del suo modello; modelli della libreria', () => {
    expect(SETTORI_DEMO[d.chiave]).toBe(d);
    expect(d.modelli).toContain(d.chiave);
    expect(LIBRERIA.modelli.map(m => m.chiave)).toEqual(expect.arrayContaining([...d.modelli]));
  });
  test('mezzi con uso: unità coerente con i contatori della categoria', () => {
    for (const s of d.soggetti.filter(x => x.uso)) {
      const voce = LIBRERIA.categorie.find(k => k.nome === s.categoria && k.tipoSoggetto === s.tipo)!;
      expect({ s: s.k, ok: (voce.contatori ?? []).includes(s.uso!.unita) }).toEqual({ s: s.k, ok: true });
    }
  });

  test('ogni categoria esiste nella libreria per quel tipo e in uno dei modelli della demo', () => {
    const tutte = [...d.soggetti.map(s => [s.categoria, s.tipo] as const), [d.azienda.categoria, 'azienda'] as const];
    for (const [nome, tipo] of tutte) {
      const voce = LIBRERIA.categorie.find(k => k.nome === nome && k.tipoSoggetto === tipo);
      expect({ nome, trovata: !!voce }).toEqual({ nome, trovata: true });
      expect(d.modelli.some(m => (voce!.modelli as Record<string, boolean | undefined>)[m] !== undefined)).toBe(true);
    }
  });

  test('ogni controllo nominato esiste per il tipo del soggetto', () => {
    const coppie: [string, string][] = [
      ...d.manuali.map(([k, n]) => [k, n] as [string, string]),
      ...[...Object.keys(d.stati), ...d.lascia, ...d.documenti].map(x => x.split('|') as [string, string]),
      ...d.segnalazioni.map(([k, n]) => [k, n] as [string, string]),
    ];
    for (const [k, nome] of coppie) {
      expect({ k, esiste: chiavi.has(k) }).toEqual({ k, esiste: true });
      const ok = LIBRERIA.controlli.some(x => x.nome === nome && x.tipoSoggetto === tipoDi(k));
      expect({ k, nome, ok }).toEqual({ k, nome, ok: true });
    }
    for (const nome of Object.keys(d.futuro)) expect({ nome, ok: LIBRERIA.controlli.some(x => x.nome === nome) }).toEqual({ nome, ok: true });
  });

  test('ogni chiave citata è un soggetto della demo', () => {
    const citate = [
      ...d.soggetti.flatMap(s => (s.sede ? [s.sede] : [])),
      ...d.assegnazioni.flatMap(([p, m]) => [p, m]),
      ...Object.keys(d.rifornimenti),
      ...d.guastiRiparati.map(g => g.k),
      ...d.guastiAperti.map(g => g.k),
      ...(d.meccanico ? [d.meccanico] : []),
    ];
    for (const k of citate) expect({ k, esiste: chiavi.has(k) }).toEqual({ k, esiste: true });
    expect(d.soggetti.filter(s => s.addetto)).toHaveLength(1);
    const fornitori = new Set([...d.fornitori.map(f => f.k), d.distributore.k]);
    for (const g of d.guastiRiparati) if (g.fornitore) expect(fornitori.has(g.fornitore)).toBe(true);
  });

  test('alla fine: scadute, entro 8 ed entro 32 giorni; le storie partono prima di oggi', () => {
    const scarti = Object.values(d.stati).map(f => {
      const g = f(c, creaCasuale(1));
      return Math.round((Date.parse(`${g}T00:00:00Z`) - Date.parse(`${OGGI}T00:00:00Z`)) / 864e5);
    });
    expect(scarti.filter(n => n < 0).length).toBeGreaterThanOrEqual(4);
    expect(scarti.filter(n => n > 0 && n <= 8).length).toBeGreaterThanOrEqual(2);
    expect(scarti.filter(n => n > 8 && n <= 32).length).toBeGreaterThanOrEqual(2);
    const r = creaCasuale(9);
    for (const s of [...d.soggetti, { k: 'azienda' as const, tipo: 'azienda' as const }])
      for (const ctrl of LIBRERIA.controlli.filter(x => x.tipoSoggetto === s.tipo)) {
        const p = d.piano(s, ctrl.nome, c, r);
        if (p.storia) expect({ s: s.k, ctrl: ctrl.nome, prima: p.storia < OGGI }).toEqual({ s: s.k, ctrl: ctrl.nome, prima: true });
      }
    for (const f of Object.values(d.futuro)) expect(f(c, r) > OGGI).toBe(true);
  });
});

test('nessuna data fissa nei file dei settori', () => {
  const dir = path.join(__dirname, '../../src/domini/demo/settori');
  for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.ts')))
    expect({ f, date: fs.readFileSync(path.join(dir, f), 'utf8').match(/\d{4}-\d{2}-\d{2}/g) }).toEqual({ f, date: null });
});

describe('PDF di prova', () => {
  test('intestazione, fine e tabella dei riferimenti giuste', () => {
    const pdf = pdfDiProva(['Fattura di prova', 'Importo 1.250 € — saldo (pagato)']);
    const s = pdf.toString('latin1');
    expect(s.startsWith('%PDF-1.4')).toBe(true);
    expect(s.trimEnd().endsWith('%%EOF')).toBe(true);
    const xref = Number(s.match(/startxref\n(\d+)/)![1]);
    expect(s.slice(xref, xref + 4)).toBe('xref');
    const offset = s.slice(xref).match(/(\d{10}) 00000 n/g)!.map(x => Number(x.slice(0, 10)));
    offset.forEach((o, i) => expect(s.slice(o, o + `${i + 1} 0 obj`.length)).toBe(`${i + 1} 0 obj`));
    expect(s).toContain('\\200');
    expect(s).toContain('\\(pagato\\)');
  });
});

describe('comando e email della demo (regole pure)', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { accountDellaDemo, emailRiaccese, settoriDemo } = require('../../src/domini/demo/regole');
  test('admin = chi configura, addetto = vigilo.own senza configurazione; nessuno se mancano', () => {
    const a = (id: number, permissions: string[]) => ({ id, email: `a${id}@esempio.it`, nome: `A${id}`, permissions });
    expect(accountDellaDemo([a(10, ['vigilo.read', 'vigilo.write']), a(4, ['vigilo.own']), a(9, ['vigilo.*'])])).toEqual({
      admin: { id: 9, email: 'a9@esempio.it' },
      addetto: { id: 4, email: 'a4@esempio.it' },
    });
    expect(accountDellaDemo([a(1, ['vigilo.config', 'vigilo.own'])])).toEqual({ admin: { id: 1, email: 'a1@esempio.it' }, addetto: null });
    expect(accountDellaDemo([a(2, ['vigilo.read'])])).toEqual({ admin: null, addetto: null });
  });
  test('settori: la base esclusa, disponibile solo chi ha una definizione', () => {
    const s = settoriDemo() as { chiave: string; disponibile: boolean }[];
    expect(s.map(x => x.chiave)).not.toContain('base');
    for (const x of s) expect({ k: x.chiave, d: x.disponibile }).toEqual({ k: x.chiave, d: x.chiave in SETTORI_DEMO });
    expect(s.filter(x => x.disponibile).map(x => x.chiave)).toEqual(expect.arrayContaining(['trasporto', 'agricoltura', 'edilizia', 'logistica']));
  });
  test('email riaccese solo prima della scadenza', () => {
    const adesso = new Date('2026-11-26T12:00:00Z');
    expect(emailRiaccese(null, adesso)).toBe(false);
    expect(emailRiaccese({ emailFino: null }, adesso)).toBe(false);
    expect(emailRiaccese({ emailFino: '2026-11-26T13:00:00Z' }, adesso)).toBe(true);
    expect(emailRiaccese({ emailFino: '2026-11-26T11:59:59Z' }, adesso)).toBe(false);
  });
});
