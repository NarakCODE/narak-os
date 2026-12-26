import { AwsClient } from 'aws4fetch';
import {
  ALLOWED_ATTACHMENT_MIME_PREFIXES,
  MAX_ATTACHMENT_BYTES,
  generateId,
} from '@personal-os/shared';
import type { Env } from '../env';

const SAFE_EXT_RE = /^\.[a-z0-9]{1,8}$/i;

export function isR2Configured(env: Env): boolean {
  return Boolean(
    env.R2_ACCOUNT_ID &&
      env.R2_BUCKET_NAME &&
      env.R2_ACCESS_KEY_ID &&
      env.R2_SECRET_ACCESS_KEY,
  );
}

export function buildAttachmentKey(workspaceId: string, filename: string): string {
  const dotIdx = filename.lastIndexOf('.');
  const rawExt = dotIdx >= 0 ? filename.slice(dotIdx).toLowerCase() : '';
  const ext = SAFE_EXT_RE.test(rawExt) ? rawExt : '';
  return `workspaces/${workspaceId}/attachments/${generateId()}${ext}`;
}

export function assertValidAttachmentMeta(mimeType: string, sizeBytes: number): void {
  if (!ALLOWED_ATTACHMENT_MIME_PREFIXES.includes(mimeType as (typeof ALLOWED_ATTACHMENT_MIME_PREFIXES)[number])) {
    throw new Error('Unsupported MIME type');
  }
  if (!Number.isInteger(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_ATTACHMENT_BYTES) {
    throw new Error('Attachment size exceeds 15 MB limit');
  }
}

export async function presignR2Url(
  env: Env,
  method: 'PUT' | 'GET',
  r2Key: string,
  expiresInSeconds: number = 300,
  contentType?: string,
): Promise<string> {
  if (!isR2Configured(env)) {
    throw new Error('Cloudflare R2 credentials are not configured');
  }
  const client = new AwsClient({
    accessKeyId: env.R2_ACCESS_KEY_ID!,
    secretAccessKey: env.R2_SECRET_ACCESS_KEY!,
    service: 's3',
    region: 'auto',
  });
  const url = new URL(
    `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${encodeURIComponent(env.R2_BUCKET_NAME!)}/${r2Key
      .split('/')
      .map(encodeURIComponent)
      .join('/')}`,
  );
  url.searchParams.set('X-Amz-Expires', String(Math.min(Math.max(expiresInSeconds, 60), 900)));

  const headers = new Headers();
  if (method === 'PUT' && contentType) {
    headers.set('content-type', contentType);
  }
  const signed = await client.sign(
    new Request(url.toString(), { method, headers }),
    { aws: { signQuery: true } },
  );
  return signed.url;
}
