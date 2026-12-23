import type { Handler } from '@netlify/functions';
import { getMissingEnvVars, isGcpConfigured } from './shared/gcp.js';
import { isAdminConfigured, json } from './shared/security.js';

export const handler: Handler = async () => {
  const missing = getMissingEnvVars();
  return json(200, {
    ok: isGcpConfigured(),
    gcpConfigured: isGcpConfigured(),
    missingEnvVars: missing,
    adminEnabled: isAdminConfigured(),
    serverTime: new Date().toISOString(),
  });
};

