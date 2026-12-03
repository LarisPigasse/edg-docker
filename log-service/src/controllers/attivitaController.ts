// src/controllers/attivitaController.ts — attività del tenant per il suo amministratore (EDG App, ADR133)
//
// GET /attivita          le voci, dalla più recente, a pagine (filtri in services/attivita.ts)
// GET /attivita/persone  chi compare nelle attività (per il filtro), senza l'assistenza EDG
// Il tenant è quello del token (x-user-data dal gateway): un parametro tenantId
// nella richiesta non conta. Permesso account.attivita (admin del cliente).
import { Request, Response } from 'express';
import AzioneLog from '../models/azioneLog';
import { LIMITI, PARAMETRI, valoreLimitato } from '../config/parametri';
import { TIPI_ATTIVITA, presentaAttivita, queryAttivita, type FiltriAttivita } from '../services/attivita';

const tenantDi = (req: Request): number | null => {
  const t = Number(req.user?.tenantId);
  return Number.isInteger(t) && t > 0 ? t : null;
};

const filtriDi = (q: Request['query']): FiltriAttivita => ({
  tipo: q.tipo as string | undefined,
  dal: q.dal as string | undefined,
  al: q.al as string | undefined,
  persona: q.persona as string | undefined,
  modulo: q.modulo as string | undefined,
  cerca: q.cerca as string | undefined,
});

export const attivitaDelTenant = async (req: Request, res: Response): Promise<void> => {
  const tenantId = tenantDi(req);
  if (!tenantId) {
    res.status(403).json({ message: 'Nessuno spazio cliente associato a questo account' });
    return;
  }
  try {
    const righe = valoreLimitato(req.query.righe, LIMITI.attivitaRighe);
    const pagina = Math.max(1, Math.floor(Number(req.query.pagina) || 1));
    const query = queryAttivita(tenantId, filtriDi(req.query));
    const [voci, totale] = await Promise.all([
      AzioneLog.find(query).sort({ timestamp: -1 }).skip((pagina - 1) * righe).limit(righe).lean(),
      AzioneLog.countDocuments(query),
    ]);
    res.json({ voci: voci.map(v => presentaAttivita(v as any)), totale, pagina, righe, tipi: TIPI_ATTIVITA, esportaMassimo: PARAMETRI.attivitaEsporta });
  } catch (error: any) {
    console.error("Errore nelle attività del tenant:", error.message);
    res.status(500).json({ message: 'Errore interno del server' });
  }
};

export const personeDelTenant = async (req: Request, res: Response): Promise<void> => {
  const tenantId = tenantDi(req);
  if (!tenantId) {
    res.status(403).json({ message: 'Nessuno spazio cliente associato a questo account' });
    return;
  }
  try {
    // le persone del cliente: modifiche e accessi, non l'assistenza EDG
    const query = { $and: [queryAttivita(tenantId, {}), { categoria: { $ne: 'SECURITY' } }, { 'azione.dettagli.assistenza': { $exists: false } }] };
    const email = (await AzioneLog.distinct('origine.dettagli.email', query)).filter((x): x is string => typeof x === 'string' && x !== '');
    res.json(email.sort((a, b) => a.localeCompare(b)));
  } catch (error: any) {
    console.error('Errore nelle persone delle attività:', error.message);
    res.status(500).json({ message: 'Errore interno del server' });
  }
};
