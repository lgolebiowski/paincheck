import express, { type Express } from 'express';
import { createRouter, MAX_BODY_BYTES, type RouterDeps } from './router';

/** Local development server: Express adapter over the shared router. */
export function createApp(
  deps: RouterDeps,
  vapidPublicKey: string,
  now: () => number = Date.now,
): Express {
  const app = express();
  app.use(express.json({ limit: MAX_BODY_BYTES }));
  const route = createRouter(deps, async () => vapidPublicKey, now);

  app.all('/api/{*splat}', (req, res, next) => {
    route({
      method: req.method, path: req.path, body: req.body as unknown,
      patientId: req.header('x-patient-id') ?? null, staffKey: req.header('x-staff-key') ?? null, adminKey: req.header('x-admin-key') ?? null,
    })
      .then(({ status, body }) => (body === undefined ? res.status(status).end() : res.status(status).json(body)))
      .catch(next);
  });
  return app;
}
