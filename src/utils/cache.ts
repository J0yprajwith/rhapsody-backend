import NodeCache from "node-cache";

const cache = new NodeCache({ stdTTL: 600 });

/** Return the cached value, or work it out once and keep it for ten minutes. */
export const cached = async <T>(key: string, load: () => Promise<T>) => {
  const hit = cache.get<string>(key);
  if (hit !== undefined) return JSON.parse(hit) as T;

  const value = await load();
  cache.set(key, JSON.stringify(value));
  return value;
};

const drop = (prefix: string) =>
  cache.del(cache.keys().filter((key) => key.startsWith(prefix)));

/** Call after anything that changes products, stock or categories. */
export const productsChanged = () => {
  drop("products:");
  drop("admin:");
};

/** Call after anything that changes orders or customers. */
export const statsChanged = () => {
  drop("admin:");
};

export const clearCache = () => cache.flushAll();
