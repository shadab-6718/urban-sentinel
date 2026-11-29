import { PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';
import path from 'path';
import {
  persistCleanedDatasetBatch,
  prepareCleanedDatasetBatch,
} from '../integrations/cleanedDatasetImport';

dotenv.config({ path: path.resolve(__dirname, '..', '..', '.env') });

function assertDevelopmentDatabase(databaseUrl: string | undefined): void {
  if (!databaseUrl) throw new Error('DATABASE_URL is required for a committed import.');
  let databaseName: string;
  try {
    databaseName = decodeURIComponent(new URL(databaseUrl).pathname.replace(/^\/+/, ''));
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL connection URL.');
  }
  if (databaseName !== 'urban_sentinel_dev') {
    throw new Error('Dataset persistence is restricted to the urban_sentinel_dev database.');
  }
}

function sanitizeError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.replace(/(postgres(?:ql)?:\/\/)[^:@/]+(?::[^@/]*)?@/gi, '$1[redacted]@');
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const help = args.includes('--help');
  const commit = args.includes('--commit');
  const unexpectedArgs = args.filter((argument) => argument !== '--help' && argument !== '--commit');
  if (unexpectedArgs.length) throw new Error(`Unknown argument: ${unexpectedArgs[0]}`);
  if (help) {
    console.log('Usage: npm run datasets:preview | npm run datasets:import');
    console.log('Preview validates source files only. Import persists only to urban_sentinel_dev.');
    return;
  }

  const dataDirectory = path.resolve(__dirname, '..', '..', '..', 'urban_sentinel_cleaned_data');
  const batch = await prepareCleanedDatasetBatch(dataDirectory);
  console.log(JSON.stringify({
    mode: commit ? 'commit' : 'preview',
    batchSha256: batch.batchSha256,
    files: batch.datasets.map(({ fileName, fileSha256, rowCount }) => ({ fileName, fileSha256, rowCount })),
    summary: batch.summary,
  }, null, 2));

  if (!commit) {
    console.log('Preview only: no database connection or writes were made.');
    return;
  }

  assertDevelopmentDatabase(process.env.DATABASE_URL);
  const prisma = new PrismaClient();
  try {
    const result = await persistCleanedDatasetBatch(prisma, batch);
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(`Dataset import failed: ${sanitizeError(error)}`);
  process.exitCode = 1;
});
