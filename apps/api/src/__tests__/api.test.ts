import { describe, expect, it } from 'vitest';
import { createApp } from '../index';
import type { Env } from '../env';

const baseEnv: Env = {
  DATABASE_URL: '',
  BETTER_AUTH_SECRET: '',
  BETTER_AUTH_URL: 'http://localhost:8787',
  OWNER_EMAIL: 'owner@example.com',
  GITHUB_CLIENT_ID: '',
  GITHUB_CLIENT_SECRET: '',
  TELEGRAM_WEBHOOK_SECRET: 'test-webhook-secret',
  TELEGRAM_ALLOWED_USER_IDS: '42',
};

describe('api boundaries', () => {
  const app = createApp();

  it('serves health without requiring DB credentials and sets security headers', async () => {
    const res = await app.request('/api/health', {}, baseEnv);
    expect(res.status).toBe(200);
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('x-frame-options')).toBe('DENY');
    const json = (await res.json()) as { ok: boolean; authConfigured: boolean };
    expect(json.ok).toBe(true);
    expect(json.authConfigured).toBe(false);
  });

  it('fails closed on unconfigured auth, unknown API routes, and Telegram webhook auth', async () => {
    const bootstrapRes = await app.request('/api/bootstrap', {}, baseEnv);
    expect(bootstrapRes.status).toBe(503);
    const bootstrapJson = (await bootstrapRes.json()) as { error: { code: string } };
    expect(bootstrapJson.error.code).toBe('AUTH_UNCONFIGURED');

    const badWebhook = await app.request(
      '/api/webhooks/telegram',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-telegram-bot-api-secret-token': 'wrong' },
        body: JSON.stringify({ message: { from: { id: 42 }, text: 'hi' } }),
      },
      baseEnv,
    );
    expect(badWebhook.status).toBe(401);

    const disallowedSender = await app.request(
      '/api/webhooks/telegram',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-telegram-bot-api-secret-token': 'test-webhook-secret',
        },
        body: JSON.stringify({ message: { from: { id: 999 }, text: 'nope' } }),
      },
      baseEnv,
    );
    expect(disallowedSender.status).toBe(200);
    expect(await disallowedSender.json()).toEqual({ ok: true, ignored: true });

    const notFound = await app.request('/api/nonexistent', {}, baseEnv);
    expect(notFound.status).toBe(503);
  });
});
