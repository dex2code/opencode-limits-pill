# GUI

The GUI part watches the routed session's selected model and shows the status pill, details
dialog, and settings page.

- `definition.ts` declares the global `settings` store and English copy.
- `setup.ts` composes the RPC status client, catalog, target runtime, dialog lifecycle,
  `ComposerPill`, and `SettingsPage`. Only the routed session shows a pill; unsupported
  providers and missing models stay hidden and schedule no refresh.
- `status-client.ts` caches the provider catalog per RPC client and decodes every response.
  Malformed output and transport failures become the fixed generic failure.
- `pill.ts` is the pure state-to-`ComposerPillView` projection. `retrieving` has no `run`.
- `dialog.tsx` renders loaded, failed, and stale content in plain text. The footer Close
  button uses `autofocus`; host-initiated closes unmount the content and restore focus to the
  still-connected pill element, otherwise to the prompt input.
- `settings.tsx` validates the draft before writing and keeps the previous stored value on
  rejection.

GUI code never imports provider implementations or parses provider-specific values.
