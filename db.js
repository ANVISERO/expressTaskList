import { spawn } from 'node:child_process';

// psql quotes :'name' as a SQL literal. User input is never part of a command.
export function query(url, statement, params = {}) {
  const connection = URL.parse(url);
  if (!connection || !['postgres:', 'postgresql:'].includes(connection.protocol)) {
    throw new Error('Нужен PostgreSQL URL');
  }
  const env = {
    PATH: process.env.PATH, HOME: process.env.HOME,
    PGHOST: connection.hostname.replace(/^\[|\]$/g, ''), PGPORT: connection.port || '5432',
    PGDATABASE: decodeURIComponent(connection.pathname.slice(1)), PGUSER: decodeURIComponent(connection.username),
    PGPASSWORD: decodeURIComponent(connection.password), PGSSLMODE: connection.searchParams.get('sslmode') || 'require',
    PGCLIENTENCODING: 'UTF8', PGCONNECT_TIMEOUT: '5', PGGSSENCMODE: 'disable'
  };
  const rootCert = connection.searchParams.get('sslrootcert');
  if (rootCert) env.PGSSLROOTCERT = rootCert;
  const bindings = Object.entries(params).map(([name, value]) => {
    env['TASK_' + name] = String(value);
    return '\\getenv ' + name + ' TASK_' + name;
  });
  const sql = ["SET TIME ZONE 'UTC';", 'SET statement_timeout = 8000;', ...bindings, statement].join('\n');
  return new Promise((resolve, reject) => {
    const child = spawn('psql', ['-XqAtw', '-v', 'ON_ERROR_STOP=1'], {
      env, stdio: ['pipe', 'pipe', 'ignore'], timeout: 15000
    });
    let output = '';
    child.stdout.setEncoding('utf8').on('data', chunk => { output += chunk; });
    child.on('error', reject);
    child.stdin.on('error', reject);
    child.on('close', code => {
      if (code !== 0) return reject(new Error('PostgreSQL unavailable'));
      try { resolve(output.trim() ? JSON.parse(output) : null); }
      catch (error) { reject(error); }
    });
    child.stdin.end(sql + '\n');
  });
}

export function taskStore(url, owner) {
  const run = (sql, params) => query(url, sql, { owner, ...params });
  const match = `id = :'id'::uuid AND "ownerLogin" = :'owner'`;
  return {
    list: runId => run(`SELECT coalesce(json_agg(t ORDER BY "createdAt", id), '[]')
      FROM todo.tasks t WHERE "ownerLogin" = :'owner' AND "runId" = :'runId';`, { runId }),
    get: id => run(`SELECT row_to_json(t) FROM todo.tasks t WHERE ${match};`, { id }),
    create: ({title, runId}) => run(`INSERT INTO todo.tasks AS t ("ownerLogin", title, "runId")
      VALUES (:'owner', :'title', :'runId') RETURNING row_to_json(t);`, { title, runId }),
    update(id, patch) {
      const sets = [];
      if (Object.hasOwn(patch, 'title')) sets.push("title = :'title'");
      if (Object.hasOwn(patch, 'done')) sets.push("done = :'done'::boolean");
      return run(`UPDATE todo.tasks t SET ${sets.join(', ')} WHERE ${match} RETURNING row_to_json(t);`, { id, ...patch });
    },
    remove: id => run(`DELETE FROM todo.tasks WHERE ${match} RETURNING to_json(true);`, { id })
  };
}
