const LOCAL_HOSTNAMES = new Set(['localhost', '::1']);

function isLoopbackHostname(hostname: string): boolean {
  const normalized = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (LOCAL_HOSTNAMES.has(normalized)) return true;

  const octets = normalized.split('.');
  if (octets.length !== 4 || octets[0] !== '127') return false;
  return octets.every((octet) => /^\d{1,3}$/.test(octet) && Number(octet) <= 255);
}

export function assertDevelopmentDatabaseUrl(databaseUrl: string | undefined): void {
  if (!databaseUrl) throw new Error('DATABASE_URL is required for a committed import.');

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(databaseUrl);
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL connection URL.');
  }

  if (!['postgres:', 'postgresql:'].includes(parsedUrl.protocol)) {
    throw new Error('DATABASE_URL must use PostgreSQL.');
  }

  let databaseName: string;
  try {
    databaseName = decodeURIComponent(parsedUrl.pathname.replace(/^\/+/, ''));
  } catch {
    throw new Error('DATABASE_URL contains an invalid database name.');
  }
  if (databaseName !== 'urban_sentinel_dev') {
    throw new Error('Dataset persistence is restricted to the urban_sentinel_dev database.');
  }
  if (!isLoopbackHostname(parsedUrl.hostname)) {
    throw new Error('Dataset persistence is restricted to a local development database.');
  }
}
