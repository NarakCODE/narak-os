import { betterAuth } from 'better-auth';
import { APIError } from 'better-auth/api';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { passkey } from '@better-auth/passkey';
import { createDb, schema } from '@personal-os/db';
import { DEFAULT_TIMEZONE, generateId } from '@personal-os/shared';
import type { Env } from './env';

function isAllowedOwnerEmail(email: string | undefined, ownerEmail: string | undefined): boolean {
  if (!email || !ownerEmail) return false;
  return email.trim().toLowerCase() === ownerEmail.trim().toLowerCase();
}

export function isAuthConfigured(env: Env): boolean {
  return Boolean(
    env.DATABASE_URL &&
      env.BETTER_AUTH_SECRET &&
      env.BETTER_AUTH_URL &&
      env.OWNER_EMAIL &&
      env.GITHUB_CLIENT_ID &&
      env.GITHUB_CLIENT_SECRET,
  );
}

export function createAuth(env: Env) {
  const db = createDb(env.DATABASE_URL);
  const authUrl = new URL(env.BETTER_AUTH_URL);
  const appOrigin = env.APP_ORIGIN ?? env.BETTER_AUTH_URL;
  const trustedOrigins = Array.from(new Set([env.BETTER_AUTH_URL, appOrigin]));

  return betterAuth({
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    trustedOrigins,
    database: drizzleAdapter(db, {
      provider: 'pg',
      schema: {
        user: schema.user,
        session: schema.session,
        account: schema.account,
        verification: schema.verification,
        passkey: schema.passkey,
      },
    }),
    user: {
      additionalFields: {
        timezone: {
          type: 'string',
          required: false,
          defaultValue: env.DEFAULT_TIMEZONE ?? DEFAULT_TIMEZONE,
        },
      },
    },
    socialProviders: {
      github: {
        clientId: env.GITHUB_CLIENT_ID,
        clientSecret: env.GITHUB_CLIENT_SECRET,
        scope: ['read:user', 'user:email'],
      },
    },
    plugins: [
      passkey({
        rpID: authUrl.hostname,
        rpName: 'Personal OS',
        origin: appOrigin,
      }),
    ],
    advanced: {
      database: {
        generateId: () => generateId(),
      },
      useSecureCookies: authUrl.protocol === 'https:',
    },
    databaseHooks: {
      user: {
        create: {
          before: async (createdUser) => {
            if (!createdUser.emailVerified || !isAllowedOwnerEmail(createdUser.email, env.OWNER_EMAIL)) {
              throw new APIError('FORBIDDEN', {
                message: 'Registration is restricted to the configured owner account.',
              });
            }
            return { data: createdUser };
          },
        },
      },
      session: {
        create: {
          before: async (createdSession) => {
            if (!env.OWNER_EMAIL) {
              throw new APIError('FORBIDDEN', {
                message: 'Owner allowlist is not configured.',
              });
            }
            return { data: createdSession };
          },
        },
      },
    },
  });
}

export type AuthInstance = ReturnType<typeof createAuth>;
