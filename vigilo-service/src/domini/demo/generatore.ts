// =============================================================================
// Demo — il generatore: esegue la definizione di un settore (fase 4, ADR117)
// =============================================================================
// Scrive la demo con le funzioni del servizio, come farebbe un cliente:
// stessi controlli (gli schemi delle rotte), stesse regole, scadenze e stati
// che nascono da soli. Lavora come demo.admin (e come l'addetto per le sue
// segnalazioni e i suoi pieni), in modo silenzioso: nessun evento di audit
// riga per riga (l'evento riassuntivo lo scrive chi lo chiama, fase 4c).
//
// Prerequisito: Vigilo avviato nel tenant con i modelli del settore, senza
// dati (chi lo chiama elimina e avvia). Gli errori di una singola voce non
// fermano la demo: finiscono in `problemi` (la prova dal vivo li vuole vuoti).
//
// Ordine: fornitori, soggetti, scadenze aggiunte, letture, assegnazioni,
// storico (con le date volute alla fine), guasti, segnalazioni dell'addetto,
// rifornimenti, costi aziendali, stime, documenti di prova.
// =============================================================================
import Joi from 'joi';
import type { Contesto } from '../../core/contesto';
import { capacitaDi } from '../../core/middleware/permessi';
import { PARAMETRI } from '../../core/parametri';
import { comeAccount } from '../../core/services/requestContext';
import { oggiInItalia } from '../../core/utils/oggi';
import { parti, type Giorno } from '../../regole';
import { salvaAllegato } from '../allegati/allegati.service';
import { nuovaLettura as schemaLettura } from '../contatori/contatore.routes';
import { nuovaLettura } from '../contatori/contatore.service';
import { creaFornitore } from '../fornitori/fornitore.service';
import { crea as schemaFornitore } from '../fornitori/fornitore.routes';
import { segnalaGuasto } from '../interventi/guasto.service';
import * as schemiInterventi from '../interventi/interventi.schemas';
import { Categoria, Contatore, Controllo, Scadenza } from '../modelli';
import { registraEsecuzione, registraRinvio, richiesteDi, type DatiEsecuzione } from '../registrazioni/registrazione.service';
import { nuovo as schemaRifornimento } from '../rifornimenti/rifornimenti.routes';
import { creaRifornimento } from '../rifornimenti/rifornimenti.service';
import { effettiveDi, predefinitiDi } from '../scadenze/ricalcolo.service';
import * as schemiScadenze from '../scadenze/scadenza.schemas';
import { creaScadenza, modificaScadenza } from '../scadenze/scadenza.service';
import { segnala } from '../segnalazioni/segnalazione.service';
import { collegaAccount } from '../soggetti/account.service';
import { crea as schemaAssegnazione } from '../soggetti/assegnazione.routes';
import { creaAssegnazione } from '../soggetti/assegnazione.service';
import * as schemiSoggetti from '../soggetti/soggetto.schemas';
import { creaSoggetto } from '../soggetti/soggetto.service';
import { salvaAnno } from '../stima/parametri.service';
import { corpoAnno, corpoPrezzo, corpoReale, corpoSalva } from '../stima/stima.routes';
import { registraPrezzo, registraReale, salvaStima } from '../stima/stime.service';
import { creaCalendario, curvaUso, quandoUso, usoAl, type Calendario, type CurvaUso } from './calendario';
import { creaCasuale, semeDi, type Casuale } from './casuale';
import { pdfDiProva } from './documenti';
import { pianoLetture, pianoRifornimenti } from './pianifica';
import type { DefinizioneSettore, Piano, VoceSoggetto } from './tipi';

export interface AccountDemo {
  id: number;
  email: string;
}

export interface RichiestaDemo {
  idTenant: number;
  /** Nome del tenant: è anche il nome del soggetto "azienda" */
  nomeTenant: string;
  definizione: DefinizioneSettore;
  /** Chi scrive la demo (vigilo.config) */
  admin: AccountDemo;
  /** L'addetto (vigilo.own): "Demo Utente" si collega a lui; senza, niente segnalazioni né pieni suoi */
  addetto?: AccountDemo | null;
  oggi?: Giorno;
  mesi?: number;
}

export interface EsitoDemo {
  settore: string;
  oggi: Giorno;
  inizio: Giorno;
  durataMs: number;
  conteggi: Record<string, number>;
  /** Voci non riuscite (al massimo 64): la demo va avanti senza */
  problemi: string[];
}

/** Il corpo validato come lo validerebbe la rotta (stesse opzioni del middleware) */
function valido<T>(schema: Joi.Schema, corpo: unknown): T {
  const { error, value } = schema.validate(corpo, { abortEarly: false, stripUnknown: true, convert: true });
  if (error) throw new Error(`dati non validi: ${error.details.map(d => `${d.path.join('.')} ${d.message}`).join('; ')}`);
  return value as T;
}

const contestoDemo = (idTenant: number, a: AccountDemo, permessi: string[], oggi: Giorno): Contesto => ({
  idTenant,
  utente: { id: a.id, email: a.email, role: 'cliente', tenantId: idTenant, roleId: 0, permissions: permessi, systemTenant: false },
  capacita: capacitaDi(permessi),
  oggi,
  silenzioso: true,
});

interface Creato {
  voce: VoceSoggetto | { k: 'azienda'; tipo: 'azienda'; nome: string };
  uuid: string;
  idSoggetto: number;
  /** I contatori del soggetto per unità (km, ore) */
  contatori: Partial<Record<'km' | 'ore', { id: number; uuid: string }>>;
}

/** La curva d'uso di un mezzo e il contatore su cui va */
interface CurvaDelMezzo {
  unita: 'km' | 'ore';
  curva: CurvaUso;
  idContatore: number;
  uuidContatore: string;
}

/** Genera la demo del settore nel tenant (Vigilo già avviato, vuoto). */
export async function generaDemo(rq: RichiestaDemo): Promise<EsitoDemo> {
  const t0 = Date.now();
  const def = rq.definizione;
  const oggi = rq.oggi ?? oggiInItalia();
  const c = creaCalendario(oggi, rq.mesi ?? PARAMETRI.demoMesi);
  // un seme per parte: cambiare una parte non sposta i numeri delle altre
  const caso = (n: number): Casuale => creaCasuale(def.seme * 16 + n);
  const [rUso, rStoria, rLetture, rRifornimenti, rDocumenti] = [1, 2, 3, 4, 5].map(caso);
  /** I numeri di una sola voce (una storia, un guasto): non dipendono dall'ordine delle altre */
  const casoDi = (voce: string): Casuale => creaCasuale(semeDi(def.seme, voce));
  const ctx = contestoDemo(rq.idTenant, rq.admin, ['vigilo.*'], oggi);
  const ctxAddetto = rq.addetto ? contestoDemo(rq.idTenant, rq.addetto, ['vigilo.own'], oggi) : null;
  const conteggi: Record<string, number> = {};
  const conta = (cosa: string, n = 1) => (conteggi[cosa] = (conteggi[cosa] ?? 0) + n);
  const problemi: string[] = [];
  const prova = async <T>(cosa: string, f: () => Promise<T>): Promise<T | null> => {
    try {
      return await f();
    } catch (e) {
      if (problemi.length < 64) problemi.push(`${cosa}: ${e instanceof Error ? e.message : String(e)}`);
      return null;
    }
  };
  const comeAdmin = <T>(f: () => Promise<T>) => comeAccount(rq.admin.id, f);

  await comeAdmin(async () => {
    // --- catalogo del tenant (dall'avvio) -----------------------------------------
    const categorie = new Map((await Categoria.findAll({ where: { idTenant: rq.idTenant } })).map(k => [k.nome, k.uuidCategoria]));
    const controlli = await Controllo.findAll({ where: { idTenant: rq.idTenant } });
    const controllo = (nome: string, tipo: string) => controlli.find(x => x.nome === nome && x.tipoSoggetto === tipo)?.uuidControllo ?? null;

    // --- fornitori ----------------------------------------------------------------
    const F: Record<string, string> = {};
    for (const f of [...def.fornitori, def.distributore])
      await prova(`fornitore ${f.nome}`, async () => {
        F[f.k] = (await creaFornitore(ctx, valido(schemaFornitore, { nome: f.nome, tipo: f.tipo, telefono: f.telefono ?? null, referente: f.referente ?? null, indirizzo: f.indirizzo ?? null, email: `info@${f.k}.example.it` }))).uuidFornitore;
        conta('fornitori');
      });

    // --- soggetti: sedi, azienda, persone, mezzi --------------------------------------
    const S: Record<string, Creato> = {};
    const crea = async (voce: Creato['voce'], corpo: Record<string, unknown>) => {
      const { soggetto } = await creaSoggetto(ctx, valido(schemiSoggetti.creaSoggetto, corpo));
      const contatori: Creato['contatori'] = {};
      for (const x of await Contatore.findAll({ where: { idSoggetto: soggetto.idSoggetto } })) contatori[x.unita] ??= { id: x.idContatore, uuid: x.uuidContatore };
      S[voce.k] = { voce, uuid: soggetto.uuidSoggetto, idSoggetto: soggetto.idSoggetto, contatori };
      conta('soggetti');
    };
    const categoria = (nome: string) => {
      const u = categorie.get(nome);
      if (!u) throw new Error(`categoria "${nome}" assente dopo l'avvio`);
      return u;
    };
    const corpoDi = (v: VoceSoggetto) => ({
      tipo: v.tipo,
      nome: v.nome,
      categoria: categoria(v.categoria),
      identificativo: v.identificativo ?? null,
      dati: v.dati?.(c) ?? {},
      sede: v.sede ? (S[v.sede]?.uuid ?? null) : null,
      ...(v.costoOrario !== undefined ? { costoOrario: v.costoOrario } : {}),
      ...(v.possesso ? { possesso: { ...v.possesso, dal: v.possesso.dal ? v.possesso.dal(c, rStoria) : null } } : {}),
    });
    for (const v of def.soggetti.filter(x => x.tipo === 'sede')) await prova(v.nome, () => crea(v, corpoDi(v)));
    await prova('azienda', () =>
      crea({ k: 'azienda', tipo: 'azienda', nome: rq.nomeTenant }, { tipo: 'azienda', nome: rq.nomeTenant, categoria: categoria(def.azienda.categoria), identificativo: def.azienda.identificativo, dati: def.azienda.dati })
    );
    for (const v of def.soggetti.filter(x => x.tipo !== 'sede')) await prova(v.nome, () => crea(v, corpoDi(v)));
    const addetto = def.soggetti.find(v => v.addetto);
    if (addetto && rq.addetto && S[addetto.k])
      await prova(`collegamento di ${addetto.nome}`, async () => {
        await collegaAccount(ctx, S[addetto.k].uuid, rq.addetto!.id);
        conta('account collegati');
      });

    // --- scadenze dei controlli non automatici --------------------------------------
    for (const [k, nome] of def.manuali)
      await prova(`scadenza ${k} ${nome}`, async () => {
        const s = S[k];
        const u = s && controllo(nome, s.voce.tipo);
        if (!u) throw new Error('soggetto o controllo assente');
        // se il controllo è automatico nella configurazione avviata, la scadenza c'è già
        const idControllo = controlli.find(x => x.uuidControllo === u)!.idControllo;
        if (await Scadenza.count({ where: { idTenant: rq.idTenant, idSoggetto: s.idSoggetto, idControllo, chiusaIl: null } })) {
          conta('scadenze già presenti');
          return;
        }
        await creaScadenza(ctx, valido(schemiScadenze.creaScadenza, { soggetto: s.uuid, controllo: u, scadeIl: null }));
        conta('scadenze aggiunte');
      });

    // --- uso (km o ore): curve e letture mensili ------------------------------------------
    const curve: Record<string, CurvaDelMezzo> = {};
    for (const v of def.soggetti) {
      if (!v.uso) continue;
      const curva = curvaUso(c, rUso, v.uso.iniziale, v.uso.mensile, v.uso.stagione);
      const contatore = S[v.k]?.contatori[v.uso.unita];
      if (!contatore) {
        if (S[v.k]) problemi.push(`${v.k}: nessun contatore in ${v.uso.unita}`);
        continue;
      }
      curve[v.k] = { unita: v.uso.unita, curva, idContatore: contatore.id, uuidContatore: contatore.uuid };
    }
    /** La curva del mezzo, solo se va sul contatore della scadenza */
    const curvaDella = (k: string, idContatore: number | null | undefined): CurvaUso | null =>
      idContatore != null && curve[k]?.idContatore === idContatore ? curve[k].curva : null;
    for (const [k, m] of Object.entries(curve)) {
      for (const l of pianoLetture(c, rLetture, m.curva))
        await prova(`lettura ${k} ${l.lettoIl}`, async () => {
          await nuovaLettura(ctx, m.uuidContatore, valido(schemaLettura, l));
          conta('letture');
        });
    }

    // --- assegnazioni -------------------------------------------------------------------
    for (const [p, m, dal, al] of def.assegnazioni)
      await prova(`assegnazione ${p} ${m}`, async () => {
        await creaAssegnazione(ctx, valido(schemaAssegnazione, { persona: S[p].uuid, soggetto: S[m].uuid, dal: c.frazione(dal), al: al !== undefined ? c.frazione(al) : null }));
        conta('assegnazioni');
      });

    // --- storico delle scadenze e date volute alla fine ------------------------------------
    const predefiniti = (await predefinitiDi([rq.idTenant])).get(rq.idTenant) ?? [];
    const ultima: Record<string, string> = {}; // 'soggetto|controllo' → uuid dell'ultima registrazione
    const fattura = (g: Giorno, r: Casuale) => `FT ${parti(g)[0]}/${String(r.tra(1, 2048)).padStart(4, '0')}`;
    const leggi = (uuid: string) =>
      Scadenza.findOne({ where: { uuidScadenza: uuid, idTenant: rq.idTenant }, include: [{ model: Controllo, as: 'controllo' }] });
    const modifica = (uuid: string, corpo: Record<string, unknown>) => modificaScadenza(ctx, uuid, valido(schemiScadenze.modificaScadenza, corpo));
    const meccanico = def.meccanico ? S[def.meccanico] : undefined;

    /** Il corpo di un'esecuzione secondo il piano e ciò che il controllo chiede */
    const corpo = (s: Creato, sc: Scadenza, p: Piano, g: Giorno, rs: Casuale, extra: Partial<DatiEsecuzione> = {}): DatiEsecuzione => {
      const r = richiesteDi(sc, effettiveDi(sc, sc.controllo, predefiniti));
      const conMano = r.manodopera !== 'nascosto';
      const b: DatiEsecuzione = { eseguitaIl: g, esito: 'positivo', note: null, ...extra };
      if (p.manodopera) {
        if (conMano) {
          b.esecuzione = 'interna';
          b.manodopera = p.manodopera.filter(([k]) => S[k]).map(([k, ore]) => ({ persona: S[k].uuid, ore }));
        }
      } else if (p.interno && conMano && meccanico && rs.vero(p.interno)) {
        b.esecuzione = 'interna';
        b.manodopera = [{ persona: meccanico.uuid, ore: rs.scegli([1.5, 2, 2.5]) }];
        b.importo = rs.circa(p.importo * 0.4);
      } else if (p.importo) {
        b.importo = rs.circa(p.importo);
        if (p.fornitore && F[p.fornitore]) b.fornitore = F[p.fornitore];
        if (conMano && b.fornitore) b.esecuzione = 'esterna';
        if (conMano && p.misto && meccanico && rs.vero(p.misto)) {
          b.esecuzione = 'entrambe';
          b.manodopera = [{ persona: meccanico.uuid, ore: 1 }];
        }
      }
      if (p.riferimento && b.importo) b.riferimento = fattura(g, rs);
      const curva = curvaDella(s.voce.k, sc.idContatore);
      if (curva && r.lettura !== 'nascosto') b.lettura = usoAl(curva, g);
      if (r.importo === 'obbligatorio' && b.importo == null) b.importo = rs.circa(p.importo || 64);
      if (r.fornitore === 'obbligatorio' && !b.fornitore) b.fornitore = F[p.fornitore ?? def.fornitori[0].k];
      if (r.riferimento === 'obbligatorio' && !b.riferimento) b.riferimento = fattura(g, rs);
      if (r.importo === 'nascosto') delete b.importo;
      if (r.fornitore === 'nascosto') delete b.fornitore;
      if (r.riferimento === 'nascosto') delete b.riferimento;
      return b;
    };

    /** Registra la serie di una scadenza fino a `limite`; restituisce la scadenza rimasta aperta */
    const storia = async (s: Creato, chiave: string, inizio: string, p: Piano, limite: Giorno, rs: Casuale): Promise<string | null> => {
      let uuid: string | null = inizio;
      let rinviata = false;
      let negativo = p.negativo;
      for (let giro = 0; giro < 64 && uuid; giro++) {
        const sc = await leggi(uuid);
        if (!sc) break;
        let scade = sc.scadeIl ?? null;
        const curva = curvaDella(s.voce.k, sc.idContatore);
        if (p.tagliando && sc.sogliaUso != null && curva) {
          const aUso = quandoUso(c, curva, sc.sogliaUso);
          if (aUso && (!scade || aUso < scade)) scade = aUso;
        }
        if (!scade || scade > limite) break;
        if (p.rinvio && !rinviata) {
          rinviata = true;
          await registraRinvio(ctx, uuid, valido(schemiScadenze.rinvio, { dataNuova: c.giorni(scade, 20), motivo: p.rinvio }));
          conta('rinvii');
          continue;
        }
        const g = c.primo(c.giorni(scade, rs.tra(-12, 3)), c.daOggi(-1));
        if (negativo) {
          const note = negativo;
          negativo = undefined;
          await registraEsecuzione(ctx, uuid, valido(schemiScadenze.esecuzione, corpo(s, sc, p, g, rs, { esito: 'negativo', dataNuova: c.giorni(g, 21), note })));
          conta('registrazioni');
          conta('esiti negativi');
          continue;
        }
        const e = await registraEsecuzione(ctx, uuid, valido(schemiScadenze.esecuzione, corpo(s, sc, p, g, rs)));
        conta('registrazioni');
        ultima[chiave] = e.registrazione.uuidRegistrazione;
        uuid = e.successiva?.uuidScadenza ?? null;
      }
      return uuid;
    };

    for (const s of Object.values(S)) {
      const aperte = await Scadenza.findAll({
        where: { idTenant: rq.idTenant, idSoggetto: s.idSoggetto, chiusaIl: null },
        include: [{ model: Controllo, as: 'controllo' }],
        order: [['idScadenza', 'ASC']],
      });
      for (const sc of aperte) {
        const nome = sc.controllo?.nome;
        if (!nome) continue;
        const chiave = `${s.voce.k}|${nome}`;
        if (def.lascia.includes(chiave)) continue;
        await prova(chiave, async () => {
          const rs = casoDi(chiave);
          const voluta = def.stati[chiave]?.(c, rs);
          if (def.futuro[nome] && !voluta) {
            await modifica(sc.uuidScadenza, { scadeIl: def.futuro[nome](c, rs) });
            conta('date nel futuro');
            return;
          }
          const p = def.piano(s.voce, nome, c, rs);
          const fine = voluta ? c.giorni(voluta, -1) : c.daOggi(-2);
          const curva = curvaDella(s.voce.k, sc.idContatore);
          let aperta: string | null = sc.uuidScadenza;
          if (p.tagliando && curva) {
            const prima = c.giorni(c.inizio, -rs.tra(10, 140));
            await modifica(sc.uuidScadenza, { scadeIl: c.mesi(prima, 12), sogliaUso: usoAl(curva, prima) + p.tagliando });
            aperta = await storia(s, chiave, sc.uuidScadenza, p, fine, rs);
          } else if (p.storia) {
            await modifica(sc.uuidScadenza, { scadeIl: p.storia });
            aperta = await storia(s, chiave, sc.uuidScadenza, p, fine, rs);
          }
          if (voluta && aperta) {
            await modifica(aperta, { scadeIl: voluta });
            conta('stati voluti');
          }
        });
      }
    }

    // --- guasti: riparati nel periodo e aperti oggi -------------------------------------------
    for (const gg of def.guastiRiparati)
      await prova(`guasto ${gg.titolo}`, async () => {
        const s = S[gg.k];
        const g = c.frazione(gg.quando);
        const rs = casoDi(`guasto|${gg.titolo}`);
        // un guasto nuovo non può avere la data già passata: nasce senza, poi la storia lo porta indietro
        const { uuid } = await segnalaGuasto(ctx, s.uuid, valido(schemiInterventi.guasto, { titolo: gg.titolo, descrizione: gg.descrizione, bloccaUso: false }));
        await modifica(uuid, { scadeIl: c.giorni(g, 3) });
        const sc = await leggi(uuid);
        const b: DatiEsecuzione = { eseguitaIl: c.primo(c.giorni(g, 2), c.daOggi(-1)), esito: 'positivo', importo: gg.importo, note: null };
        if (gg.fornitore && F[gg.fornitore]) {
          b.fornitore = F[gg.fornitore];
          b.riferimento = fattura(g, rs);
          b.esecuzione = gg.ore ? 'entrambe' : 'esterna';
        } else b.esecuzione = 'interna';
        if (gg.ore && meccanico) b.manodopera = [{ persona: meccanico.uuid, ore: gg.ore }];
        const curva = curvaDella(gg.k, sc?.idContatore);
        if (curva) b.lettura = usoAl(curva, b.eseguitaIl);
        await registraEsecuzione(ctx, uuid, valido(schemiScadenze.esecuzione, b));
        conta('guasti riparati');
      });
    for (const ga of def.guastiAperti)
      await prova(`guasto aperto ${ga.titolo}`, async () => {
        await segnalaGuasto(ctx, S[ga.k].uuid, valido(schemiInterventi.guasto, { titolo: ga.titolo, descrizione: ga.descrizione, bloccaUso: ga.bloccaUso, scadeIl: c.daOggi(ga.entroGiorni) }));
        conta('guasti aperti');
      });

    // --- segnalazioni dell'addetto (dal telefono, da confermare in ufficio) ----------------------
    if (ctxAddetto && rq.addetto)
      for (const [k, nome, giorni, note] of def.segnalazioni)
        await prova(`segnalazione ${k} ${nome}`, async () => {
          const s = S[k];
          const sc = (
            await Scadenza.findAll({ where: { idTenant: rq.idTenant, idSoggetto: s.idSoggetto, chiusaIl: null }, include: [{ model: Controllo, as: 'controllo' }] })
          ).find(x => x.controllo?.nome === nome);
          if (!sc) throw new Error('scadenza aperta assente');
          const eseguitaIl = c.daOggi(giorni);
          const curva = curvaDella(k, sc.idContatore);
          await comeAccount(rq.addetto!.id, () =>
            segnala(ctxAddetto, sc.uuidScadenza, valido(schemiScadenze.segnalazione, { eseguitaIl, lettura: curva ? usoAl(curva, eseguitaIl) : null, note }))
          );
          conta('segnalazioni');
        });

    // --- rifornimenti -----------------------------------------------------------------------
    const suoi = new Set(def.assegnazioni.filter(([p, , , al]) => p === addetto?.k && al === undefined).map(([, m]) => m));
    for (const [k, profilo] of Object.entries(def.rifornimenti)) {
      const s = S[k];
      if (!s) continue;
      const uso = curve[k] ? { unita: curve[k].unita, curva: curve[k].curva } : null;
      for (const riga of pianoRifornimenti(c, rRifornimenti, profilo, uso, !!ctxAddetto && suoi.has(k)))
        await prova(`rifornimento ${k} ${riga.fattoIl}`, async () => {
          const corpoRiga = valido(schemaRifornimento, {
            soggetto: s.uuid,
            voce: riga.voce,
            fattoIl: riga.fattoIl,
            litri: riga.litri ?? null,
            importo: riga.importo,
            // l'addetto non indica il fornitore (lo fa l'ufficio): il campo non c'è proprio
            ...(riga.addetto ? {} : { fornitore: riga.alDistributore ? (F[def.distributore.k] ?? null) : null }),
            riferimento: riga.riferimento ?? null,
            note: riga.note ?? null,
          });
          if (riga.addetto && ctxAddetto) await comeAccount(rq.addetto!.id, () => creaRifornimento(ctxAddetto, corpoRiga as never));
          else await creaRifornimento(ctx, corpoRiga as never);
          conta('rifornimenti');
        });
    }

    // --- costi aziendali e stime --------------------------------------------------------------
    const anno = parti(oggi)[0];
    for (const x of def.costi)
      await prova(`costi ${anno + x.anno}`, async () => {
        const { anno: _relativo, ...dati } = x;
        await salvaAnno(ctx, anno + x.anno, valido(corpoAnno, dati));
        conta('anni dei costi');
      });
    for (const st of def.stime)
      await prova(`stima ${st.descrizione}`, async () => {
        const { mezzo, persona, ...resto } = st.richiesta;
        const q = { ...resto, descrizione: st.descrizione, mezzo: mezzo ? S[mezzo].uuid : null, persona: persona ? S[persona].uuid : null };
        const salvata = await salvaStima(ctx, valido(corpoSalva, q));
        if (st.prezzo !== undefined) await registraPrezzo(ctx, salvata.uuid, valido(corpoPrezzo, { prezzo: st.prezzo }));
        if (st.reale !== undefined) await registraReale(ctx, salvata.uuid, valido(corpoReale, { costoReale: st.reale }));
        conta('stime');
      });

    // --- documenti di prova sull'ultima registrazione --------------------------------------------
    for (const chiave of def.documenti)
      await prova(`documento ${chiave}`, async () => {
        const uuid = ultima[chiave];
        if (!uuid) throw new Error('nessuna registrazione a cui allegarlo');
        const numero = rDocumenti.tra(1, 2048);
        const [k, nome] = chiave.split('|');
        const contenuto = pdfDiProva([
          'Fattura di prova',
          `${rq.nomeTenant} — demo di Vigilo (${def.nome})`,
          `Documento n. ${numero} generato per la demo: non ha valore fiscale.`,
          `Riferimento: ${nome}, ${S[k]?.voce.nome ?? k}`,
          `Creato il ${oggi}`,
        ]);
        await salvaAllegato(ctx, { entita: 'registrazione', uuid, nome: `fattura-di-prova-${numero}.pdf`, contenuto, descrizione: 'Fattura di prova (demo)' });
        conta('documenti');
      });
  });

  return { settore: def.chiave, oggi, inizio: c.inizio, durataMs: Date.now() - t0, conteggi, problemi };
}

/** Il calendario della demo per un giorno (per le prove e per chi mostra il periodo) */
export const calendarioDemo = (oggi: Giorno = oggiInItalia(), mesi: number = PARAMETRI.demoMesi): Calendario => creaCalendario(oggi, mesi);
