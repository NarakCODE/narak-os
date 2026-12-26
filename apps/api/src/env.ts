import type { AppDb } from '@personal-os/db';
import type { SessionUser, WorkspaceSummary } from '@personal-os/shared';

export interface Env {
  ASSETS?: Fetcher;
  DATABASE_URL: string;
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
  APP_ORIGIN?: string;
  OWNER_EMAIL: string;
  DEFAULT_TIMEZONE?: string;
  GITHUB_CLIENT_ID: string;
  GITHUB_CLIENT_SECRET: string;
  R2_ACCOUNT_ID?: string;
  R2_BUCKET_NAME?: string;
  R2_ACCESS_KEY_ID?: string;
  R2_SECRET_ACCESS_KEY?: string;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_WEBHOOK_SECRET?: string;
  TELEGRAM_ALLOWED_USER_IDS?: string;
}

export interface AppVariables {
  requestId: string;
  /** Set by requireSession; public routes must not read it. */
  db: AppDb;
  /** Set by requireWorkspace; only `/api/workspaces/:workspaceId` routes may read it. */
  workspace: WorkspaceSummary;
  sessionUser: SessionUser | null;
  sessionId: string | null;
}

export type AppEnv = {
  Bindings: Env;
  Variables: AppVariables;
};
