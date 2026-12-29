/* La verifica gira in un thread a parte: una candidatura pesante non blocca il server. */
import { parentPort, workerData } from 'node:worker_threads';
import { verify } from '../src/rules.js';

try {
  parentPort.postMessage({ v: verify(workerData.payload, new Date(workerData.now)) });
} catch (e) {
  parentPort.postMessage({ error: e.message });
}
