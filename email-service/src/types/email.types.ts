// src/types/email.types.ts

/**
 * Template email disponibili
 */
export type EmailTemplate =
  | 'auth/password-reset'
  | 'auth/email-verification'
  | 'auth/welcome'
  | 'alerts/security-alert'
  | 'alerts/system-error'
  | 'alerts/vehicle-notification'
  | 'reports/daily-digest'
  // ADR089: Vigilo pronto, al cliente e all'operatore EDG che lo segue
  | 'vigilo/pronto-cliente'
  | 'vigilo/pronto-edg'
  // ADR092: un avviso di Vigilo da far sapere subito (urgenti, o chi vuole tutto subito)
  | 'vigilo/avviso'
  // ADR093: il riepilogo giornaliero o settimanale degli avvisi di Vigilo
  | 'vigilo/riepilogo'
  | 'moduli/promemoria';

/**
 * Livelli di severità per alert
 */
export type AlertSeverity = 'info' | 'warning' | 'critical';

/**
 * Richiesta invio email generico
 */
export interface SendEmailRequest {
  to: string | string[];
  subject: string;
  template: EmailTemplate;
  data: Record<string, any>;
  from?: string; // Opzionale: default noreply
  /** Indirizzo a cui vanno le risposte (es. l'operatore EDG che segue il cliente, ADR089) */
  replyTo?: string;
}

/**
 * Richiesta invio alert di sicurezza
 */
export interface SendAlertRequest {
  title: string;
  message: string;
  severity?: AlertSeverity;
  metadata?: Record<string, any>;
  /**
   * Destinatari espliciti (regole di alerting di log-service, ADR038).
   * Assenti o tutti non validi -> EMAIL_ALERTS_TO, cosi' un alert non va
   * mai perso per un elenco vuoto.
   */
  to?: string[];
}

/**
 * Risposta API standard
 */
export interface ApiResponse<T = any> {
  success: boolean;
  message?: string;
  data?: T;
  error?: string;
}

/**
 * Configurazione SMTP
 */
export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  auth: {
    user: string;
    pass: string;
  };
}

/**
 * Modalità email service
 */
export type EmailMode = 'smtp' | 'ethereal' | 'console';

/**
 * Statistiche invio email (per monitoring futuro)
 */
export interface EmailStats {
  sent: number;
  failed: number;
  pending: number;
}
