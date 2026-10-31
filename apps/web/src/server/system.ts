import 'server-only';
import { can, checkHealth, getSystemStatus, requestDiagnosticEmail } from '@opengather/domain';
import { currentActor, runtime } from './runtime';

export { ForbiddenError, WORKER_STALE_AFTER_MS, type ServiceState, type SystemStatus } from '@opengather/domain';

export const health = () => checkHealth(runtime().deps);
export const loadSystemStatus = () => getSystemStatus(runtime().deps, currentActor());
export const queueDiagnosticEmail = () => requestDiagnosticEmail(runtime().deps, currentActor());
export const diagnosticsVisible = () => can(currentActor(), 'system.viewDiagnostics', runtime().deps.mode);
export const mailCaptureUrl = () => runtime().config.mailCaptureUiUrl;
