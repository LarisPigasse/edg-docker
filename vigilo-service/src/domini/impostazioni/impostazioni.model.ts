// =============================================================================
// Impostazioni di Vigilo per un tenant (passi 3.5 e 4)
// =============================================================================
// Una riga per cliente, chiave = idTenant: quando e' stata fatta la procedura
// di avvio, quali modelli di settore ha applicato, i predefiniti proposti ai
// controlli nuovi e le regole degli avvisi.
// Si chiama ImpostazioniTenant per non confondersi con Impostazioni delle
// regole (i 4 gruppi ereditabili).
// =============================================================================
import { CreationOptional, DataTypes, InferAttributes, InferCreationAttributes, Model } from 'sequelize';
import { sequelize } from '../../config/database';
import { AUDIT, giorno, istante, json } from '../../core/db/colonne';
import type { Giorno, Preavvisi, Tolleranza } from '../../regole';
import { AVVISI_INIZIALI, type RegoleAnalisi, type RegoleAvvisi, type RegoleInterventi, type RegoleStima } from './limiti';
import type { InviiDelTenant } from '../invii/invii';

export { AVVISI_INIZIALI, type RegoleAvvisi };

/** Come è stata creata la demo di un tenant demo (ADR117 fase 4) */
export interface CreazioneDemo {
  /** Chiave del settore (es. 'trasporto') e nome */
  settore: string;
  nome: string;
  /** Quando è stata creata (ISO) e da chi */
  creataIl: string;
  creataDa: number | null;
  /** Mesi di storia e primo giorno della storia */
  mesi: number;
  inizio: Giorno;
  conteggi: Record<string, number>;
  durataMs: number;
}

/** La demo del tenant: com'è stata creata e le email riaccese a mano (ADR117 fase 4) */
export interface DemoDelTenant {
  creata: CreazioneDemo | null;
  /** Fino a quando le email degli avvisi sono riaccese a mano (ISO); null = solo nell'app */
  emailFino: string | null;
}

export interface ModelloApplicato {
  chiave: string;
  versione: number;
}

export interface Predefiniti {
  preavvisi: Preavvisi;
  tolleranza: Tolleranza;
}

/** Proposti ai controlli nuovi finche' il cliente non li cambia (stessi valori della migrazione) */
export const PREDEFINITI_INIZIALI: Predefiniti = {
  preavvisi: { giorni: [32, 8, 1], uso: [] },
  tolleranza: { giorni: 0, uso: 0 },
};

export class ImpostazioniTenant extends Model<InferAttributes<ImpostazioniTenant>, InferCreationAttributes<ImpostazioniTenant>> {
  declare idTenant: number;
  declare avviatoIl: CreationOptional<Date | null>;
  declare modelliApplicati: CreationOptional<ModelloApplicato[]>;
  declare predefiniti: CreationOptional<Predefiniti>;
  /** Regole salvate: leggerle sempre con avvisiEffettivi (limiti.ts) */
  declare avvisi: CreationOptional<Partial<RegoleAvvisi>>;
  /** Giorno dell'ultimo riepilogo degli avvisi completato (ADR093) */
  declare ultimoRiepilogoIl: CreationOptional<Giorno | null>;
  /** Costo orario predefinito e giorni per riparare (passo 8): leggerle sempre con interventiEffettivi */
  declare interventi: CreationOptional<Partial<RegoleInterventi>>;
  /** Parametri generali della stima dei costi di un servizio (2026-11-17) */
  declare stima: CreationOptional<Partial<RegoleStima>>;
  /** Le soglie dei segnali dell'Analisi (2026-11-23) */
  declare analisi: CreationOptional<Partial<RegoleAnalisi>>;
  /** La demo creata qui (tenant demo, ADR117 fase 4); null = nessuna */
  declare demo: CreationOptional<DemoDelTenant | null>;
  /** Email automatiche sospese dal cliente o da EDG (2026-12-10); null = mai sospese */
  declare invii: CreationOptional<InviiDelTenant | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare creatoDa: CreationOptional<number | null>;
  declare modificatoDa: CreationOptional<number | null>;
}

ImpostazioniTenant.init(
  {
    idTenant: { type: DataTypes.INTEGER, primaryKey: true },
    avviatoIl: istante(),
    modelliApplicati: json(false, []),
    predefiniti: json(false, PREDEFINITI_INIZIALI),
    avvisi: json(false, AVVISI_INIZIALI),
    ultimoRiepilogoIl: giorno(),
    interventi: json(false, {}),
    stima: json(false, {}),
    analisi: json(false, {}),
    demo: json(true, null),
    invii: json(true, null),
    createdAt: istante(false),
    updatedAt: istante(false),
    ...AUDIT,
  },
  { sequelize, tableName: 'impostazioni' }
);
