# Teichat Environment Variables Reference

This document covers the environment variables Teichat reads today. It includes both variables consumed directly by the app and helper variables used by the included Docker Compose setup.

If you are looking for runtime settings such as feature flags, model catalogs, or registration policy, start with [`configuration.md`](configuration.md). Those values live in Postgres and are managed from the admin panel unless you intentionally enable legacy file mode.

## Where Env Vars Fit

In practice, environment variables handle four kinds of data:

- application identity and signing secrets
- infrastructure connections such as Postgres, Redis, and object storage
- third-party integration credentials
- provider API keys referenced by endpoint records in the admin panel

Some values are required for any real deployment. Others are optional and only matter if you turn on a related feature or use the provided `docker-compose.yml`.

## Core App And Auth

| Variable | Required | What it does |
| --- | --- | --- |
| `APP_URL` | Yes | Primary base URL for the app. Used for auth URL resolution and metadata generation. Typical value: `https://chat.example.com`. |
| `NEXT_PUBLIC_APP_URL` | No | Optional public-facing override for client-visible URL resolution. If set, it takes precedence over `APP_URL`. |
| `AUTH_SECRET` | Yes | Main auth secret for NextAuth. Teichat prefers this over `APP_SECRET` for auth secret resolution. |
| `APP_SECRET` | Yes | General signing secret used outside the auth-secret path. Teichat still expects this even when `AUTH_SECRET` is set. |
| `NEXTAUTH_SECRET` | No | Compatibility fallback used by signed token generation when `APP_SECRET` is missing. It should not be treated as the primary Teichat secret. |
| `USE_LEGACY_CONFIG` | No | When truthy, Teichat reads runtime configuration directly from `teichat.yml` instead of Postgres and blocks admin edits to general settings, endpoints, and models. Accepted truthy values are `1`, `true`, `yes`, and `on`. |
| `DATABASE_URL` | Yes | PostgreSQL connection string used by Prisma and the direct Postgres pool. Typical value: `postgresql://user:password@host:5432/teichat`. |

## Endpoint API Keys

Endpoint records stored in the admin panel point at env var names through their `keyEnv` field. That means Teichat does not have a fixed allowlist of provider key names. If an endpoint says its credential lives in `OPENROUTER_API_KEY`, Teichat reads `process.env.OPENROUTER_API_KEY` at runtime.

Common examples include `OPENROUTER_API_KEY`, `OPENAI_API_KEY`, and `OLLAMA_API_KEY`, but any env var name can be used as long as it matches the endpoint's `keyEnv` value. If a required key is missing, requests to that endpoint may fail or be rejected by the provider.

## Optional Auth Providers

| Variable | Required | What it does |
| --- | --- | --- |
| `HUGGINGFACE_CLIENT_ID` | Only if enabled | Enables Hugging Face OAuth login when paired with `HUGGINGFACE_CLIENT_SECRET`. |
| `HUGGINGFACE_CLIENT_SECRET` | Only if enabled | Secret for Hugging Face OAuth login. |

Hugging Face sign-in is exposed only when both values are present.

## Search Integration

| Variable | Required | What it does |
| --- | --- | --- |
| `TAVILY_API_KEY` | Only if search is enabled | Enables the built-in web search backend. If search is requested without this key, the tool reports that search is unavailable. |
| `TAVILY_API_URL` | No | Optional override for the Tavily search endpoint. Defaults to `https://api.tavily.com/search`. |

## Redis

| Variable | Required | What it does |
| --- | --- | --- |
| `REDIS_URL` | No | Redis connection string. If unset, Teichat degrades gracefully and health checks report Redis as `not_configured` instead of failing startup. |

## S3-Compatible Storage

These variables control upload storage and read paths.

### Primary names

| Variable | Required | What it does |
| --- | --- | --- |
| `S3_ENDPOINT` | If uploads are enabled | S3-compatible endpoint URL, such as MinIO or another object store. |
| `S3_BUCKET` | If uploads are enabled | Bucket name used for uploads. |
| `S3_REGION` | If uploads are enabled | Region value passed to the S3 client. If neither `S3_REGION` nor `REGION` is set, Teichat falls back to `auto`. |
| `S3_ACCESS_KEY_ID` | If uploads are enabled | Access key for the S3-compatible backend. |
| `S3_SECRET_ACCESS_KEY` | If uploads are enabled | Secret key for the S3-compatible backend. |

### Compatibility aliases

| Alias | Primary variable |
| --- | --- |
| `ENDPOINT` | `S3_ENDPOINT` |
| `BUCKET` | `S3_BUCKET` |
| `REGION` | `S3_REGION` |
| `ACCESS_KEY_ID` | `S3_ACCESS_KEY_ID` |
| `SECRET_ACCESS_KEY` | `S3_SECRET_ACCESS_KEY` |

Teichat prefers the `S3_*` names and only falls back to the alias names if the primary names are missing. The S3 client also forces path-style URLs, which makes local MinIO-style deployments behave more reliably.

## Code Execution

These variables enable the Daytona-backed code execution integration.

| Variable | Required | What it does |
| --- | --- | --- |
| `DAYTONA_API_KEY` | One auth path required | API-key-based authentication for Daytona. |
| `DAYTONA_JWT_TOKEN` | One auth path required | JWT-based authentication alternative. |
| `DAYTONA_ORGANIZATION_ID` | Depends on auth path | Required together with `DAYTONA_JWT_TOKEN`, and optionally used with `DAYTONA_API_KEY`. |
| `DAYTONA_API_URL` | No | Optional Daytona API base URL override. |
| `DAYTONA_TARGET` | No | Optional Daytona target selection. |

Code execution stays unavailable unless Teichat can authenticate with Daytona. The current code accepts either `DAYTONA_API_KEY`, or the pair `DAYTONA_JWT_TOKEN` and `DAYTONA_ORGANIZATION_ID`.

## Anti-Bot / Turnstile

| Variable | Required | What it does |
| --- | --- | --- |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Only if enabled | Cloudflare Turnstile site key exposed to the client. |
| `TURNSTILE_SECRET_KEY` | Only if enabled | Cloudflare Turnstile server-side verification secret. |

Turnstile is considered enabled only when both values are present. If either value is missing, verification is bypassed and Teichat behaves as if Turnstile is disabled.

## Docker Compose Helper Variables

These variables are used by the included [`docker-compose.yml`](../docker-compose.yml). They are deployment conveniences, not part of the application runtime contract unless your own deployment tooling maps them into runtime env vars.

| Variable | Used by |
| --- | --- |
| `POSTGRES_USER` | Postgres service definition and the app container's derived `DATABASE_URL` in Docker Compose |
| `POSTGRES_PASSWORD` | Postgres service definition and the app container's derived `DATABASE_URL` in Docker Compose |
| `POSTGRES_DB` | Postgres service definition and the app container's derived `DATABASE_URL` in Docker Compose |
| `MINIO_ROOT_USER` | MinIO container and the app container's derived S3 credentials |
| `MINIO_ROOT_PASSWORD` | MinIO container and the app container's derived S3 credentials |
| `TEICHAT_PORT` | Docker Compose port publishing for the app |
| `MINIO_API_PORT` | Docker Compose port publishing for the MinIO API |
| `MINIO_CONSOLE_PORT` | Docker Compose port publishing for the MinIO console |

## Recommended Minimum

For most deployments, the practical minimum is `APP_URL`, `AUTH_SECRET`, `APP_SECRET`, `DATABASE_URL`, and at least one provider API key referenced by a configured endpoint. Add `REDIS_URL` if you are running Redis, the `S3_*` variables if uploads are enabled, and `TAVILY_API_KEY` if search is enabled.

## Development Example

The current example file is [`../.env.example`](../.env.example). It includes local defaults for Postgres, Redis, MinIO, and a few example provider keys. It is a good starting point for development, but it should still be reviewed before use in any shared or production environment.
