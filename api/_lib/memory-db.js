// In-memory stand-in for the few MongoDB calls the API uses (SPEC.md 14.11):
// findOne, find().sort().limit().toArray(), insertOne, updateOne ($set, $inc,
// $setOnInsert, upsert), updateMany ($set), deleteOne, deleteMany, createIndex (unique), and
// db.command({ ping }). Used by tests and `scripts/dev-api.mjs --memory`.
// Filters support plain equality on top-level fields, and { field: { $in: [...] } }.

const clone = (v) => structuredClone(v);
const matches = (doc, filter = {}) => Object.entries(filter).every(([k, v]) => (
  v && typeof v === 'object' && Array.isArray(v.$in) ? v.$in.includes(doc[k]) : doc[k] === v));

class DuplicateKeyError extends Error {
  constructor(field) {
    super(`E11000 duplicate key error (${field})`);
    this.code = 11000;
  }
}

function makeCollection() {
  const docs = new Map();
  const unique = [];

  function checkUnique(doc, ignoreId) {
    for (const { fields, partialType } of unique) {
      if (fields.some((f) => doc[f] === undefined)) continue;
      if (partialType && typeof doc[fields[0]] !== partialType) continue;
      for (const other of docs.values()) {
        if (other._id !== ignoreId && fields.every((f) => other[f] === doc[f])) throw new DuplicateKeyError(fields.join(','));
      }
    }
  }

  function applyUpdate(doc, update, inserting) {
    const next = { ...doc };
    for (const [k, v] of Object.entries(update.$set ?? {})) next[k] = clone(v);
    for (const [k, v] of Object.entries(update.$inc ?? {})) next[k] = (next[k] ?? 0) + v;
    if (inserting) for (const [k, v] of Object.entries(update.$setOnInsert ?? {})) next[k] = clone(v);
    return next;
  }

  return {
    async createIndex(keys, options = {}) {
      if (options.unique) {
        const fields = Object.keys(keys);
        const partialType = options.partialFilterExpression?.[fields[0]]?.$type ?? null;
        unique.push({ fields, partialType });
      }
      return Object.keys(keys).join('_');
    },
    async findOne(filter) {
      for (const doc of docs.values()) if (matches(doc, filter)) return clone(doc);
      return null;
    },
    find(filter) {
      let list = [...docs.values()].filter((d) => matches(d, filter));
      const cursor = {
        sort(spec) {
          const [[field, dir]] = Object.entries(spec);
          list = [...list].sort((a, b) => (a[field] > b[field] ? dir : a[field] < b[field] ? -dir : 0));
          return cursor;
        },
        limit(n) {
          list = list.slice(0, n);
          return cursor;
        },
        async toArray() {
          return list.map(clone);
        },
      };
      return cursor;
    },
    async insertOne(doc) {
      if (docs.has(doc._id)) throw new DuplicateKeyError('_id');
      checkUnique(doc, undefined);
      docs.set(doc._id, clone(doc));
      return { insertedId: doc._id };
    },
    async updateOne(filter, update, { upsert = false } = {}) {
      for (const [id, doc] of docs) {
        if (!matches(doc, filter)) continue;
        const next = applyUpdate(doc, update, false);
        checkUnique(next, id);
        docs.set(id, next);
        return { matchedCount: 1, modifiedCount: 1, upsertedCount: 0 };
      }
      if (!upsert) return { matchedCount: 0, modifiedCount: 0, upsertedCount: 0 };
      const created = applyUpdate({ ...filter }, update, true);
      checkUnique(created, undefined);
      docs.set(created._id, created);
      return { matchedCount: 0, modifiedCount: 0, upsertedCount: 1 };
    },
    async updateMany(filter, update) {
      let n = 0;
      for (const [id, doc] of docs) {
        if (!matches(doc, filter)) continue;
        docs.set(id, applyUpdate(doc, update, false));
        n += 1;
      }
      return { matchedCount: n, modifiedCount: n };
    },
    async deleteOne(filter) {
      for (const [id, doc] of docs) {
        if (matches(doc, filter)) {
          docs.delete(id);
          return { deletedCount: 1 };
        }
      }
      return { deletedCount: 0 };
    },
    async deleteMany(filter) {
      let n = 0;
      for (const [id, doc] of [...docs]) {
        if (matches(doc, filter)) {
          docs.delete(id);
          n += 1;
        }
      }
      return { deletedCount: n };
    },
    /** Test helper (not a MongoDB method): every stored document. */
    _all() {
      return [...docs.values()].map(clone);
    },
  };
}

export function createMemoryDb() {
  const collections = new Map();
  return {
    collection(name) {
      if (!collections.has(name)) collections.set(name, makeCollection());
      return collections.get(name);
    },
    async command(cmd) {
      if (cmd?.ping) return { ok: 1 };
      throw new Error('Unsupported command in memory db.');
    },
  };
}
