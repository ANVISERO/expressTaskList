import express from 'express';
import { createHash, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const digest = value => createHash('sha256').update(value).digest();
const validRun = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(value) && !/\s/.test(value);
const validTitle = value => typeof value === 'string' && !value.includes('\0') &&
  value.isWellFormed() && [...value.trim()].length >= 1 && [...value.trim()].length <= 200;
const error = (res, code, message) => res.status(code).json({error: message});

export function makeApp({login, fullName, token, store}) {
  const app = express();
  app.disable('x-powered-by');
  app.enable('strict routing');
  app.get('/login/', (_req, res) => res.type('text/plain').send(login));
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (!timingSafeEqual(digest(req.get('Authorization') || ''), digest('Bearer ' + token)))
      return error(res, 401, 'Требуется токен');
    next();
  }, express.json({limit: '32kb'}));
  app.get('/api/author/', (_req, res) => res.json({login, fullName}));
  app.param('id', (_req, res, next, id) => {
    if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id) || id.length !== 36)
      return error(res, 400, 'Неверный UUID');
    next();
  });
  const route = handler => (req, res, next) => Promise.resolve(handler(req, res)).catch(next);
  const item = (res, value) => value ? res.json(value) : error(res, 404, 'Дело не найдено');
  app.get('/api/tasks/', route(async (req, res) => {
    if (!validRun(req.query.runId)) return error(res, 400, 'Неверный runId');
    res.json(await store.list(req.query.runId));
  }));
  app.get('/api/tasks/:id/', route(async (req, res) => item(res, await store.get(req.params.id))));
  function fields(req, allowed) {
    const body = req.body;
    return req.is('application/json') && body && typeof body === 'object' && !Array.isArray(body) &&
      Object.keys(body).length && Object.keys(body).every(key => allowed.includes(key));
  }
  app.post('/api/tasks/', route(async (req, res) => {
    if (!fields(req, ['title','runId']) || !validTitle(req.body.title) || !validRun(req.body.runId))
      return error(res, 400, 'Проверьте title и runId');
    res.status(201).json(await store.create({title:req.body.title.trim(), runId:req.body.runId}));
  }));
  app.patch('/api/tasks/:id/', route(async (req, res) => {
    if (!fields(req, ['title','done']) || ('title' in req.body && !validTitle(req.body.title)) ||
        ('done' in req.body && typeof req.body.done !== 'boolean')) return error(res, 400, 'Проверьте title и done');
    const patch = {...req.body};
    if ('title' in patch) patch.title = patch.title.trim();
    item(res, await store.update(req.params.id, patch));
  }));
  app.delete('/api/tasks/:id/', route(async (req, res) => {
    if (await store.remove(req.params.id)) return res.status(204).end();
    error(res, 404, 'Дело не найдено');
  }));
  app.use('/api', (_req,res) => error(res, 404, 'Маршрут не найден'));
  app.use(express.static(fileURLToPath(new URL('./public/', import.meta.url))));
  app.use((err, _req, res, _next) => {
    if (err.status >= 400 && err.status < 500) return error(res, 400, 'Неверное тело запроса');
    error(res, 503, 'База данных недоступна');
  });
  return app;
}
