// src/clients/ModuliAccountClient.ts
// =============================================================================
// Gli account negli altri servizi (ADR136)
// =============================================================================
// Prima di eliminare un account, i servizi dei moduli che possono tenerne un
// riferimento lo tolgono (es. Vigilo: la persona collegata all'account). Se
// un servizio non risponde l'account NON si elimina: meglio un "riprova" che
// un collegamento a un account che non c'è più.
// Le rotte sono interne (/internal, fuori dal gateway) e vogliono il segreto
// dei servizi, come quelle di auth-service (ADR058).
// =============================================================================

interface ServizioConAccount {
  nome: string;
  url: string;
}

const SERVIZI: ServizioConAccount[] = [{ nome: 'Vigilo', url: process.env.VIGILO_SERVICE_URL || 'http://vigilo-service:3006' }];

/** Attesa massima di una risposta (ms) */
const ATTESA_MS = 4096;

export class ModuliNonRaggiungibili extends Error {}

/** Toglie l'account da tutti i servizi dei moduli; se uno non risponde, errore */
export async function scollegaAccountDaiModuli(tenantId: number, accountId: number): Promise<void> {
  for (const s of SERVIZI) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ATTESA_MS);
    try {
      const r = await fetch(`${s.url}/internal/account/${accountId}?tenant=${tenantId}`, {
        method: 'DELETE',
        headers: { 'x-gateway-secret': process.env.GATEWAY_SECRET ?? '' },
        signal: ctrl.signal,
      });
      if (!r.ok) throw new ModuliNonRaggiungibili(`${s.nome} ha risposto ${r.status}`);
    } catch (e) {
      if (e instanceof ModuliNonRaggiungibili) throw e;
      throw new ModuliNonRaggiungibili(`${s.nome} non risponde`);
    } finally {
      clearTimeout(timer);
    }
  }
}
