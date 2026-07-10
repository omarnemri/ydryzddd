# SecureChat

A team chat app with signup/login, an admin approval workflow, and channel-based messaging.

## Run & Operate

- Two workflows run this app: `artifacts/secure-chat: web` (frontend, Vite) and `artifacts/api-server: API Server` (Express + Socket.IO backend). Both are already configured and running.
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` (Postgres connection string), `SESSION_SECRET` (session signing secret) — both already set.
- The API server stores sessions in a `user_sessions` Postgres table (via `connect-pg-simple`, created manually — see Gotchas). `PORT` and `BASE_PATH` are injected automatically by the artifact workflows.
- On first boot with an empty DB, the API server seeds a default admin account (`admin@securechat.local`) with a randomly generated password, logged once to the API Server workflow console. Check that log or reset the password if you need to log in as admin.

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

_Populate as you build — short repo map plus pointers to the source-of-truth file for DB schema, API contracts, theme files, etc._

## Architecture decisions

_Populate as you build — non-obvious choices a reader couldn't infer from the code (3-5 bullets)._

## Product

_Describe the high-level user-facing capabilities of this app once they exist._

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- The `user_sessions` table is NOT in the Drizzle schema and is NOT created by `connect-pg-simple`'s auto-create (disabled on purpose — it silently no-ops under the esbuild ESM bundle). It was created once via manual SQL. If the DB is ever reset, recreate it:
  ```sql
  CREATE TABLE "user_sessions" (
    "sid" varchar NOT NULL COLLATE "default",
    "sess" json NOT NULL,
    "expire" timestamp(6) NOT NULL
  );
  ALTER TABLE "user_sessions" ADD CONSTRAINT "user_sessions_pkey" PRIMARY KEY ("sid");
  CREATE INDEX "IDX_user_sessions_expire" ON "user_sessions" ("expire");
  ```

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
