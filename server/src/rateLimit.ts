export class RateLimiter {
  private hits = new Map<string, number[]>();

  constructor(
    private limit = 40,
    private windowMs = 1000,
  ) {}

  allow(id: string, now = Date.now()): boolean {
    const arr = (this.hits.get(id) ?? []).filter((t) => now - t < this.windowMs);
    if (arr.length >= this.limit) {
      this.hits.set(id, arr);
      return false;
    }
    arr.push(now);
    this.hits.set(id, arr);
    return true;
  }

  clear(id: string) {
    this.hits.delete(id);
  }
}
