#!/bin/bash
# =============================================================================
# EDG PostgreSQL - Inizializzazione istanza
# Eseguito automaticamente al primo avvio del container (volume vuoto)
# =============================================================================
# NOTA: edg_system è già creato automaticamente da POSTGRES_DB nel compose.
# Questo script crea l'utente applicativo di system-service; edg_vigilo e il
# suo utente li crea 02-vigilo.sh. (Fino al 2026-12-01 il database creato dal
# compose era edg_vehicles, di vehicle-service, poi dismesso: Vigilo lo ha
# sostituito.)
# =============================================================================
set -e

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "postgres" <<-EOSQL

  -- -------------------------------------------------------------------------
  -- Database edg_system (creato da POSTGRES_DB) per system-service: gestione
  -- operativa (operatori, anagrafiche di partner-cliente-agente, e altro).
  -- -------------------------------------------------------------------------

  -- Utente applicativo per system-service
  -- Privilegi limitati: accede SOLO a edg_system
  CREATE USER $POSTGRES_SYSTEM_USER WITH PASSWORD '$POSTGRES_SYSTEM_PASSWORD';
  GRANT ALL PRIVILEGES ON DATABASE edg_system TO $POSTGRES_SYSTEM_USER;

  -- -------------------------------------------------------------------------
  -- Log inizializzazione
  -- -------------------------------------------------------------------------
  \echo '>>> EDG PostgreSQL: inizializzazione completata'
  \echo '>>> Database attivo: edg_system'
  \echo '>>> Utente system_service_user creato con accesso a edg_system'

EOSQL

# Postgres 15+ non concede più CREATE su "public" a tutti gli utenti di default:
# va garantito esplicitamente all'utente applicativo, sul database corretto.
#
# ALTER DEFAULT PRIVILEGES qui sotto copre un caso che GRANT ON SCHEMA da solo
# non copre: se in futuro qualcuno crea o ricrea tabelle connesso come
# $POSTGRES_USER (es. eseguendo uno script SQL a mano da DBeaver, invece che
# lasciandole creare al servizio applicativo), quelle tabelle risultano di
# proprietà di $POSTGRES_USER e l'utente applicativo si ritrova "permission
# denied" pur avendo accesso allo schema - è esattamente quanto successo a
# system_service_user su reparti/operatori/anagrafiche nell'incidente di
# perdita dati Docker/WSL2 del 16/09/2026, risolto lì a mano con GRANT diretti.
# ALTER DEFAULT PRIVILEGES fa sì che gli oggetti creati DA QUI IN AVANTI da
# $POSTGRES_USER in questo schema siano già accessibili all'utente
# applicativo, senza dover ripetere il fix manuale ogni volta.
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "edg_system" <<-EOSQL
  GRANT ALL ON SCHEMA public TO $POSTGRES_SYSTEM_USER;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL PRIVILEGES ON TABLES TO $POSTGRES_SYSTEM_USER;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL PRIVILEGES ON SEQUENCES TO $POSTGRES_SYSTEM_USER;
EOSQL