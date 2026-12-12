---
type: Checklist
title: SQL
description: Evaluate whether database access has explicit client, schema, statement, transaction, retry, telemetry, and testing boundaries.
tags: [effect, effect-v4, sql, transaction, schema, repository, database, sqlclient, migrations, savepoints, batch, aftercommit, sqlite, postgres]
status: stable
sources:
  - id: effect-sql
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/ai-docs/src/40_sql/10_basics.ts
    title: Effect 4.2.1 SQL basics
  - id: effect-sql-service-tests
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/sql/pg/typetest/PgClient.tst.ts
    title: Effect 4.2.1 driver-specific service requirement tests
  - id: effect-pg-client
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/sql/pg/src/PgClient.ts
    title: Effect 4.2.1 native PostgreSQL client
  - id: effect-sql-statement
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/sql/Statement.ts
    title: Effect 4.2.1 statement input contracts
  - id: effect-sql-schema
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/sql/SqlSchema.ts
    title: Effect 4.2.1 SQL request encoding and row cardinality
  - id: effect-pg-types
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/sql/pg/src/PgTypes.ts
    title: Effect 4.2.1 PostgreSQL binary codecs
  - id: effect-sql-error
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/sql/SqlError.ts
    title: Effect 4.2.1 SqlError source
  - id: applied-data
    resource: https://github.com/anomalyco/opencode/blob/ea5c269094dd28e5269497f21c37d666747f0b41/packages/core/test/sqlite-node.test.ts
    title: opencode SQLite client and constraint tests at ea5c269 (Effect 4.1.0)
  - id: effect-sql-client
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/sql/SqlClient.ts
    title: Effect 4.2.1 SqlClient lifetime and service contracts
  - id: effect-sql-tests
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/sql/SqlClient.test.ts
    title: Effect 4.2.1 transaction lifetime and post-commit regression tests
  - id: effect-sql-d1
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/sql/d1/src/D1Client.ts
    title: Effect 4.2.1 atomic D1 batches
  - id: effect-sqlite-do-client
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/sql/sqlite-do/src/SqliteClient.ts
    title: Effect 4.2.1 Durable Object SQLite client
  - id: effect-sqlite-do-tests
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/sql/sqlite-do/test/Client.test.ts
    title: Effect 4.2.1 Durable Object transaction regression tests
  - id: effect-sqlite-rollback
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/sql/sqlite-node/test/Client.test.ts
    title: Effect 4.2.1 SQLite rollback regression tests
  - id: effect-migrations
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/sql/Migrator.ts
    title: Effect 4.2.1 migration ordering, locking and failure
  - id: effect-loader
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/sql/MigratorFileSystem.ts
    title: Effect 4.2.1 filesystem migration loader
  - id: applied-migration
    resource: https://github.com/anomalyco/opencode/blob/ea5c269094dd28e5269497f21c37d666747f0b41/packages/core/src/database/migration.ts
    title: opencode migration and transaction handling at ea5c269 (Effect 4.1.0)
generated: { by: codex/gpt-6, at: 2026-12-12T13:59:07Z }
---

# SQL

- [ ] Provide the driver layer at the infrastructure edge. A generic `SqlClient`
  layer cannot satisfy a `PgClient` requirement. Check prepared statement
  support in the deployed pooler.[^effect-sql][^effect-sql-service-tests][^effect-pg-client]
- [ ] Bind values as parameters. Compiled SQL appears in `db.query.text`, so
  keep sensitive data out of literals. Narrow row arrays with
  `Array.isReadonlyArrayNonEmpty` before `sql.insert` or `sql.updateValues`
  where supported.[^effect-sql-statement]
- [ ] Encode inputs and decode rows against the driver's actual representations.
  Test empty and duplicate results. `SqlSchema.findOne` fails on absence,
  `findOneOption` returns `None` and both take only the first row.[^effect-sql-schema][^effect-pg-types]
- [ ] Preserve `SqlError.reason` until the repository or caller can act on it.
  Distinguish a constraint failure from a connection or storage failure.[^effect-sql-error][^applied-data]
- [ ] Enclose dependent writes in one transaction. Finish transaction-bound
  fibers before their transaction or savepoint ends. Test concurrent siblings,
  nested rollback and attempts to reuse the released connection.[^effect-sql-client][^effect-sql-tests]
- [ ] Verify batch atomicity. PostgreSQL, libSQL and D1 have atomic batches.
  Wrap sequential fallback batches in `withTransaction` when required and
  supported.[^effect-sql-client] D1 lacks `withTransaction` support.[^effect-sql-d1]
  Durable Object SQLite needs `storage` for transactions.[^effect-sqlite-do-client][^effect-sqlite-do-tests]
- [ ] Bound retries around the whole repeat-safe transaction for serialization
  errors or deadlocks. A `ConnectionError` can have `isRetryable` set while
  the outcome of `COMMIT` is unknown. Reconcile before replaying writes.[^effect-sql-client][^effect-sql-error]
- [ ] Keep `sql.afterCommit` callbacks short. They run after the outermost
  commit on supported transactions and immediately outside a transaction.
  Persist delivery-critical work in the transaction. Test rolled-back
  savepoints and failed commits.[^effect-sql-client][^effect-sql-tests]
- [ ] Verify recovery on the actual driver. After SQLite rolls back on
  conflict, catch the triggering error and verify that later writes and nested
  transactions still fail inside that transaction.[^effect-sqlite-rollback]
- [ ] Test migrations on fresh and upgraded databases, including partial
  failure. `Migrator` skips IDs at or below the latest applied ID. ClickHouse
  runs outside a transaction. Test `effect/sql/MigratorFileSystem` with
  the deployed `Path` service.[^effect-migrations][^effect-loader][^applied-migration]

[^effect-sql]: [Effect 4.2.1 SQL basics](https://github.com/Effect-TS/effect/blob/effect%404.2.1/ai-docs/src/40_sql/10_basics.ts).

[^effect-sql-service-tests]: [Effect 4.2.1 driver-specific service requirement tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/sql/pg/typetest/PgClient.tst.ts).

[^effect-pg-client]: [Effect 4.2.1 native PostgreSQL client](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/sql/pg/src/PgClient.ts).

[^effect-sql-statement]: [Effect 4.2.1 statement input contracts](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/sql/Statement.ts).

[^effect-sql-schema]: [Effect 4.2.1 SQL request encoding and row cardinality](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/sql/SqlSchema.ts).

[^effect-pg-types]: [Effect 4.2.1 PostgreSQL binary codecs](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/sql/pg/src/PgTypes.ts).

[^effect-sql-error]: [Effect 4.2.1 SqlError source](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/sql/SqlError.ts).

[^applied-data]: [opencode SQLite client and constraint tests at ea5c269 (Effect 4.1.0)](https://github.com/anomalyco/opencode/blob/ea5c269094dd28e5269497f21c37d666747f0b41/packages/core/test/sqlite-node.test.ts).

[^effect-sql-client]: [Effect 4.2.1 SqlClient lifetime and service contracts](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/sql/SqlClient.ts).

[^effect-sql-tests]: [Effect 4.2.1 transaction lifetime and post-commit regression tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/sql/SqlClient.test.ts).

[^effect-sql-d1]: [Effect 4.2.1 atomic D1 batches](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/sql/d1/src/D1Client.ts).

[^effect-sqlite-do-client]: [Effect 4.2.1 Durable Object SQLite client](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/sql/sqlite-do/src/SqliteClient.ts).

[^effect-sqlite-do-tests]: [Effect 4.2.1 Durable Object transaction regression tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/sql/sqlite-do/test/Client.test.ts).

[^effect-sqlite-rollback]: [Effect 4.2.1 SQLite rollback regression tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/sql/sqlite-node/test/Client.test.ts).

[^effect-migrations]: [Effect 4.2.1 migration ordering, locking and failure](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/sql/Migrator.ts).

[^effect-loader]: [Effect 4.2.1 filesystem migration loader](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/sql/MigratorFileSystem.ts).

[^applied-migration]: [opencode migration and transaction handling at ea5c269 (Effect 4.1.0)](https://github.com/anomalyco/opencode/blob/ea5c269094dd28e5269497f21c37d666747f0b41/packages/core/src/database/migration.ts).
