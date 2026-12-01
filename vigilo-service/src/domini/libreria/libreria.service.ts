// =============================================================================
// Libreria di EDG — letture fuori dalla procedura di avvio
// =============================================================================
// Servono a EDG Pro e stanno fra le rotte della piattaforma (/piattaforma/...):
// non sono uso del modulo.
//  - settoriDellaLibreria: i settori, per sceglierli all'attivazione di Vigilo
//    per un cliente (ADR087). Lettura piccola, resta a parte.
//  - libreriaPerEdg: tutta la libreria in sola lettura (fase 7, ADR117), con le
//    parole pronte e quanti tenant usano ogni voce (mai i tenant demo).
// =============================================================================
import { sequelize } from '../../config/database';
import { frasiControllo } from '../controlli/controllo.presenta';
import { ImpostazioniTenant } from '../impostazioni/impostazioni.model';
import { TIPI_SOGGETTO, type Natura, type TipoSoggetto } from '../valori';
import { LibreriaCategoria } from './libreriaCategoria.model';
import { LibreriaControllo } from './libreriaControllo.model';
import {
  appartenenze,
  chiaveVoce,
  inUsoPerChiave,
  tenantReali,
  testoAutomatico,
  testoCampi,
  testoContatori,
  testoDestinatari,
  testoRegistrazione,
  testoRinnovo,
  testoRinvio,
  type SettoreDellaVoce,
} from './libreria.presenta';
import { ModelloSettore, ModelloVoce } from './modelloSettore.model';

export interface SettoreLibreria {
  chiave: string;
  nome: string;
  descrizione: string | null;
  sempreProposto: boolean;
}

/** I settori della libreria, nell'ordine della libreria */
export async function settoriDellaLibreria(): Promise<SettoreLibreria[]> {
  const modelli = await ModelloSettore.findAll({ order: [['ordine', 'ASC']] });
  return modelli.map(m => ({
    chiave: m.chiave,
    nome: m.nome,
    descrizione: m.descrizione ?? null,
    sempreProposto: m.sempreProposto,
  }));
}

// -----------------------------------------------------------------------------
// La libreria intera per EDG Pro (fase 7)
// -----------------------------------------------------------------------------

export interface SettoreConNumeri extends SettoreLibreria {
  icona: string | null;
  versione: number;
  /** Voci non ritirate che il settore propone */
  categorie: number;
  controlli: number;
  /** Tenant avviati (non demo) che lo hanno applicato */
  tenant: number;
}

interface VoceComune {
  chiave: string;
  nome: string;
  descrizione: string | null;
  versione: number;
  novita: string | null;
  settori: SettoreDellaVoce[];
  /** Tenant (non demo) con la loro copia attiva */
  inUso: number;
}

export interface CategoriaLibreriaEdg extends VoceComune {
  icona: string | null;
  ritirata: boolean;
  testi: { campi: string; contatori: string };
}

export interface ControlloLibreriaEdg extends VoceComune {
  codice: string | null;
  natura: Natura;
  /** Le categorie della libreria a cui si applica; vuoto = tutti i soggetti del tipo */
  categorie: { chiave: string; nome: string }[];
  riferimentoNormativo: string | null;
  note: string | null;
  ritirato: boolean;
  frasi: ReturnType<typeof frasiControllo>;
  testi: { automatico: string; destinatari: string; rinnovo: string; rinvio: string; registrazione: string };
}

export interface LibreriaEdg {
  /** Tenant reali che hanno fatto la procedura di avvio: il "su quanti" dei numeri */
  tenantAvviati: number;
  settori: SettoreConNumeri[];
  /** Per tipo di soggetto, nell'ordine di TIPI_SOGGETTO; anche le voci ritirate */
  tipi: { tipo: TipoSoggetto; categorie: CategoriaLibreriaEdg[]; controlli: ControlloLibreriaEdg[] }[];
}

/** Una riga per chiave di libreria e tenant, delle copie attive */
async function copieAttive(tabella: 'categorie' | 'controlli', attiva: 'attiva' | 'attivo'): Promise<{ chiave: string; idTenant: number }[]> {
  const [righe] = (await sequelize.query(
    `SELECT DISTINCT chiave_libreria AS chiave, id_tenant AS "idTenant" FROM ${tabella} WHERE chiave_libreria IS NOT NULL AND ${attiva}`
  )) as [{ chiave: string; idTenant: number }[], unknown];
  return righe;
}

/** Tutta la libreria in sola lettura, per il personale EDG */
export async function libreriaPerEdg(): Promise<LibreriaEdg> {
  const [modelli, voci, categorie, controlli, impostazioni, catTenant, ctrlTenant] = await Promise.all([
    ModelloSettore.findAll({ order: [['ordine', 'ASC']] }),
    ModelloVoce.findAll(),
    LibreriaCategoria.findAll({ order: [['ordine', 'ASC']] }),
    LibreriaControllo.findAll({ order: [['ordine', 'ASC']] }),
    ImpostazioniTenant.findAll({ attributes: ['idTenant', 'avviatoIl', 'modelliApplicati', 'demo'] }),
    copieAttive('categorie', 'attiva'),
    copieAttive('controlli', 'attivo'),
  ]);

  const settoriDi = appartenenze(voci, modelli.map(m => m.chiave));
  const tenant = tenantReali(impostazioni);
  const catInUso = inUsoPerChiave(catTenant, tenant.reali);
  const ctrlInUso = inUsoPerChiave(ctrlTenant, tenant.reali);
  const nomeCategoria = new Map(categorie.map(c => [c.chiave, c.nome]));

  const presentaCategoria = (c: LibreriaCategoria): CategoriaLibreriaEdg => ({
    chiave: c.chiave,
    nome: c.nome,
    descrizione: c.descrizione ?? null,
    icona: c.icona ?? null,
    versione: c.versione,
    novita: c.novita ?? null,
    ritirata: !!c.ritirata,
    settori: settoriDi.get(chiaveVoce('categoria', c.chiave)) ?? [],
    inUso: catInUso.get(c.chiave) ?? 0,
    testi: { campi: testoCampi(c.campi), contatori: testoContatori(c.contatori) },
  });

  const presentaControllo = (c: LibreriaControllo): ControlloLibreriaEdg => ({
    chiave: c.chiave,
    codice: c.codice ?? null,
    nome: c.nome,
    descrizione: c.descrizione ?? null,
    natura: c.natura,
    categorie: (c.categorie ?? []).map(k => ({ chiave: k, nome: nomeCategoria.get(k) ?? k })),
    riferimentoNormativo: c.riferimentoNormativo ?? null,
    note: c.note ?? null,
    versione: c.versione,
    novita: c.novita ?? null,
    ritirato: !!c.ritirato,
    settori: settoriDi.get(chiaveVoce('controllo', c.chiave)) ?? [],
    inUso: ctrlInUso.get(c.chiave) ?? 0,
    frasi: frasiControllo(c),
    testi: {
      automatico: testoAutomatico(c.automatico),
      destinatari: testoDestinatari(c.destinatari),
      rinnovo: testoRinnovo(c.rinnovo),
      rinvio: testoRinvio(c.rinviabile),
      registrazione: testoRegistrazione(c.registrazione),
    },
  });

  // I numeri dei settori contano solo le voci in vigore
  const inVigore = new Set([
    ...categorie.filter(c => !c.ritirata).map(c => chiaveVoce('categoria', c.chiave)),
    ...controlli.filter(c => !c.ritirato).map(c => chiaveVoce('controllo', c.chiave)),
  ]);
  const conta = (settore: string, tipo: 'categoria' | 'controllo') =>
    voci.filter(v => v.chiaveModello === settore && v.tipoVoce === tipo && inVigore.has(chiaveVoce(tipo, v.chiaveVoce))).length;

  return {
    tenantAvviati: tenant.avviati,
    settori: modelli.map(m => ({
      chiave: m.chiave,
      nome: m.nome,
      descrizione: m.descrizione ?? null,
      sempreProposto: m.sempreProposto,
      icona: m.icona ?? null,
      versione: m.versione,
      categorie: conta(m.chiave, 'categoria'),
      controlli: conta(m.chiave, 'controllo'),
      tenant: tenant.perSettore.get(m.chiave) ?? 0,
    })),
    tipi: TIPI_SOGGETTO.map(tipo => ({
      tipo,
      categorie: categorie.filter(c => c.tipoSoggetto === tipo).map(presentaCategoria),
      controlli: controlli.filter(c => c.tipoSoggetto === tipo).map(presentaControllo),
    })).filter(g => g.categorie.length || g.controlli.length),
  };
}
