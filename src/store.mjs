export function storage(db, namespace, fallback={}) {
  return {
    async get(key) {
      const r=await db.prepare('SELECT value FROM kv WHERE namespace=? AND key=?').bind(namespace,key).first();
      return r ? JSON.parse(r.value) : (Object.hasOwn(fallback,key) ? structuredClone(fallback[key]) : null);
    },
    async setJSON(key, value, options={}) {
      const sql=options.onlyIfNew
        ? 'INSERT OR IGNORE INTO kv(namespace,key,value,updated_ms) VALUES(?,?,?,?)'
        : 'INSERT INTO kv(namespace,key,value,updated_ms) VALUES(?,?,?,?) ON CONFLICT(namespace,key) DO UPDATE SET value=excluded.value,updated_ms=excluded.updated_ms';
      const r=await db.prepare(sql).bind(namespace,key,JSON.stringify(value),Date.now()).run();
      return {modified:!!r.meta?.changes};
    },
    async list({prefix='' }={}) {
      // The application only uses literal, internal prefixes.
      const r=await db.prepare('SELECT key FROM kv WHERE namespace=? AND substr(key,1,?)=? ORDER BY key').bind(namespace,prefix.length,prefix).all();
      return {blobs:r.results.map(x=>({key:x.key}))};
    }
  };
}
