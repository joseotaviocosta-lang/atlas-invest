/* eslint-disable no-console */
/** APP-23D-R3B-R3 — verified logical backup of the owner database. */
import { createDatabaseBackup } from '@atlas/database';

async function main(): Promise<void> {
  const databaseUrl =
    process.env.ATLAS_OWNER_DB_URL ??
    'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public';
  const result = await createDatabaseBackup({
    databaseUrl,
    label: process.env.ATLAS_BACKUP_LABEL ?? 'r3b_r3',
  });
  console.log(
    JSON.stringify(
      {
        filePath: result.filePath,
        checksum: result.checksum,
        checksumPath: result.checksumPath,
        sizeBytes: result.sizeBytes,
        database: result.database,
        timestamp: result.timestamp,
        metadataPath: result.metadataPath ?? null,
      },
      null,
      2,
    ),
  );
  if (result.sizeBytes <= 0) {
    throw new Error('Backup file is empty');
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
