import { MongoMemoryReplSet } from "mongodb-memory-server-core";

/**
 * Starts a throwaway MongoDB for the test run. Set TEST_MONGO_URI to use one
 * you already have; it must be a replica set, because orders use transactions.
 */
export default async function setup() {
  if (process.env.TEST_MONGO_URI) return;
  const server = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.TEST_MONGO_URI = server.getUri();
  return async () => {
    await server.stop();
  };
}
