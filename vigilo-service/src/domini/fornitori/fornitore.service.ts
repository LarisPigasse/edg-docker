// =============================================================================
// Fornitori — creazione e regole comuni alle rotte e alla demo (ADR117 fase 4)
// =============================================================================
import { col, fn, Op, where as condizione, type WhereOptions } from 'sequelize';
import type { Contesto } from '../../core/contesto';
import { traccia } from '../../core/services/traccia';
import { ConflictError } from '../../core/utils/errors';
import { Fornitore } from '../modelli';
import { erroreDoppione } from './fornitori';
import { tipoAssegnabile } from './tipi.service';

/** Nessun altro fornitore del tenant con lo stesso nome (maiuscole e spazi non contano), nemmeno disattivato */
export async function nomeLibero(idTenant: number, nome: string, escludi?: number) {
  const esistente = await Fornitore.findOne({
    where: {
      idTenant,
      ...(escludi ? { idFornitore: { [Op.ne]: escludi } } : {}),
      [Op.and]: [condizione(fn('lower', col('nome')), fn('lower', nome.trim()))],
    } as WhereOptions<Fornitore>,
    attributes: ['nome', 'attivo'],
  });
  const errore = erroreDoppione(esistente);
  if (errore) throw new ConflictError(errore);
}

/** '' diventa null: nel database solo valori veri */
export const pulisci = (b: Record<string, unknown>) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v === '' ? null : v]));

/** Crea un fornitore (corpo già validato dallo schema `crea` delle rotte) */
export async function creaFornitore(ctx: Contesto, corpo: Record<string, unknown>): Promise<Fornitore> {
  const { tipo, ...dati } = pulisci(corpo);
  await nomeLibero(ctx.idTenant, String(dati.nome));
  const t = await tipoAssegnabile(String(tipo));
  const f = await Fornitore.create({ ...dati, idTipo: t.idTipo, idTenant: ctx.idTenant } as never);
  await f.reload();
  traccia(ctx, 'vigilo.fornitore.creato', `Fornitore creato: ${f.nome}`, null, f);
  return f;
}
