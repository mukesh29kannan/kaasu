/**
 * Initializes a single-node Replica Set (rs0) on an existing local MongoDB instance
 * (no Docker or mongosh required).
 *
 * Prerequisite: Local mongod must have replication enabled in mongod.cfg:
 *   replication:
 *     replSetName: "rs0"
 */
import mongoose from 'mongoose';

const uri = 'mongodb://127.0.0.1:27017/admin?directConnection=true';

async function main() {
  console.log('Connecting to local MongoDB at 127.0.0.1:27017...');
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  const admin = mongoose.connection.db.admin();

  try {
    const status = await admin.command({ replSetGetStatus: 1 });
    console.log(`Replica set "${status.set}" is already initialized and healthy!`);
    console.log(
      'Set your .env.local MONGODB_URI to:\n  mongodb://127.0.0.1:27017/kaasu?replicaSet=rs0&directConnection=true',
    );
    await mongoose.disconnect();
    return;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);

    if (msg.includes('not running with --replSet')) {
      console.error(
        '\nYour local MongoDB service is currently running in standalone mode (without --replSet).\n' +
          'Enable replica set mode (zero Docker, keeps all existing data):\n\n' +
          '1. Open your MongoDB config file as Administrator (usually C:\\Program Files\\MongoDB\\Server\\<version>\\bin\\mongod.cfg)\n' +
          '2. Add these 2 lines:\n\n' +
          'replication:\n' +
          '  replSetName: "rs0"\n\n' +
          '3. Restart the Windows MongoDB service (Admin PowerShell):\n' +
          '   Restart-Service MongoDB\n\n' +
          '4. Re-run:\n' +
          '   npm run db:init-rs\n',
      );
      await mongoose.disconnect();
      process.exit(1);
    }

    if (msg.includes('no replset config has been received') || msg.includes('NotYetInitialized')) {
      console.log('Initializing single-node replica set "rs0"...');
      await admin.command({
        replSetInitiate: {
          _id: 'rs0',
          members: [{ _id: 0, host: '127.0.0.1:27017' }],
        },
      });
      console.log('\nReplica set "rs0" initialized successfully!');
      console.log(
        'Set your .env / .env.local MONGODB_URI to:\n  mongodb://127.0.0.1:27017/kaasu?replicaSet=rs0&directConnection=true',
      );
      await mongoose.disconnect();
      return;
    }

    throw err;
  }
}

main().catch(async (err) => {
  console.error('Failed to initialize replica set:', err instanceof Error ? err.message : err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
