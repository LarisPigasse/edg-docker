// =============================================================================
// Demo — regole pure del comando e delle email (ADR117 fase 4)
// =============================================================================
import type { AccountTenant } from '../../core/clients/authClient';
import { LIBRERIA } from '../../libreria';
import type { DemoDelTenant } from '../impostazioni/impostazioni.model';
import { settoreDemo } from './settori';

export interface AccountScelto {
  id: number;
  email: string;
}

const puoConfigurare = (a: AccountTenant) => a.permissions.some(p => p === '*' || p === 'vigilo.*' || p === 'vigilo.config');

/** Chi scrive la demo: l'admin (vigilo.config) e l'addetto (vigilo.own, che non configura), fra gli account attivi */
export function accountDellaDemo(accounts: readonly AccountTenant[]): { admin: AccountScelto | null; addetto: AccountScelto | null } {
  const admin = accounts.find(puoConfigurare) ?? null;
  const addetto = accounts.find(a => a !== admin && !puoConfigurare(a) && a.permissions.includes('vigilo.own')) ?? null;
  const di = (a: AccountTenant | null) => (a ? { id: a.id, email: a.email } : null);
  return { admin: di(admin), addetto: di(addetto) };
}

/** I settori della libreria (tranne la base, sempre proposta), nell'ordine, e quali hanno già una demo */
export const settoriDemo = () =>
  [...LIBRERIA.modelli]
    .filter(m => !m.sempreProposto)
    .sort((a, b) => a.ordine - b.ordine)
    .map(m => ({ chiave: m.chiave, nome: m.nome, disponibile: !!settoreDemo(m.chiave) }));

/** Le email sono riaccese a mano adesso? */
export const emailRiaccese = (demo: Pick<DemoDelTenant, 'emailFino'> | null | undefined, adesso: Date): boolean =>
  !!demo?.emailFino && Date.parse(demo.emailFino) > adesso.getTime();
