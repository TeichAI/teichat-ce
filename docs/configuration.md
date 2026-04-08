# Teichat Configuration

Teichat uses a split configuration model.

- `.env` holds secrets, service URLs, API keys, and deployment-specific credentials.
- Postgres holds the runtime settings that super users manage from `/admin`.
- `teichat.yml` remains available as a legacy format for migration, or as the live runtime source when `USE_LEGACY_CONFIG` is enabled.

That split is intentional. It keeps secrets out of the admin UI while still letting super users change application behavior without editing deployment files.

## What The Admin Panel Owns

The admin panel manages the parts of configuration that describe how Teichat should behave at runtime: registration and guest access, feature flags, endpoint definitions, model metadata, the model used for automatic title generation, and company ordering in the model picker. Those values are stored in Postgres and are shared across the instance. On the Users, Endpoints, and Models tabs you can select one or more rows (including “select all” for the current filtered list) and run actions such as bulk delete.

Endpoint credentials themselves are not stored there. Each endpoint points at an environment variable name such as `OPENROUTER_API_KEY`, and Teichat reads the actual secret from the environment at runtime. Storage credentials, database URLs, OAuth secrets, and optional integration keys also stay in `.env`. See [`environment-variables.md`](environment-variables.md) for the full reference.

## What Happens On First Boot

When Teichat starts and the database does not yet contain runtime configuration, it seeds that configuration automatically.

If `teichat.yml` exists, Teichat imports it once and uses the imported values to create the initial Postgres-backed config. If `teichat.yml` does not exist, Teichat starts from built-in defaults instead:

- registration disabled
- guest mode enabled
- search, uploads, and code execution enabled
- no endpoints or models configured yet

After onboarding, a super user can finish setup from `/admin`.

## Legacy Mode

Set `USE_LEGACY_CONFIG=true` if you want Teichat to keep reading runtime settings directly from `teichat.yml` instead of Postgres. In that mode, the general, endpoints, and models sections in `/admin` become read-only snapshots of the file-backed configuration. User management still works normally from the admin panel.

Legacy mode is mainly for older deployments that are not ready to move runtime settings into the database yet. For new installs, leaving `USE_LEGACY_CONFIG` off is the intended path.

## Migrating From `teichat.yml`

If you already have a legacy `teichat.yml`, you can import it into Postgres manually with:

```bash
npm run migrateConfig
```

If database-backed config already exists and you intentionally want to replace it with the contents of the file, use:

```bash
npm run migrateConfig -- --force
```

This command reads `teichat.yml` from the project root, rewrites the singleton runtime config row in Postgres, recreates the endpoint and model records, and reconnects title generation if the configured title endpoint and model exist in the imported data.

Teichat also attempts the same import automatically on first boot when database-backed runtime config has not been created yet.

## Legacy Example File

[`teichat.yml.example`](../teichat.yml.example) is still included as a migration helper for older deployments. New installs can usually ignore it and configure the app entirely from the admin panel after onboarding.
