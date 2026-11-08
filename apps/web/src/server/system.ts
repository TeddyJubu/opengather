import 'server-only';
import { DEMO_ACCOUNTS, can, checkHealth, getSystemStatus, requestDiagnosticEmail } from '@cool-events/domain';
import { currentActor } from './auth';
import { runtime } from './runtime';

export { ForbiddenError, WORKER_STALE_AFTER_MS, type ServiceState, type SystemStatus } from '@cool-events/domain';

export const health = () => checkHealth(runtime().deps);
export const loadSystemStatus = async () => getSystemStatus(runtime().deps, await currentActor());
export const queueDiagnosticEmail = async () => requestDiagnosticEmail(runtime().deps, await currentActor());
/** Async: always `await` it. An unawaited Promise is truthy and would silently pass a visibility check. */
export const diagnosticsVisible = async () => can(await currentActor(), 'system.viewDiagnostics', runtime().deps.mode);
export const mailCaptureUrl = () => runtime().config.mailCaptureUiUrl;
/** The seeded demo accounts to list on the sign-in page: development only, never in test or production. */
export const demoAccounts = () => (runtime().deps.mode === 'development' ? DEMO_ACCOUNTS : []);
