import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/server.js';
import { loadConfig } from '../src/config.js';

const url = process.env.TEST_DATABASE_URL;
const adminUrl = process.env.TEST_ADMIN_DATABASE_URL;

describe.skipIf(!url || !adminUrl)('sessão vigente, papéis e isolamento de tenant', () => {
  const tenantA = randomUUID();
  const tenantB = randomUUID();
  const adminA = randomUUID();
  const adminB = randomUUID();
  const adminEmail = 'revogacao-' + adminA + '@example.test';
  let setup: Pool;
  let pool: Pool;
  let app: ReturnType<typeof buildApp>;

  beforeAll(async () => {
    setup = new Pool({ connectionString: adminUrl! });
    pool = new Pool({ connectionString: url! });
    for (const tenant of [tenantA, tenantB]) {
      await setup.query('INSERT INTO tenants (id,nome,slug) VALUES ($1,$2,$3)', [
        tenant,
        'Sessão de teste',
        'revogacao-' + tenant,
      ]);
    }
    await setup.query(
      "INSERT INTO usuarios (id,tenant_id,email,nome,papel) VALUES ($1,$2,$3,'A','admin'), ($4,$5,$6,'B','admin')",
      [adminA, tenantA, adminEmail, adminB, tenantB, 'revogacao-' + adminB + '@example.test'],
    );
    app = buildApp({
      pool,
      logger: false,
      config: loadConfig({ NODE_ENV: 'test', JWT_SECRET: 'test-secret', DATABASE_URL: url! }),
    });
    await app.ready();
  });

  afterAll(async () => {
    await app?.close();
    await pool?.end();
    await setup?.end();
  });

  const token = (sub: string, tenantId: string, role: string) =>
    app.jwt.sign({ sub, tenantId, role });

  const get = (authorization: string) =>
    app.inject({
      method: 'GET',
      url: '/me',
      headers: { authorization: 'Bearer ' + authorization },
    });

  it('aceita a sessão ativa e rejeita combinação de identidade e tenant incorreta', async () => {
    expect((await get(token(adminA, tenantA, 'admin'))).statusCode).toBe(200);
    expect((await get(token(adminB, tenantB, 'admin'))).statusCode).toBe(200);
    const foreign = await get(token(adminA, tenantB, 'admin'));
    expect(foreign.statusCode).toBe(401);
    expect(foreign.json()).toEqual({ error: 'session_revoked' });
  });

  it('revoga um token ainda válido após a desativação e preserva outra empresa', async () => {
    const antigo = token(adminA, tenantA, 'admin');
    try {
      await setup.query('UPDATE usuarios SET ativo=false WHERE id=$1 AND tenant_id=$2', [
        adminA,
        tenantA,
      ]);
      const revoked = await get(antigo);
      expect(revoked.statusCode).toBe(401);
      expect(revoked.json()).toEqual({ error: 'session_revoked' });
      expect((await get(token(adminB, tenantB, 'admin'))).statusCode).toBe(200);
    } finally {
      await setup.query('UPDATE usuarios SET ativo=true WHERE id=$1 AND tenant_id=$2', [
        adminA,
        tenantA,
      ]);
    }
  });

  it('rejeita papel antigo após alteração e permite o papel vigente', async () => {
    const antigo = token(adminA, tenantA, 'admin');
    try {
      await setup.query("UPDATE usuarios SET papel='operador' WHERE id=$1 AND tenant_id=$2", [
        adminA,
        tenantA,
      ]);
      expect((await get(antigo)).statusCode).toBe(401);
      expect((await get(token(adminA, tenantA, 'operador'))).statusCode).toBe(200);
    } finally {
      await setup.query("UPDATE usuarios SET papel='admin' WHERE id=$1 AND tenant_id=$2", [
        adminA,
        tenantA,
      ]);
    }
  });
});
