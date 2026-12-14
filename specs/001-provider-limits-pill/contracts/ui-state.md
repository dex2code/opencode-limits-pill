# Contract: UI State Projection

**Version**: 1
**Feature**: [spec.md](../spec.md)
**Plan**: [plan.md](../plan.md)
**Data model**: [data-model.md](../data-model.md)

## Purpose

This contract fixes how the state machine maps to the `ComposerPill` view and the host
dialog. It keeps the pill free of provider-specific parsing and makes the UI states
testable without Electron.

## Pill projection

```ts
interface ComposerPillView {
  readonly label: string
  readonly icon?: IconName
  readonly tone?: "success" | "warning" | "danger"
  readonly title?: string
  readonly rows?: readonly ComposerPillRow[]
  readonly run?(): void
}
```

| State | `show` result | Click behavior |
|-------|---------------|----------------|
| `hidden` | `undefined` | No pill |
| `retrieving` | `{ label: "Retrieving data...", icon: "status", title: "Retrieving subscription data" }` | No `run`/`menu`; click does nothing |
| `loaded` | `{ label: pillText, icon: "status", title: "Subscription status", run: openDetails }` | Opens the loaded dialog |
| `failed` | `{ label: "Failed to get data!", icon: "circle-x", tone: "danger", title: "Subscription data unavailable", run: openError }` | Opens the error dialog |
| `stale` | `{ label: pillText, icon: "circle-exclamation", tone: "warning", title: "Subscription status (stale)", run: openStale }` | Opens the stale dialog |

Rules:

- The pill is rendered only for the routed session. A cached/non-routed session returns
  `undefined`.
- The provider must be in the catalog; otherwise the pill is hidden.
- The adapter's `pillText` is shown verbatim in `loaded` and `stale`.
- The fixed labels `Retrieving data...` and `Failed to get data!` are the only
  plugin-authored status labels. The stale indication is icon/tone/title, not altered
  adapter text.
- No `run` is provided in `retrieving`; this is the click guard.
- The pill's `title` is an accessible name and must be localized through `ctx.t`.

## Dialog projection

| State | Dialog content | Footer |
|-------|----------------|--------|
| `loaded` | Adapter `detailText` as plain text | Close |
| `failed` | Error `message`, or the fixed fallback `Subscription data could not be retrieved.` when the message is missing or empty, as plain text | Close |
| `stale` | Adapter `detailText` + error `message` + stale note with the last successful time | Close |
| `retrieving` | Not openable | N/A |

If the error message is missing, empty, or whitespace-only, the dialog body is exactly
`Subscription data could not be retrieved.`

Implementation:

- Open with `ctx.dialogs.open((dialog) => <DetailsDialog ... onClose={dialog.close} />)`.
- Render the frame with `ctx.ui.Dialog` (`size: "fit"`), title from `ctx.t`, footer with
  `ctx.ui.Button`.
- The host handles Escape and outside-click dismissal; the footer button calls
  `dialog.close`.
- The dialog closes when the target changes or the controller is disposed.
- The dialog reads the controller state reactively so a successful refresh updates it in
  place. If the state changes to `retrieving`/`hidden` (target change), the dialog closes.
- Text is rendered as text nodes, never Markdown/HTML.
- The dialog's Close button uses `autofocus`, so the dialog receives focus on open. On
  every close path (close control, Escape, outside click, or target change), focus moves
  to the visible pill for the current target while its element is still mounted. When no
  pill is visible, or a session change remounts the session screen so the opening pill
  element is gone, the plugin calls `ctx.screen.current()?.composer.focus()` to move
  focus to the prompt input; the newly mounted pill is not programmatically focused.

## State matrix

The state matrix is closed: these are the only pill and dialog states.

| Pill state | Allowed dialog state | Dialog content |
|------------|----------------------|----------------|
| `hidden` | `closed` | — |
| `retrieving` | `closed` | — (opening is forbidden) |
| `loaded` | `closed` or `loaded` | Adapter `detailText` |
| `failed` | `closed` or `failed` | Error `message` or the fixed fallback |
| `stale` | `closed` or `stale` | Adapter `detailText` + error `message` + stale note |

The matrix defines five pill states and four dialog states (`closed`, `loaded`, `failed`,
`stale`). Every other pill/dialog combination is invalid. Tests MUST cover every allowed
row and both forbidden open combinations (`hidden`/open and `retrieving`/open).

## Settings projection

| Element | Contract |
|---------|----------|
| Settings page | `SettingsPage` with id `settings`, title "Subscription limits", entry `refresh-interval`. |
| Row | `SettingsRow` id `refresh-interval`, title "Refresh interval", description "Seconds between status refreshes (30–3600)." |
| Input | `ctx.ui.TextInput` with a local draft string; default `"180"`; `invalid` while the draft is not a whole number in range. |
| Validation | On submit/blur, parse the draft; reject non-integers, values below 30, and values above 3600; keep the previous store value; show an error in the section footer. |
| Persistence | Write valid values to `ctx.stores.settings.update` / `set`; the store persists across restarts and updates. |
| Controller | Reads the current value after each fetch; the next refresh uses the new interval without a restart. |

## Accessibility and layout

- The pill is keyboard reachable through `ComposerPill`; `loaded`, `failed`, and `stale`
  have `run` and open with Enter/Space. `retrieving` intentionally has no action. Tests
  MUST cover Enter/Space in all three actionable states and the no-op in `retrieving`.
- The dialog uses `ctx.ui.Dialog`; its title is the accessible name, the close button is
  labeled, and Escape/outside-click are host behaviors.
- Focus restoration targets the pill element that opened the dialog while it is still
  mounted. OpenCode 2.5.1 keys the session screen by session, so a session change unmounts
  the pill; focus then moves to the prompt input instead of the newly mounted pill.
- The pill renders at the host's single-line height. For the same session and window
  size, long pill text leaves the pill height and the composer bounding box (width,
  height, and position) identical to the no-pill baseline. The dialog wraps or scrolls.
- The stale state is not conveyed by color alone: the icon and accessible title both
  indicate stale data.

## Test obligations

1. `hidden` returns `undefined`.
2. `retrieving` has the exact label and no `run`.
3. `loaded` uses the adapter text and has a `run`.
4. `failed` uses the exact label and a danger tone.
5. `stale` keeps the adapter text, exposes a stale title/tone, and the dialog note shows
   the last successful time.
6. Dialog content matches the loaded/failed/stale table, including the fixed fallback.
7. Target change closes the dialog and discards the old view.
8. Settings validation rejects 29, 0, 3601, fractions, and non-numeric input.
9. Enter/Space opens the dialog in `loaded`, `failed`, and `stale`; Enter/Space does
   nothing in `retrieving`.
10. Focus enters the dialog on open. On every close path, focus moves to the visible pill
    for the current target while its element is still mounted, or to the prompt input when
    no pill is visible or a session change remounted the session screen.
11. The closed state matrix is covered: every allowed pair is exercised, and `hidden`/
    open and `retrieving`/open are impossible.
