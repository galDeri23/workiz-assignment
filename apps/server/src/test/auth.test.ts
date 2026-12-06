import { describe, expect, it } from 'vitest';
import { makeApp } from './helpers';

describe('POST /auth/login', () => {
  it('returns a 7-day token for the right credentials', async () => {
    const app = await makeApp();
    const res = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: ' TECH@Workiz.com ', password: 'secret-pass' },
    });
    expect(res.statusCode).toBe(200);
    const { token, expiresAt } = res.json();
    expect(token).toMatch(/^ey/);
    const days = (Date.parse(expiresAt) - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(6.9);
    expect(days).toBeLessThanOrEqual(7);
  });

  it('rejects a wrong password with 401', async () => {
    const app = await makeApp();
    const res = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'tech@workiz.com', password: 'nope' },
    });
    expect(res.statusCode).toBe(401);
    expect(res.json().error.code).toBe('invalid_credentials');
  });

  it('returns field errors for invalid input', async () => {
    const app = await makeApp();
    const res = await app.inject({ method: 'POST', url: '/auth/login', payload: { email: 'x' } });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toMatchObject({
      code: 'validation_error',
      fields: { email: 'Enter a valid email', password: 'Enter your password' },
    });
  });

  it('rate limits repeated attempts', async () => {
    const app = await makeApp();
    const attempt = () =>
      app.inject({
        method: 'POST',
        url: '/auth/login',
        payload: { email: 'tech@workiz.com', password: 'nope' },
      });
    for (let i = 0; i < 10; i++) await attempt();
    const res = await attempt();
    expect(res.statusCode).toBe(429);
    expect(res.json().error.code).toBe('rate_limited');
  });
});

describe('protected routes', () => {
  it('reject requests without a token', async () => {
    const app = await makeApp();
    const res = await app.inject({ method: 'GET', url: '/stats' });
    expect(res.statusCode).toBe(401);
    expect(res.json().error.code).toBe('unauthorized');
  });

  it('reject a forged token', async () => {
    const app = await makeApp();
    const res = await app.inject({
      method: 'GET',
      url: '/stats',
      headers: { authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.bad' },
    });
    expect(res.statusCode).toBe(401);
  });
});

describe('misc', () => {
  it('GET /health checks Redis', async () => {
    const app = await makeApp();
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.json()).toEqual({ status: 'ok', redis: 'ok' });
  });

  it('unknown routes return the error shape', async () => {
    const app = await makeApp();
    const res = await app.inject({ method: 'GET', url: '/nope' });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: { code: 'not_found', message: 'Not found' } });
  });
});
