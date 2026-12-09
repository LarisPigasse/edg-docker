// =============================================================================
// EDG Auth Service - Schema Joi: le persone del cliente (ADR136)
// =============================================================================
// La robustezza della password la verifica il controller con
// PasswordUtils.validate(), come per gli account di EDG Pro.
import Joi from 'joi';

const nome = Joi.string().trim().max(64).allow(null, '');
const email = Joi.string().trim().lowercase().max(256).email().label('Email');
const ruolo = Joi.number().integer().positive().label('Ruolo');

export const personeSchemas = {
  uuid: Joi.object({ uuid: Joi.string().guid().required() }),

  crea: Joi.object({
    nome: nome.label('Nome'),
    cognome: nome.label('Cognome'),
    email: email.required().messages({ 'any.required': "L'email è obbligatoria" }),
    ruolo: ruolo.required().messages({ 'any.required': 'Il ruolo è obbligatorio' }),
    password: Joi.string().min(8).max(128).label('Password').required().messages({ 'any.required': 'La password è obbligatoria' }),
  }),

  modifica: Joi.object({
    nome: nome.label('Nome'),
    cognome: nome.label('Cognome'),
    email,
    ruolo,
  }).min(1),

  password: Joi.object({
    password: Joi.string().min(8).max(128).label('Password').required().messages({ 'any.required': 'La password è obbligatoria' }),
  }),

  attivo: Joi.object({ attivo: Joi.boolean().required() }),
};
