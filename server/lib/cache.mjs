/**
 * Simple bounded TTL cache with stale fallback support.
 */
export class TtlCache {
  constructor(maxEntries = 300) {
    this.maxEntries = maxEntries;
    this.map = new Map();
  }

  get(key) {
    const entry = this.map.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) return null;
    // Refresh recency
    this.map.delete(key);
    this.map.set(key, entry);
    return entry.value;
  }

  getStale(key) {
    const entry = this.map.get(key);
    return entry ? entry.value : null;
  }

  set(key, value, ttlMs = 10 * 60 * 1000) {
    if (this.map.has(key)) this.map.delete(key);
    else if (this.map.size >= this.maxEntries) {
      const oldest = this.map.keys().next().value;
      if (oldest !== undefined) this.map.delete(oldest);
    }
    this.map.set(key, { value, expiresAt: Date.now() + ttlMs });
    return value;
  }

  async getOrFetch(key, ttlMs, fetcher) {
    const fresh = this.get(key);
    if (fresh !== null) return fresh;
    try {
      const value = await fetcher();
      this.set(key, value, ttlMs);
      return value;
    } catch (err) {
      const stale = this.getStale(key);
      if (stale !== null) return stale;
      throw err;
    }
  }
}

export const sharedCache = new TtlCache(400);
