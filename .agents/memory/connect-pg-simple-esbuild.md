---
name: connect-pg-simple + esbuild ESM bundling
description: connect-pg-simple's createTableIfMissing silently fails when the server is bundled to ESM with esbuild (as in the api-server artifact build).
---

`connect-pg-simple`'s `_rawEnsureSessionStoreTable` reads a `.sql` file via `__dirname` at runtime. When esbuild bundles the api-server to a single ESM file (per its `build.mjs`), `__dirname` is not defined for that internal call (even though the project's own banner polyfills `__dirname` for top-level code, the library's inlined function still throws inside the bundle). The failure happens inside an unawaited promise chain, so it does not surface as a request error — sessions are created and a `Set-Cookie` is sent, but nothing persists, so every subsequent request looks logged-out.

**Why:** Cost significant debugging time because the symptom (session not recognized) looked like a cookie/CORS bug, not a table-creation bug — no table existed and no error was logged.

**How to apply:** When using `connect-pg-simple` (or any similar library that lazily creates its own schema via `__dirname`-relative file reads) in an esbuild-bundled ESM server, set `createTableIfMissing: false` and create the sessions table manually via a one-time SQL migration/psql command instead of relying on the library's runtime table creation.

**Side effect:** because `user_sessions` is never declared in the Drizzle schema, `drizzle-kit push` treats it as an untracked/extraneous table and prompts an interactive "drop table" confirmation — which fails outright in this non-TTY environment (`Interactive prompts require a TTY terminal`). For any future schema change, apply the diff via manual `psql`/SQL (e.g. `ALTER TABLE ... ADD COLUMN`) instead of running `drizzle-kit push`, or the push will error out before applying anything.
