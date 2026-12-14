# Quickstart: Moonshot Balance Adapters

Feature: `/specs/004-moonshot-balance-adapters/spec.md` · Date: 2026-12-14

Validation guide for the two Moonshot pay-as-you-go adapters (`moonshotai`,
`moonshotai-cn`). Automated validation needs no live credentials or network access; a
manual live check is optional and requires one prepaid key per platform.

## Prerequisites

- Bun 1.4.5+, Node.js ≥ 22.12 (repo toolchain).
- No OpenCode installation or Moonshot account required for automated tests.

## Automated validation

Run the full quality gate (typecheck, lint, dependency boundaries, unit + contract
tests, build):

```bash
bun run verify
```

Run only the new adapter's suites:

```bash
bun run test -- tests/contract/moonshot-adapter.test.ts
bun run test -- tests/unit/providers/moonshot
bun run test -- tests/unit/providers/production-catalog.test.ts
bun run test -- tests/unit/providers/extensibility.test.ts
```

Confirm the package guard ships the new module (allowlist + required entry files):

```bash
bun run pack:check
```

### Expected outcomes

- All existing suites pass unchanged (no foundation behavior changed).
- Contract suite passes twice (once per platform instance): single-line pill text,
  `ProviderAdapterError` on expected failures, abort honored, secrets absent from
  error output.
- Unit suites pin, per platform: exact pill text (`$49.58894` / `¥49.58894`), the
  `Insufficient balance` boundary at available = 0, the exact modal block
  (`USD`/`CNY` heading, `Available balance:`/`Voucher balance:`/`Cash balance:`,
  `Sufficient for API calls: Yes|No`), negative cash (`-$2.5`), full-precision
  amounts, and the five safe failure messages with each platform's display name.
- Production catalog resolves four adapters: `deepseek`, `zai-coding-plan`,
  `moonshotai`, `moonshotai-cn`; Kimi For Coding IDs never match.
- Package guard includes `src/providers/moonshot/` in the tarball.

## Manual live verification (optional)

Requires one valid prepaid key per platform (global keys from the global platform only,
China keys from the China platform — they are mutually isolated).

1. Connect both providers in OpenCode:

   ```bash
   opencode auth login   # select "Moonshot AI", paste global key
   opencode auth login   # select "Moonshot AI (China)", paste China key
   ```

   An environment-provided `MOONSHOT_API_KEY` is also accepted as the active
   connection for either provider.

2. Select a Moonshot model of the global platform (`/models` → a `moonshotai` model).
   - Expected: after the retrieving state, the pill shows the global balance, e.g.
     `$49.58894`; opening the pill shows the `USD` block with available/voucher/cash
     lines and `Sufficient for API calls: Yes`.
3. Select a Moonshot model of the China platform.
   - Expected: the pill shows the China balance with `¥` and the modal heading `CNY`;
     never the global platform's figure or currency.
4. Negative-path checks (any platform):
   - Revoke the key (or disconnect the provider) → next refresh fails; the pill keeps
     the last balance (stale) and the modal shows the platform's
     "API key is not configured …" or "rejected the API key …" reason.
   - Disconnect the network → the modal shows "<Moonshot AI [ (China)]> is temporarily
     unavailable. Try again later." within ~10 seconds.
5. Cross-platform isolation: configure only the global key, select a China-platform
   model → HTTP 401 → "Moonshot AI (China) rejected the API key. Reconnect the Moonshot
   AI (China) provider in OpenCode."
6. Insufficient balance: draw the account down to 0 (or observe an empty account) →
   the pill shows `Insufficient balance` (loaded state, still openable) and the modal
   ends with `Sufficient for API calls: No`.

## Validation record

Recorded by the implementation run on 2026-12-14:

- `bun run verify` — PASS (typecheck: `tsc --noEmit` clean; Biome check clean; dependency-cruiser
  clean; Vitest: 44 files, 442 tests passed; `vite build` produced `dist/gui-experimental.cjs`,
  12.80 kB).
- `bun run pack:check` — PASS: `Package check passed: 55 files, built-in DeepSeek, Z.AI
  Coding Plan, and Moonshot adapters included, no fixture or unexpected production adapters.`
- Moonshot suites: `tests/contract/moonshot-adapter.test.ts` (10 tests, the contract suite run
  once per platform) and `tests/unit/providers/moonshot/` (balance, format, client, adapter,
  adapter-failures, status-integration) all pass as part of the full run.
- Live validation — **PERFORMED (partially)** on 2026-12-14 with the key configured for the
  official `moonshotai` provider in this OpenCode installation. The key was read from the local
  credential store into memory only and never printed; output contained balances and safe error
  messages exclusively. A throwaway script drove this repository's real adapter pipeline with
  the production `fetch` (no mocks):
  - Global platform: live `GET https://api.moonshot.ai/v1/users/me/balance` → loaded payload
    `pillText: $4.96198`, `detailText` exactly `USD` / `Available balance: $4.96198` /
    `Voucher balance: $0` / `Cash balance: $4.96198` / blank line / `Sufficient for API calls:
    Yes`; `detailTitle` omitted; secret-leak check clean. (The `$0` voucher rendering confirms
    the shortest-exact-decimal rule for a JSON number `0`.)
  - Cross-platform isolation: the global key sent to the China endpoint → HTTP 401 mapped to
    `ProviderAdapterError code=moonshotai-cn.credential_rejected` with the exact platform
    message and no cause attached.
  - Missing credential: China instance with no configured key →
    `moonshotai-cn.credential_missing` with the exact platform message.
  - Not performed: the China-platform success path (no `moonshotai-cn` key is configured).
  - Visual Desktop check — **PERFORMED** on 2026-12-14: the OpenCode config was temporarily
    pointed at this repository (`plugins: [{"package": "/Users/dexen/Projects/opencode-limits-pill"}]`),
    OpenCode Desktop was restarted, and the Moonshot pill live check passed (confirmed by the
    user; the local worktree plugin loaded and rendered the `moonshotai` balance as expected).
    Revert by restoring `"plugins": ["opencode-limits-pill"]`.
- Secrets: no API key, authorization header, or raw body was copied into code, logs, chat, or
  this document at any point.

## References

- Contract (ports, validation, display, failures): `contracts/moonshot-balance.md`
- Data model (wire/domain/display/failure tables): `data-model.md`
- Spec: `../spec.md`
