# opencode-limits-pill

**English** | [Русский](README.ru.md)

## What it is

A small status pill for OpenCode Desktop. It sits above the prompt input and shows your
subscription or balance for the model the current session uses. Click it for details;
the pill refreshes itself in the background, and the interval is configurable.

## Supported providers

| Provider            | Billing                                 | Pill                                                                     | Details dialog                                              |
| ------------------- | --------------------------------------- | ------------------------------------------------------------------------ | ----------------------------------------------------------- |
| DeepSeek            | prepaid API balance                     | `$110.00` — one total per currency (joined if there are several), or `Insufficient balance` when DeepSeek reports insufficient funds | the balance for each currency, plus a "Sufficient for API calls: Yes/No" line |
| Z.AI Coding Plan    | personal GLM Coding Plan (Lite/Pro/Max) | `5h usage: 4%` — how much of the 5-hour limit is used                    | your plan tier, the 5-hour and weekly windows with credits used and reset times |
| Moonshot AI         | global Open Platform balance            | `$49.59`, or `Insufficient balance` when the balance is effectively empty | the balance in USD (available / voucher / cash) and whether it is enough for API calls |
| Moonshot AI (China) | the same on the China platform          | `¥49.59`                                                                 | the balance in CNY and whether it is enough for API calls   |

Any other provider — alternate identifiers, proxies, or the Kimi For Coding subscription
providers — gets no pill, and the plugin makes zero requests for it.

## Install, update, remove

```bash
opencode2 plugin add opencode-limits-pill
opencode2 plugin update opencode-limits-pill
opencode2 plugin remove opencode-limits-pill
```

Published on npm as
[opencode-limits-pill](https://www.npmjs.com/package/opencode-limits-pill). `add`
installs the plugin; `update` replaces the code and keeps your configuration; `remove`
leaves nothing behind — no pill, no dialog, no background refresh.

The current release (0.9.0) works on **OpenCode Desktop 2.7.0** (via
`@opencode/plugin@2.7.0`). On an older Desktop release, install the matching version:

- Desktop 2.6.4–2.6.7: `opencode2 plugin add opencode-limits-pill@0.8.1`
- Desktop 2.6.3: `opencode2 plugin add opencode-limits-pill@0.7.0`
- Desktop 2.6.0–2.6.2: `opencode2 plugin add opencode-limits-pill@0.6.0`
- Desktop 2.5.1: `opencode2 plugin add opencode-limits-pill@0.5.0`

## Configure the refresh interval

The pill fetches as soon as it appears, then every 180 seconds by default. To change
that, set `refreshIntervalSeconds` in your opencode.json(c):

```jsonc
{ "plugins": [{ "package": "opencode-limits-pill",
                "options": { "refreshIntervalSeconds": 90 } }] }
```

- Whole seconds, from 30 to 3600.
- A missing or invalid value quietly falls back to 180 s — no error is shown.
- The interval is read once at startup, so a change takes effect after the next app
  start.

## What the pill shows

| State      | What you see |
| ---------- | ------------ |
| Hidden     | the active model's provider is not supported — no pill, and no requests either |
| Retrieving | `Retrieving data...` — the first fetch is running; clicking does nothing yet |
| Loaded     | the provider's value (see above); click opens the details dialog |
| Failed     | `Failed to get data!` — click opens the error dialog |
| Stale      | the last successful value with a warning marker; the dialog adds what went wrong and when the data last updated successfully |

Labels stay on one line (the app truncates them). Clicking the pill — or focusing it and
pressing Enter/Space — opens the dialog in every visible state.

## If something fails

If the very first fetch fails, the pill shows `Failed to get data!`; if a later fetch
fails, the last successful value stays and is marked stale. The dialog explains the
reason in one short message, for example: `DeepSeek rejected the API key. Reconnect the
DeepSeek provider in OpenCode.` Messages never contain your API key, request headers, or
provider response data. Click `Refresh` in the dialog to retry right away; `Close`,
Escape, or an outside click dismisses it.

## Development

Plugin internals and contributor guides live outside this file:

- Module docs: [src/core/README.md](src/core/README.md),
  [src/server/README.md](src/server/README.md), [src/gui/README.md](src/gui/README.md),
  [src/providers/README.md](src/providers/README.md)
- Runtime development guidance: [AGENTS.md](AGENTS.md)
- Feature specifications: [specs/](specs/)

## License

MIT
