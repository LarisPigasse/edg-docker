// =============================================================================
// EDG Vigilo Service - Custom Error Classes
// =============================================================================

export class AppError extends Error {
  statusCode: number;
  isOperational: boolean;

  constructor(message: string, statusCode = 500) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

export class ValidationError extends AppError {
  constructor(message: string) {
    super(message, 400);
  }
}

/** Le risorse con il nome femminile: il messaggio si accorda ("Scadenza non trovata") */
const FEMMINILI = new Set(['Assegnazione', 'Categoria', 'Lettura', 'Persona', 'Registrazione', 'Scadenza', 'Sede', 'Segnalazione', 'Stima', 'Voce', 'Risorsa']);

export class NotFoundError extends AppError {
  constructor(resource: string, femminile = FEMMINILI.has(resource)) {
    super(`${resource} non ${femminile ? 'trovata' : 'trovato'}`, 404);
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super(message, 409);
  }
}

/** Richiesta ben formata ma incoerente (es. un controllo senza nessuna delle sue categorie) */
export class UnprocessableError extends AppError {
  constructor(message: string) {
    super(message, 422);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Non autorizzato') {
    super(message, 401);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Accesso negato') {
    super(message, 403);
  }
}
