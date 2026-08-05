'use strict';

class AuditService {
  constructor(store, { now = () => Date.now() } = {}) {
    this.store = store;
    this.now = now;
  }

  record(entry = {}) {
    const row = {
      id: `audit_${this.now()}_${Math.random().toString(36).slice(2, 8)}`,
      ts: new Date(this.now()).toISOString(),
      ...entry,
    };
    delete row.apiKey;
    delete row.authorization;
    return this.store.append('audit', row, 1000);
  }

  list(limit = 50) {
    const size = Math.max(1, Math.min(200, Number(limit) || 50));
    return this.store.read('audit', []).slice(-size).reverse();
  }
}

module.exports = { AuditService };
