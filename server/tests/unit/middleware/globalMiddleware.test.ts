import express from 'express';
import request from 'supertest';
import { applyGlobalMiddleware } from '../../../src/middleware/globalMiddleware';

function appWithMiddleware(): express.Application {
  const app = express();
  applyGlobalMiddleware(app, { bodyParser: false });
  app.get('/csp-probe', (_req, res) => res.status(200).send('ok'));
  return app;
}

describe('applyGlobalMiddleware CSP', () => {
  it('allows Amap JS API script sources in script-src', async () => {
    const res = await request(appWithMiddleware()).get('/csp-probe');
    const csp = String(res.headers['content-security-policy'] || '');

    expect(csp).toContain('https://webapi.amap.com');
    expect(csp).toContain('https://restapi.amap.com');
    expect(csp).toContain('https://mapplugin.amap.com');
    expect(csp).toContain('https://*.amap.com');
  });

  it('allows Amap REST and tile hosts in connect-src', async () => {
    const res = await request(appWithMiddleware()).get('/csp-probe');
    const csp = String(res.headers['content-security-policy'] || '');

    expect(csp).toContain('https://restapi.amap.com');
    expect(csp).toContain('https://*.amap.com');
    expect(csp).toContain('https://*.is.autonavi.com');
  });
});
