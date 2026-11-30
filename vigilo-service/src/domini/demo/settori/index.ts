// =============================================================================
// Demo — i settori disponibili (fase 4, ADR117)
// =============================================================================
// Chiave = chiave del modello della libreria: un settore nuovo = un file di
// definizione e una riga qui (fase 5: Agricoltura, Edilizia, Logistica).
// =============================================================================
import type { DefinizioneSettore } from '../tipi';
import { agricoltura } from './agricoltura';
import { autotrasporto } from './autotrasporto';
import { edilizia } from './edilizia';
import { logistica } from './logistica';

export const SETTORI_DEMO: Readonly<Record<string, DefinizioneSettore>> = {
  trasporto: autotrasporto,
  agricoltura,
  edilizia,
  logistica,
};

export const settoreDemo = (chiave: string): DefinizioneSettore | null => SETTORI_DEMO[chiave] ?? null;
