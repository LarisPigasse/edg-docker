// src/app.ts - EDG Auth Service (con logging dettagliato)
import { createServiceConfig } from './core/config/environment';
import { createServer, ServerModule } from './core/server';
import { DatabaseManager } from './core/config/database';
import cron from 'node-cron';

// Import modelli e associazioni
import {
  createAccountModel,
  createSessionModel,
  createResetTokenModel,
  createRoleModel,
  createRolePermissionModel,
  createTenantModel,
  createTenantModuleModel,
  createModuleModel,
  createAssistedSessionModel,
  createModuleReminderModel,
  setupAuthAssociations,
} from './modules/auth/models';

// Import services e routes
import { AuthService, ModuleService } from './modules/auth/services';
import { AuthController } from './modules/auth/controllers/AuthController';
import { SessionController } from './modules/auth/controllers/SessionController';
import { createAuthRouter } from './modules/auth/routes/auth.routes';
import { createAccountRouter } from './modules/auth/routes/account.routes';
import { createTenantRouter } from './modules/auth/routes/tenant.routes';
import { createInternalRouter } from './modules/auth/routes/internal.routes';
import {
  createModuleCatalogRouter,
  createMyModulesRouter,
  createTenantModuleRouter,
} from './modules/auth/routes/module.routes';
import { ModuleCatalogService } from './modules/auth/services/ModuleCatalogService';
import { ModuleActivationService } from './modules/auth/services/ModuleActivationService';
import { ModuleReminderService } from './modules/auth/services/ModuleReminderService';
import { oraPromemoria } from './modules/auth/utils/promemoriaModuli';
import { ModuleHomeService } from './modules/auth/services/ModuleHomeService';
import { ModuleController } from './modules/auth/controllers/ModuleController';
import { AssistenzaService } from './modules/auth/services/AssistenzaService';
import { AssistenzaController } from './modules/auth/controllers/AssistenzaController';
import { createAssistenzaRouter } from './modules/auth/routes/assistenza.routes';
import { createPersoneRouter } from './modules/auth/routes/persone.routes';
import { Router, Application, Request, Response, NextFunction } from 'express';
import { installCrashHandlers, logger } from './services/logger';
import { requestActor } from './services/requestActor';
import { requestContextMiddleware } from './services/requestContext';
import { runJob } from './services/jobRunner';

// Prima di tutto: un errore non gestito va segnalato a log-service prima di uscire (ADR043)
installCrashHandlers();

// ============================================================================
// CONFIGURAZIONE AUTH SERVICE
// ============================================================================

const config = createServiceConfig({
  serviceName: 'EDG Auth Service',
  port: 3001,
});

// ============================================================================
// PREPARAZIONE MODULO (solo modelli e associazioni)
// ============================================================================

console.log('\n [APP] Fase 1: Creazione placeholder router');
const placeholderRouter = Router();
console.log(' Placeholder router creato');

// Modulo contenente configurazione modelli e associazioni
const AuthModuleConfig: ServerModule = {
  name: 'auth',
  path: '/auth',
  router: placeholderRouter,
  models: [
    createRoleModel,
    createRolePermissionModel,
    createTenantModel,
    createModuleModel,
    createTenantModuleModel,
    createAccountModel,
    createSessionModel,
    createResetTokenModel,
    createAssistedSessionModel, // ADR085: accesso assistito
    createModuleReminderModel, // promemoria delle scadenze dei moduli (2026-12-10)
  ],
  associations: setupAuthAssociations,
};

console.log(' AuthModuleConfig creato con placeholder router');

// ============================================================================
// REQUEST LOGGER (ADR034)
// ============================================================================
// Stesso ruolo del request logger di system-service/vehicle-service: rete di
// sicurezza tecnica, filtrata da shouldPersistRequest() in services/logger.ts
// (letture riuscite e veloci scartate). Registrato come customMiddleware:
// EDGServer lo monta nel costruttore, dopo / e /health (quindi gli health
// check non passano mai di qui) e prima di tutte le route applicative.
//
// QUIET_ON_SUCCESS: scritture che, se riuscite, sono gia' coperte da un evento
// di audit esplicito (login, logout, reset e cambio password — ADR039) o sono
// puramente tecniche (refresh del token, ripetuto in automatico dal
// frontend). In caso di errore (>= 400) vengono comunque registrate.
const QUIET_ON_SUCCESS = new Set([
  '/auth/login',
  '/auth/refresh',
  '/auth/logout',
  '/auth/logout-all',
  '/auth/request-reset-password',
  '/auth/reset-password',
  '/auth/change-password',
]);

const requestLogger = (app: Application): void => {
  app.use((req: Request, res: Response, next: NextFunction) => {
    const start = Date.now();
    // Path completo catturato ORA: in 'finish' Express ha gia' riscritto
    // req.url/req.path relativi al router montato (es. '/refresh' invece di
    // '/auth/refresh') — vedi lezione L039.
    const path = req.path;
    res.on('finish', () => {
      if (res.statusCode < 400 && QUIET_ON_SUCCESS.has(path)) return;
      // Autore da req.account (solo route protette): sulle altre risulta 'sistema'
      logger.request(req.method, req.originalUrl, res.statusCode, Date.now() - start, requestActor(req));
    });
    next();
  });
};

// ============================================================================
// CREAZIONE SERVER (senza route ancora)
// ============================================================================

console.log('\n [APP] Fase 2: Creazione server');
const server = createServer({
  config,
  modules: [AuthModuleConfig],
  // Contesto della richiesta per primo (ADR039): l'ID dell'api-gateway arriva al logger
  customMiddleware: [app => app.use(requestContextMiddleware), requestLogger],
});
console.log(' Server creato (route non ancora registrate)');

// ============================================================================
// AVVIO SERVER CON INIZIALIZZAZIONE CORRETTA
// ============================================================================

const startServer = async () => {
  try {
    console.log(`\n [APP] Avvio ${config.serviceName}...`);

    // 1. INIZIALIZZA DATABASE
    console.log('\n [APP] Fase 3: Inizializzazione database');
    const dbReady = await server.initializeDatabase();
    if (!dbReady) {
      console.error(' [APP] Impossibile avviare il servizio senza database');
      process.exit(1);
    }
    console.log(' Database inizializzato');

    // 2. RECUPERA i modelli Sequelize inizializzati
    console.log('\n [APP] Fase 4: Recupero modelli dal database');
    const databaseManager: DatabaseManager = server.getDatabase();
    const models = databaseManager.getModels();

    const Account = models.find((m: any) => m.name === 'Account');
    const Session = models.find((m: any) => m.name === 'Session');
    const ResetToken = models.find((m: any) => m.name === 'ResetToken');
    const Role = models.find((m: any) => m.name === 'Role');
    const RolePermission = models.find((m: any) => m.name === 'RolePermission');
    const Tenant = models.find((m: any) => m.name === 'Tenant');
    const TenantModule = models.find((m: any) => m.name === 'TenantModule');
    const Module = models.find((m: any) => m.name === 'Module');
    const AssistedSession = models.find((m: any) => m.name === 'AssistedSession');
    const ModuleReminder = models.find((m: any) => m.name === 'ModuleReminder');

    if (!Account || !Session || !ResetToken || !Role || !RolePermission || !Tenant || !TenantModule || !Module || !AssistedSession || !ModuleReminder) {
      throw new Error('Errore: modelli richiesti non trovati dopo inizializzazione');
    }
    console.log('  Tutti i modelli trovati');

    // 3. INIZIALIZZA la logica di business (Service e Controller)
    console.log('\n [APP] Fase 5: Creazione Service e Controller');
    // Gestione moduli (ADR047): unico punto che decide i moduli in vigore di un tenant
    const moduleService = new ModuleService(Module, TenantModule, Tenant);
    console.log('  ModuleService creato');

    const authService = new AuthService(Account, Session, ResetToken, Role, RolePermission, moduleService, Tenant);
    console.log('  AuthService creato');

    const authController = new AuthController(authService);
    console.log('  AuthController creato');

    const sessionController = new SessionController(Session, Account, Role); // Role: limiti dell'admin (ADR049)
    console.log('  SessionController creato');

    console.log('\n [APP] Fase 6: Creazione router VERO con tutte le route');
    const authRouter = createAuthRouter(authController, sessionController, Tenant);
    console.log('  Router vero creato');

    // Debug: Verifica che il router abbia le route
    console.log('\n [APP] DEBUG: Verifica route nel router appena creato');
    const routerStack = (authRouter as any).stack;
    console.log(`  Numero di route nel router: ${routerStack ? routerStack.length : 0}`);
    if (routerStack && routerStack.length > 0) {
      console.log('  Route presenti nel router:');
      routerStack.forEach((layer: any, index: number) => {
        if (layer.route) {
          const methods = Object.keys(layer.route.methods).join(', ').toUpperCase();
          console.log(`      ${index + 1}. ${methods} ${layer.route.path}`);
        }
      });
    } else {
      console.log('ATTENZIONE: Il router sembra vuoto!');
    }

    // 4. SOSTITUISCI il router placeholder con quello VERO
    console.log('\n [APP] Fase 7: Sostituzione placeholder con router vero');
    console.log(` Router PRIMA: ${AuthModuleConfig.router === placeholderRouter ? 'PLACEHOLDER' : 'VERO'}`);
    AuthModuleConfig.router = authRouter;
    console.log(` Router DOPO: ${AuthModuleConfig.router === authRouter ? 'VERO' : 'PLACEHOLDER'}`);
    console.log(' Router sostituito nel modulo');

    // 5. REGISTRA LE ROUTE
    console.log('\n🔧 [APP] Fase 8: Registrazione route nel server Express');
    server.registerModuleRoutes();

    console.log('   ✅ Route registrate con successo!');

    // 5.1 CREA E REGISTRA ROUTER ACCOUNTS
    console.log('\n🔧 [APP] Fase 8.1: Creazione e registrazione router accounts');
    const app = server.getApp();
    const accountRouter = createAccountRouter(Account, Role, Session, Tenant, RolePermission);
    app.use('/auth/accounts', accountRouter);
    console.log('   ✅ Router accounts creato e registrato!');

    // 5.1bis CREA E REGISTRA ROUTER TENANTS (menu "SISTEMA", admin e root - ADR047)
    console.log('\n🔧 [APP] Fase 8.1bis: Creazione e registrazione router tenants');
    const tenantRouter = createTenantRouter(Tenant);
    app.use('/auth/tenants', tenantRouter);
    console.log('   ✅ Router tenants creato e registrato!');

    // 5.1ter GESTIONE MODULI (ADR047): catalogo e attivazioni per tenant
    console.log('\n🔧 [APP] Fase 8.1ter: Creazione e registrazione router moduli');
    const moduleActivationService = new ModuleActivationService(Module, TenantModule, Tenant, moduleService, ModuleReminder);
    const moduleController = new ModuleController(
      new ModuleCatalogService(Module),
      moduleActivationService,
      new ModuleHomeService(Module, TenantModule, Tenant, moduleService)
    );
    app.use('/auth/modules', createModuleCatalogRouter(moduleController, Tenant));
    app.use('/auth/tenants/:tenantId/modules', createTenantModuleRouter(moduleController, Tenant));
    app.use('/auth/me/modules', createMyModulesRouter(moduleController)); // home dell'utente (fase 4)
    console.log('   ✅ Router moduli registrati (/auth/modules, /auth/tenants/:tenantId/modules, /auth/me/modules)');

    // 5.1ter-bis ACCESSO ASSISTITO (ADR085): il personale EDG entra nel tenant di un cliente
    const assistenzaService = new AssistenzaService(AssistedSession, Account, Role, RolePermission, Tenant, moduleService);
    app.use('/auth/assistenza', createAssistenzaRouter(new AssistenzaController(assistenzaService), Tenant));
    console.log('   ✅ Router accesso assistito registrato (/auth/assistenza)');

    // 5.1ter-ter LE PERSONE DEL CLIENTE (ADR136): l'amministratore del cliente gestisce i suoi account
    app.use('/auth/persone', createPersoneRouter(Account, Role, Session, Tenant));
    console.log('   ✅ Router persone del cliente registrato (/auth/persone)');

    // 5.1quater ROTTE INTERNE (ADR058): solo per gli altri servizi, fuori dal gateway
    app.use('/internal', createInternalRouter(Tenant, Account, TenantModule, moduleService, Role, RolePermission));
    console.log('   ✅ Router interno registrato (/internal)');

    // 5.2 CRON JOB — pulizia sessioni e token scaduti
    console.log('\n🔧 [APP] Fase 8.2: Setup cron job pulizia sessioni');
    // Ogni giorno alle 03:00 (Europe/Rome)
    // Eseguito e tracciato da runJob (ADR039): job.completed / job.failed in log-service
    const cleanupExpired = () =>
      runJob('auth.cleanup-expired', 'Pulizia sessioni e token scaduti', async () => {
        const { sessions, resetTokens } = await authService.cleanupExpired();
        return `${sessions} sessioni e ${resetTokens} token di reset eliminati`;
      });
    cron.schedule('0 3 * * *', cleanupExpired, { timezone: 'Europe/Rome' });
    console.log('   ✅ Cron job registrato (ogni giorno alle 03:00 Europe/Rome)');
    // In sviluppo il PC di notte e' spento: recupero all'avvio (come vehicle-service)
    if (process.env.CRON_RUN_ON_START === 'true') {
      console.log('   ⏱️  CRON_RUN_ON_START=true → pulizia eseguita subito');
      void cleanupExpired();
    }

    // 5.3 CRON JOB — scadenza delle attivazioni dei moduli (ADR047)
    // Ogni giorno alle 00:08 (Europe/Rome), tracciato da runJob (ADR039)
    const expireModules = () =>
      runJob('auth.module-expiry', 'Scadenza attivazioni moduli', async () => {
        const n = await moduleActivationService.expireEnded();
        return n === 0 ? 'nessuna attivazione scaduta' : `${n} attivazioni passate a scaduto`;
      });
    cron.schedule('8 0 * * *', expireModules, { timezone: 'Europe/Rome' });
    console.log('   ✅ Cron job scadenza moduli registrato (ogni giorno alle 00:08 Europe/Rome)');
    if (process.env.CRON_RUN_ON_START === 'true') void expireModules();

    // 5.4 CRON JOB — promemoria delle scadenze dei moduli (2026-12-10)
    // Ogni giorno alle MODULI_PROMEMORIA_ORA (9, Europe/Rome), dopo la scadenza notturna
    const moduleReminderService = new ModuleReminderService(TenantModule, Tenant, Module, Account, Role, ModuleReminder);
    const remindModules = () =>
      runJob('auth.module-reminders', 'Promemoria scadenze moduli', async () => {
        const e = await moduleReminderService.esegui();
        const totale = e.inviati + e.falliti + e.senzaDestinatari;
        return totale === 0
          ? 'nessun promemoria dovuto'
          : `${e.inviati} mandati, ${e.falliti} non riusciti (si riprova domani), ${e.senzaDestinatari} senza destinatari`;
      });
    cron.schedule(`0 ${oraPromemoria()} * * *`, remindModules, { timezone: 'Europe/Rome' });
    console.log(`   ✅ Cron job promemoria moduli registrato (ogni giorno alle ${oraPromemoria()}:00 Europe/Rome)`);
    if (process.env.CRON_RUN_ON_START === 'true') void remindModules();

    // 6. CRITICO: Registra error handlers DOPO le route!
    console.log('\n [APP] Fase 9: Registrazione error handlers (404, 500)');
    server.setupErrorHandlers();

    console.log(' Error handlers registrati!');

    // 7. Avvia server HTTP
    console.log('\n [APP] Fase 10: Avvio server HTTP');
    app.listen(config.port, () => {
      console.log(`\n ${config.serviceName} avviato con successo!`);
      console.log(` Server: http://localhost:${config.port}`);
      console.log(` Database: ${config.database.name}@${config.database.host}`);
      console.log(` Moduli: auth`);
      console.log(` Pronto per ricevere richieste!\n`);

      console.log(' Test suggeriti:');
      console.log(' curl http://localhost:3001/');
      console.log(' curl http://localhost:3001/health');
      console.log(
        '   curl -X POST http://localhost:3001/auth/register -H "Content-Type: application/json" -d \'{"email":"test@edg.com"}\''
      );
      console.log('');
    });

    // Graceful shutdown handlers
    const handleShutdown = async (signal: string) => {
      console.log(`\n Shutdown graceful in corso (${signal})...`);
      try {
        await databaseManager.close();
        console.log(' Servizio terminato correttamente');
        process.exit(0);
      } catch (error) {
        console.error(' Errore durante shutdown:', error);
        process.exit(1);
      }
    };

    process.on('SIGTERM', () => handleShutdown('SIGTERM'));
    process.on('SIGINT', () => handleShutdown('SIGINT'));
  } catch (error) {
    console.error(" [APP] Errore durante l'avvio:", error);
    process.exit(1);
  }
};

// Avvia il server
startServer();

export default server;
