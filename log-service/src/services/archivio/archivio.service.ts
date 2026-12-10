// =============================================================================
// Archivio dei log (ADR137): l'archiviazione mensile
// =============================================================================
// Per ogni tenant presente nei log (e per i log senza tenant) si prendono i
// mesi interi oltre il suo limite di conservazione (tenants.logGiorni da
// auth-service, altrimenti il predefinito); per ciascuno si scrive il file,
// lo si verifica, e solo dopo si tolgono dal database esattamente quegli
// eventi. Un evento riassuntivo per ogni mese archiviato.
// Un giro alla volta. Se auth-service non risponde il giro non parte: senza i
// limiti dei tenant non si archivia niente (meglio un mese in ritardo).
// =============================================================================
import fetch from 'node-fetch';
import AzioneLog from '../../models/azioneLog';
import { LIMITI, PARAMETRI, limita } from '../../config/parametri';
import { recordEvent } from '../localEvents';
import { scriviMese, type SchedaArchivio } from './file';
import { confineArchivio, mesiDaArchiviare, prossimaArchiviazione, type ChiaveTenant } from './mesi';

const AUTH_SERVICE_URL = (process.env.AUTH_SERVICE_URL || 'http://auth-service:3001').replace(/\/$/, '');
/** Eventi tolti dal database per volta */
const LOTTO_ELIMINAZIONE = 1024;

export interface Attore {
  id: number;
  email?: string;
  tenantId?: number | null;
}

interface TenantConservazione {
  id: number;
  name: string;
  isSystem: boolean;
  logGiorni: number | null;
}

/** I limiti dei tenant da auth-service; lancia se non risponde */
async function conservazioneDeiTenant(): Promise<Map<number, TenantConservazione>> {
  const r = await fetch(`${AUTH_SERVICE_URL}/internal/tenants/conservazione`, {
    headers: { 'x-gateway-secret': process.env.GATEWAY_SECRET ?? '' },
    timeout: 8192,
  });
  if (!r.ok) throw new Error(`auth-service ha risposto ${r.status}`);
  const corpo = (await r.json()) as { data?: TenantConservazione[] };
  return new Map((corpo.data ?? []).map(t => [t.id, t]));
}

/** I giorni di un tenant dentro i limiti; null o sconosciuto = predefinito */
export const giorniDi = (logGiorni: number | null | undefined): number =>
  logGiorni == null ? PARAMETRI.conservazioneGiorni : limita(Math.round(logGiorni), LIMITI.conservazioneGiorni);

/** Il filtro degli eventi di un tenant (o di quelli senza tenant) */
export const filtroTenant = (t: ChiaveTenant): Record<string, unknown> =>
  t === 'piattaforma' ? { 'origine.dettagli.tenantId': null } : { 'origine.dettagli.tenantId': t };

export interface EsitoArchiviazione {
  mesi: number;
  eventi: number;
  byte: number;
  schede: SchedaArchivio[];
}

async function archiviaTenant(t: ChiaveTenant, giorni: number, adesso: Date, esito: EsitoArchiviazione, chi: Attore | null): Promise<void> {
  const piuVecchio = await AzioneLog.findOne(filtroTenant(t), { timestamp: 1 }).sort({ timestamp: 1 }).lean<{ timestamp: Date }>();
  for (const m of mesiDaArchiviare(piuVecchio?.timestamp ?? null, adesso, giorni)) {
    const filtro = { ...filtroTenant(t), timestamp: { $gte: m.dal, $lt: m.al } };
    if (!(await AzioneLog.exists(filtro))) continue;
    const cursore = AzioneLog.find(filtro).sort({ timestamp: 1, _id: 1 }).lean().cursor();
    const { scheda, nuovi } = await scriviMese(t, m.mese, cursore as unknown as AsyncIterable<Record<string, unknown>>);
    for (let i = 0; i < nuovi.length; i += LOTTO_ELIMINAZIONE) {
      await AzioneLog.deleteMany({ _id: { $in: nuovi.slice(i, i + LOTTO_ELIMINAZIONE) } });
    }
    esito.mesi++;
    esito.eventi += nuovi.length;
    esito.byte += scheda.byte;
    esito.schede.push(scheda);
    await recordEvent({
      categoria: 'AUDIT',
      tipo: 'log.archiviati',
      criticita: 'info',
      esito: 'successo',
      messaggio: `Archiviati ${nuovi.length} log di ${m.mese} (${t === 'piattaforma' ? 'piattaforma' : `tenant ${t}`}), conservazione ${giorni} giorni`,
      dettagli: { tenant: t, mese: m.mese, eventi: nuovi.length, totaleNelFile: scheda.eventi, byte: scheda.byte, sha256: scheda.sha256, giorni },
      attore: chi,
    });
  }
}

let inCorso: Promise<EsitoArchiviazione> | null = null;
export const archiviazioneInCorso = (): boolean => inCorso !== null;

/** Un giro completo; se ce n'è già uno, restituisce quello */
export function archivia(chi: Attore | null = null, adesso: Date = new Date()): Promise<EsitoArchiviazione> {
  inCorso ??= (async () => {
    const tenant = await conservazioneDeiTenant();
    const esito: EsitoArchiviazione = { mesi: 0, eventi: 0, byte: 0, schede: [] };
    // i tenant presenti nei log, anche se in auth non ci sono più (eliminati: vale il predefinito)
    const presenti = (await AzioneLog.distinct('origine.dettagli.tenantId')).filter((v: unknown) => typeof v === 'number') as number[];
    for (const id of presenti) await archiviaTenant(id, giorniDi(tenant.get(id)?.logGiorni), adesso, esito, chi);
    await archiviaTenant('piattaforma', PARAMETRI.conservazioneGiorni, adesso, esito, chi);
    return esito;
  })().finally(() => {
    inCorso = null;
  });
  return inCorso;
}

/** Quanti eventi archivierebbe il prossimo giro per un tenant con `giorni` */
export async function anteprima(t: ChiaveTenant, giorni: number, adesso: Date = new Date()): Promise<{ eventi: number; quando: string; confine: string }> {
  const quando = prossimaArchiviazione(adesso, PARAMETRI.archivioOra);
  const confine = confineArchivio(quando, limita(giorni, LIMITI.conservazioneGiorni));
  const eventi = await AzioneLog.countDocuments({ ...filtroTenant(t), timestamp: { $lt: confine } });
  return { eventi, quando: quando.toISOString(), confine: confine.toISOString() };
}
