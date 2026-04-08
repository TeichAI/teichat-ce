# Legacy `teichat.yml` Reference

`teichat.yml` is the older runtime configuration format. It still matters in two situations: when you are importing an older deployment into the database-backed config system, and when you deliberately run with `USE_LEGACY_CONFIG=true`.

For new installs, prefer the current configuration model described in [`configuration.md`](configuration.md). That path keeps runtime settings in Postgres and treats environment variables as the place for secrets and deployment credentials.

## Full Shape

```yaml
auth:
  registration: false
  guestMode: true

features:
  search: true
  code_execution: true
  uploads: true

company_order:
  - "OpenAI"
  - "Anthropic"
  - "Google"

endpoints:
  - name: "OpenRouter"
    url: "https://openrouter.ai/api/v1"
    key_env: "OPENROUTER_API_KEY"
    models:
      - id: "openai/gpt-4o-mini"
        display_name: "GPT-4o mini"
        thinking: false
        vision: true
        stealth: false
        privacyWarning: false
        noAuth: false
        legacy: false
        new: false
        company: "OpenAI"
        company_logo: "/icons/openai.png"
        description: "Fast general-purpose model"

title:
  endpoint: "OpenRouter"
  model: "openai/gpt-4o-mini"
```

The file is read from the project root as `teichat.yml`. If Teichat sees that file on first boot and the database does not yet contain runtime config, it imports the contents once. If `USE_LEGACY_CONFIG` is enabled, Teichat reads this file directly at runtime and shows the admin runtime sections as read-only.

## Top-Level Keys


| Key             | Required | Type             | Notes                                                                                   |
| --------------- | -------- | ---------------- | --------------------------------------------------------------------------------------- |
| `auth`          | Yes      | object           | Authentication and sign-up policy.                                                      |
| `features`      | No       | object           | Feature flags for search, code execution, and uploads. Omitted keys default to enabled. |
| `company_order` | No       | array of strings | Controls company group ordering in the model picker.                                    |
| `endpoints`     | Yes      | array of objects | Declares model providers and the models available from each one.                        |
| `title`         | No       | object           | Enables AI-generated chat titles for new chats.                                         |


## `auth`

The `auth` section controls who can get into the app and whether self-service registration is available.

### `auth.registration`


| Type    | Required | Default |
| ------- | -------- | ------- |
| boolean | Yes      | None    |


When `true`, the public registration route is enabled. When `false`, new user self-signup is blocked, but the first-run onboarding flow still works and can create the initial super user.

### `auth.guestMode`


| Type    | Required | Default |
| ------- | -------- | ------- |
| boolean | No       | `true`  |


When `true` or omitted, unauthenticated visitors can use the chat UI with models marked `noAuth: true`, subject to the usual guest limitations. When `false`, the app sends guests to the login page and the chat API rejects unauthenticated requests.

The legacy key `guest_mode` is still read when `guestMode` is omitted; if both are set, `guestMode` wins.

Example:

```yaml
auth:
  registration: false
  guestMode: true
```

## `features`

The `features` section controls optional product capabilities. This section is optional, and each flag defaults to enabled unless it is explicitly set to `false`.

### `features.search`


| Type    | Required | Default |
| ------- | -------- | ------- |
| boolean | No       | `true`  |


Controls whether chat requests can enable the built-in search tool. If omitted, search remains available.

### `features.code_execution`


| Type    | Required | Default |
| ------- | -------- | ------- |
| boolean | No       | `true`  |


Controls whether chat requests can enable the code execution tool. If omitted, code execution remains available.

### `features.uploads`


| Type    | Required | Default |
| ------- | -------- | ------- |
| boolean | No       | `true`  |


Controls whether file uploads are available in the UI and upload APIs. If omitted, uploads remain available.

Example:

```yaml
features:
  search: true
  code_execution: false
  uploads: true
```

## `company_order`


| Type             | Required | Default    |
| ---------------- | -------- | ---------- |
| array of strings | No       | empty list |


`company_order` controls the order of company sections in the model selector. It does not create companies by itself; it only affects sorting for models that already declare a `company`.

Companies listed here are shown first, in the order provided. Companies not listed here are sorted alphabetically after the configured ones. Models without a `company` value are grouped under `Other`, and that group is placed last.

Example:

```yaml
company_order:
  - "MiniMax"
  - "Google"
  - "Open Router"
```

## `endpoints`

`endpoints` is the core of the file. Each entry defines a provider base URL, the env var name used for its API key, and the models that should appear in the catalog.

### Endpoint Fields


| Field         | Required | Type    | Behavior                                                                                                        |
| ------------- | -------- | ------- | --------------------------------------------------------------------------------------------------------------- |
| `name`        | Yes      | string  | Human-readable provider name. Also used by `title.endpoint`, so keep it stable and unique.                      |
| `url`         | Yes      | string  | Base API URL. Teichat calls `<url>/chat/completions` for chat requests.                                          |
| `key_env`     | Yes      | string  | Name of the env var that stores this endpoint's API key.                                                         |
| `models`      | Yes      | array   | Models exposed for this endpoint.                                                                                |


The current legacy parser expects models to be listed explicitly in `models`. Older `pull_models` examples are outdated and should not be treated as part of the current runtime contract.

Example:

```yaml
endpoints:
  - name: "OpenRouter"
    url: "https://openrouter.ai/api/v1"
    key_env: "OPENROUTER_API_KEY"
    models:
      - id: "google/gemini-2.5-flash"
        display_name: "Gemini 2.5 Flash"
```

## `endpoints[].models`

Each model entry controls both request behavior and how the model appears in the UI.

### Model Fields


| Field            | Required | Type    | Default               | Behavior                                                                               |
| ---------------- | -------- | ------- | --------------------- | -------------------------------------------------------------------------------------- |
| `id`             | Yes      | string  | None                  | Sent as the model identifier in chat requests.                                         |
| `display_name`   | No       | string  | `id`                  | Label shown in the model picker and shared chat views.                                 |
| `thinking`       | No       | boolean | `false`               | Marks the model as reasoning-capable and exposes thinking effort controls.             |
| `vision`         | No       | boolean | `false`               | Marks the model as able to receive image inputs.                                       |
| `stealth`        | No       | boolean | `false`               | Shows the stealth badge and triggers the shared yellow privacy warning banner in chat. |
| `privacyWarning` | No       | boolean | `false`               | Triggers the same yellow warning banner as `stealth`, without the stealth badge.       |
| `noAuth`         | No       | boolean | `false`               | Allows guests to use the model without signing in.                                     |
| `legacy`         | No       | boolean | `false`               | Hides the model by default and moves it behind the "Show legacy models" preference.    |
| `new`            | No       | boolean | `false`               | Shows a `new` badge in the selector.                                                   |
| `company`        | No       | string  | `Other` grouping      | Groups the model under a company section in the selector.                              |
| `company_logo`   | No       | string  | None                  | Logo path or URL shown beside the model in the selector and shared chat metadata.      |
| `description`    | No       | string  | `via <endpoint name>` | Secondary descriptive text shown in the selector.                                      |


### `thinking`

When `thinking: true`, Teichat exposes a thinking-effort selector in the UI. If the user chooses an effort level, the app sends a `thinking` object in the request body with a token budget of `1024` for `low`, `8192` for `medium`, or `32768` for `high`.

### `vision`

When `vision: true`, image attachments can be treated as visible to the model. When it is not enabled, the chat UI warns that images in the conversation will not be visible to the selected model.

### `stealth` and `privacyWarning`

These two flags affect UI warnings. `stealth` adds the stealth badge and also triggers the yellow warning banner in chat. `privacyWarning` triggers that same banner without marking the model as stealth in the selector.

### `noAuth`

When `noAuth: true`, guests can select and use the model when `auth.guestMode` is not `false`. With guest access enabled, Teichat automatically falls back to a `noAuth` model if one exists, and guest users cannot use models that do not have this flag.

### `legacy`

Legacy models are hidden from the default model list. They become visible only when the user enables the "Show legacy models" preference, and they are sorted after non-legacy models within each company section.

Example:

```yaml
models:
  - id: "google/gemini-2.5-flash"
    display_name: "Gemini 2.5 Flash"
    thinking: true
    vision: true
    company: "Google"
    company_logo: "/icons/google.png"
    description: "Fast multimodal reasoning model"
```

## `title`

The optional `title` block enables AI-generated chat titles for new chats.


| Field      | Required | Type   | Behavior                                                             |
| ---------- | -------- | ------ | -------------------------------------------------------------------- |
| `endpoint` | Yes      | string | Must match an existing `endpoints[].name`.                           |
| `model`    | Yes      | string | Model id used to generate a short title from the first user message. |


When `title` is configured, Teichat uses the chosen endpoint and model to asynchronously generate a short title after the first message in a new chat. If the endpoint cannot be found, the title-generation call fails, or the model returns no title, the app simply leaves the chat title unchanged.

Example:

```yaml
title:
  endpoint: "OpenRouter"
  model: "google/gemini-2.5-flash"
```
