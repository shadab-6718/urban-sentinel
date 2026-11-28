import { Response } from 'express';

export function formatISTDate(iso: string | Date): string {
  const date = typeof iso === 'string' ? new Date(iso) : iso;
  const parts = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).formatToParts(date);
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  return `${d}-${m}-${y}`;
}

export function formatISTTime(iso: string | Date): string {
  const date = typeof iso === 'string' ? new Date(iso) : iso;
  const formatted = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
  return `${formatted} IST`;
}

export function formatISTDateTime(iso: string | Date): string {
  return `${formatISTDate(iso)} ${formatISTTime(iso)}`;
}

/**
 * Generalizes coordinates to ~500m grid precision for unauthorized viewers
 * on sensitive categories (e.g. Women Safety, Assault).
 */
export function generalizeCoordinate(lat: number, lng: number): { latitude: number; longitude: number; generalized: boolean } {
  const grid = 0.005; // ~550m in Telangana
  return {
    latitude: Number((Math.round(lat / grid) * grid).toFixed(4)),
    longitude: Number((Math.round(lng / grid) * grid).toFixed(4)),
    generalized: true,
  };
}

export function sendSuccess<T>(res: Response, data: T, meta?: Record<string, unknown>, status = 200) {
  return res.status(status).json({
    success: true,
    data,
    meta: {
      timezone: 'Asia/Kolkata',
      ...meta,
    },
  });
}

export function sendError(
  res: Response,
  status: number,
  code: string,
  message: string,
  details?: unknown
) {
  return res.status(status).json({
    success: false,
    error: {
      code,
      message,
      ...(details ? { details } : {}),
    },
  });
}

export function toCsv(headers: string[], rows: Array<Array<string | number | boolean | null | undefined>>): string {
  const escape = (val: string | number | boolean | null | undefined) => {
    const str = val === null || val === undefined ? '' : String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  return [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
}
