// =============================================================================
// Archivio dei log (ADR137): le rotte di EDG Pro
// =============================================================================
//   GET    /api/log/archivio/limiti        predefinito e limiti della conservazione (sistema.tenant)
//   GET    /api/log/archivio/anteprima     ?tenantId=&giorni= quanti eventi archivierebbe
//                                          il prossimo giro (sistema.tenant)
//   GET    /api/log/archivio               elenco dei file, prossimo giro, ultimo esito (root)
//   POST   /api/log/archivio/esegui        "Archivia ora": parte in sottofondo, 202 (root)
//   GET    /api/log/archivio/file/:tenant/:mese   scarica il .jsonl.gz (root)
//   DELETE /api/log/archivio/file/:tenant/:mese   elimina file e scheda (root)
// :tenant = id del tenant o 'piattaforma'; :mese = AAAA-MM. Niente percorsi
// costruiti da quello che arriva oltre questi due valori controllati.
// =============================================================================
import fs from 'fs';
import type { Request, Response } from 'express';
import AzioneLog from '../models/azioneLog';
import { LIMITI, PARAMETRI } from '../config/parametri';
import { recordEvent } from '../services/localEvents';
import { anteprima, archiviazioneInCorso } from '../services/archivio/archivio.service';
import { eliminaArchivio, elencoArchivi, percorsi } from '../services/archivio/file';
import { ARCHIVIO_JOB_ID, eseguiArchiviazione } from '../services/archivio/job';
import { RE_MESE, chiaveTenantDa, prossimaArchiviazione } from '../services/archivio/mesi';

/** Un errore inatteso diventa 500 con il messaggio, mai una promessa rifiutata senza risposta */
const protetto =
  (fn: (req: Request, res: Response) => Promise<void>) =>
  async (req: Request, res: Response): Promise<void> => {
    try {
      await fn(req, res);
    } catch (err) {
      console.error('[Archivio]', err);
      if (!res.headersSent) res.status(500).json({ success: false, message: `Archivio: ${(err as Error).message}` });
    }
  };

const attore = (req: Request) => ({ id: req.user!.id, email: req.user!.email, tenantId: req.user!.tenantId });

export function limiti(_req: Request, res: Response): void {
  res.json({ success: true, data: { predefinito: PARAMETRI.conservazioneGiorni, minimo: LIMITI.conservazioneGiorni.min, massimo: LIMITI.conservazioneGiorni.max } });
}

export const anteprimaArchivio = protetto(async (req, res) => {
  const t = chiaveTenantDa(String(req.query.tenantId ?? 'piattaforma'));
  const giorni = Number(req.query.giorni ?? PARAMETRI.conservazioneGiorni);
  if (!t || !Number.isInteger(giorni)) {
    res.status(400).json({ success: false, message: 'Tenant o giorni non validi' });
    return;
  }
  res.json({ success: true, data: await anteprima(t, giorni) });
});

export const elenco = protetto(async (_req, res) => {
  const [file, ultimo] = await Promise.all([
    elencoArchivi(),
    AzioneLog.findOne({ sottoCategoria: { $in: ['job.completed', 'job.failed'] }, 'azione.dettagli.job': ARCHIVIO_JOB_ID }, { timestamp: 1, sottoCategoria: 1, 'azione.dettagli': 1 })
      .sort({ timestamp: -1 })
      .lean<{ timestamp: Date; sottoCategoria: string; azione?: { dettagli?: { riepilogo?: string; errore?: string } } }>(),
  ]);
  res.json({
    success: true,
    data: {
      file,
      prossima: prossimaArchiviazione(new Date(), PARAMETRI.archivioOra).toISOString(),
      inCorso: archiviazioneInCorso(),
      // il riepilogo o l'errore del giro, senza l'etichetta del processo
      ultimo: ultimo
        ? {
            quando: ultimo.timestamp,
            riuscito: ultimo.sottoCategoria === 'job.completed',
            messaggio: ultimo.azione?.dettagli?.riepilogo ?? ultimo.azione?.dettagli?.errore ?? null,
          }
        : null,
      conservazione: { predefinito: PARAMETRI.conservazioneGiorni, minimo: LIMITI.conservazioneGiorni.min, massimo: LIMITI.conservazioneGiorni.max },
    },
  });
});

export function esegui(req: Request, res: Response): void {
  if (archiviazioneInCorso()) {
    res.status(409).json({ success: false, message: 'Un’archiviazione è già in corso' });
    return;
  }
  void eseguiArchiviazione(attore(req));
  res.status(202).json({ success: true, message: 'Archiviazione avviata' });
}

/** tenant e mese controllati, oppure risponde 400 */
function chiave(req: Request, res: Response) {
  const t = chiaveTenantDa(String(req.params.tenant));
  const mese = String(req.params.mese);
  const p = t && RE_MESE.test(mese) ? percorsi(t, mese) : null;
  if (!t || !p) {
    res.status(400).json({ success: false, message: 'Tenant o mese non validi' });
    return null;
  }
  return { t, mese, p };
}

export function scarica(req: Request, res: Response): void {
  const k = chiave(req, res);
  if (!k) return;
  if (!fs.existsSync(k.p.dati)) {
    res.status(404).json({ success: false, message: 'Archivio non trovato' });
    return;
  }
  void recordEvent({
    categoria: 'AUDIT',
    tipo: 'log.archivio_scaricato',
    criticita: 'info',
    esito: 'successo',
    messaggio: `Scaricato l'archivio dei log ${k.t}/${k.mese}`,
    dettagli: { tenant: k.t, mese: k.mese },
    attore: attore(req),
  });
  res.setHeader('Content-Type', 'application/gzip');
  res.setHeader('Content-Disposition', `attachment; filename="log-${k.t}-${k.mese}.jsonl.gz"`);
  fs.createReadStream(k.p.dati).pipe(res);
}

export const elimina = protetto(async (req, res) => {
  const k = chiave(req, res);
  if (!k) return;
  const scheda = await eliminaArchivio(k.t, k.mese);
  if (!scheda) {
    res.status(404).json({ success: false, message: 'Archivio non trovato' });
    return;
  }
  await recordEvent({
    categoria: 'AUDIT',
    tipo: 'log.archivio_eliminato',
    criticita: 'warning',
    esito: 'successo',
    messaggio: `Eliminato l'archivio dei log ${k.t}/${k.mese} (${scheda.eventi} eventi)`,
    dettagli: { tenant: k.t, mese: k.mese, eventi: scheda.eventi, sha256: scheda.sha256 },
    attore: attore(req),
  });
  res.json({ success: true, data: scheda, message: 'Archivio eliminato' });
});
