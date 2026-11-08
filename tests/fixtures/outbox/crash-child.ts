// Child process for tests/outbox-crash.int.test.ts. It SIGKILLs itself mid-operation: no finally, no shutdown hook,
// no graceful pg-boss stop, exactly like a process killed by the OOM killer or a host failure.
import { createRuntime, loadConfig } from '@cool-events/adapters';
import { QUEUE, confirmOrder, placeOrder } from './spike.ts';

const [mode, orderId] = process.argv.slice(2) as ['in-transaction' | 'in-handler', string];
const rt = createRuntime(loadConfig({ COOL_EVENTS_MODE: 'test', DATABASE_URL: process.env.DATABASE_URL }), 'web');
const die = () => void process.kill(process.pid, 'SIGKILL');

if (mode === 'in-transaction') {
  // Order row and job are written but the transaction never commits.
  await placeOrder(rt, orderId, async () => die());
} else {
  await rt.ready();
  await rt.boss.work<{ orderId: string }>(QUEUE, async ([job]) => {
    await confirmOrder(rt.deps.db, job!.data.orderId, 'crashed');
    die(); // after the side effect, before pg-boss can mark the job complete
  });
}
