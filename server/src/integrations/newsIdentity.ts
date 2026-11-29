import { createHash } from 'crypto';

export function newsContentHash(url: string): string {
  return createHash('sha256').update(url).digest('hex').slice(0, 24);
}
