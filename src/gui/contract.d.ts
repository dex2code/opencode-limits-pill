// Hand-curated ambient surface of the OpenCode Psychoscript plugin contract (1.21) that the
// window half consumes. The vendor declarations live in
// `node_modules/@opencode/plugin/gui-experimental/opencode.d.ts` — that file also declares
// `declare module "@opencode/plugin"`, which would shadow the real Promise-plugin package
// types for the server half inside a single program, so this shim keeps only the global
// types and globals, with no module declarations. Maintenance: keep in sync with the
// vendor file and the fields we actually use (research §R5–R9, contracts/gui-surface.md).

// Scalars and enums --------------------------------------------------------------------------------

/** The app icon name (vendor: `type IconName = string`). */
type IconName = string

/** A status color for an icon or a pill. */
type Tone = "success" | "warning" | "danger" | "accent"

/** A theme color by meaning or a hex literal. */
type UiColor = string

/** A layout size: points, percent (`"50%"`), or `"full"`. */
type UiSize = number | string

/** The memo version key driving `View.Memo` re-builds. */
type MemoVersion = string | number | boolean

/** Which half of a plugin runs the code. */
type Half = "window" | "app"

/** Why a plugin half goes away. */
type DisposeReason = "quit" | "reload" | "disable" | "window-close"

// UI tree -------------------------------------------------------------------------------------------

/** A node in the declarative UI tree. */
type UiNode = {
  readonly kind: string
}

/** An event delivered to `on*` handlers. */
interface UiEvent {
  readonly kind: string
  readonly key?: string
  readonly text?: string
  readonly value?: string
}

/** A synchronous or async handler for `on*` properties. */
type UiHandler = (event: UiEvent) => unknown

interface UiBoxProps {
  key?: string
  w?: UiSize
  h?: UiSize
  grow?: number
  shrink?: boolean
  pad?: number
  px?: number
  py?: number
  pt?: number
  pr?: number
  pb?: number
  pl?: number
  m?: number
  mx?: number
  my?: number
  direction?: "col" | "row" | "box"
  gap?: number
  align?: "start" | "center" | "end" | "stretch"
  justify?: "start" | "center" | "end" | "between"
  scrollY?: boolean
  scrollX?: boolean
}

interface UiFrameProps extends UiBoxProps {}

interface UiTextProps {
  key?: string
  color?: UiColor
  size?: number
  weight?: "regular" | "medium" | "semibold" | "bold" | number
  wrap?: boolean
  truncate?: boolean
  opacity?: number
}

interface UiButtonProps {
  key?: string
  text?: string
  icon?: IconName
  variant?:
    | "neutral"
    | "contrast"
    | "primary"
    | "ghost"
    | "ghost-muted"
    | "outline"
    | "danger"
    | "submit"
  size?: "small" | "normal" | "large"
  disabled?: boolean
  loading?: boolean
  pressed?: boolean
  onPress?: UiHandler
}

interface UiDialogHeaderProps {
  title: string
  description?: string
}

/**
 * The declarative UI node constructors (`require("@opencode/ui")`). Nodes build host
 * elements directly; there is no virtual DOM. Only the factories this plugin uses are
 * declared.
 */
interface UiLibrary {
  box(props: UiBoxProps, children?: (UiNode | string | number | null | undefined | false)[]): UiNode
  row(props: UiBoxProps, children?: (UiNode | string | number | null | undefined | false)[]): UiNode
  col(props: UiBoxProps, children?: (UiNode | string | number | null | undefined | false)[]): UiNode
  frame(
    props: UiFrameProps,
    children?: (UiNode | string | number | null | undefined | false)[],
  ): UiNode
  divider(props?: { key?: string }): UiNode
  spacer(props?: { key?: string }): UiNode
  text(content: string | number, props?: UiTextProps, ...args: (string | number)[]): UiNode
  icon(name: IconName, props?: { key?: string; color?: UiColor; size?: number }): UiNode
  button(props: UiButtonProps): UiNode
  dialogHeader(props: UiDialogHeaderProps): UiNode
}

/**
 * A render callback's first argument: memoization plus theme facts. Render callbacks must
 * be synchronous.
 */
interface View {
  readonly dark: boolean
  readonly reducedMotion: boolean
  /** Returns the subtree `build` returns and calls `build` again only when `version` changes. */
  Memo(key: string, version: MemoVersion, build: () => UiNode | null | undefined): UiNode | null
  /** Identity helper wrapping a callback for an `on*` property. */
  Handler(callback: UiHandler): UiHandler
}

// Plugin contributions ------------------------------------------------------------------------------

/** What a composer pill receives for one session's composer. */
interface ComposerPillProps {
  readonly sessionId: string
  readonly directory: string
}

/** The capsule a composer pill shows above one session's composer. */
interface ComposerPillView {
  readonly label: string
  readonly icon?: IconName
  readonly tone?: Tone
  readonly title?: string
}

/** A pill in the row above a session's composer. */
interface ComposerPillSpec {
  readonly id: string
  readonly order?: number
  /** What it shows above this session's composer, or nothing. Must be synchronous. */
  show(props: ComposerPillProps): ComposerPillView | null | undefined
  /** Runs on a click when the pill has no menu. */
  run?: (props: ComposerPillProps) => void
}

/** A host-owned modal dialog's props. */
interface DialogProps {
  readonly data?: Record<string, unknown>
}

/** A modal dialog, opened with `Dialog.Open`. */
interface DialogSpec {
  readonly id: string
  readonly title?: string
  readonly size?: "normal" | "tall" | "large" | "x-large" | "small" | "medium"
  render(view: View, props: DialogProps): UiNode | null | undefined
  readonly onDismiss?: () => void
}

/** A contribution the host withdraws when the plugin half goes away. */
interface Contribution {
  /** Removes the contribution now. */
  Withdraw(): void
  /** Asks the host to call the contribution's `show`, `list` or `render` again. */
  Refresh(): void
}

// Signals -------------------------------------------------------------------------------------------

/** One signal connection. */
interface SignalConnection {
  readonly Connected: boolean
  Disconnect(): void
}

/** An event source; connections die with the plugin half. */
interface Signal<T extends unknown[] = []> {
  Connect(callback: (...args: T) => void): SignalConnection
  Once(callback: (...args: T) => void): SignalConnection
  Wait(): Promise<T extends [] ? void : T extends [infer Single] ? Single : T>
}

/** A signal the window half fires itself; `Fire` asks the window to redraw. */
interface ScriptSignal<T extends unknown[] = []> extends Signal<T> {
  Fire(...args: T): void
  Version(): number
}

// Host services (the narrow surface this plugin uses) -----------------------------------------------

/** The session fields the target derivation reads. */
interface HostSession {
  readonly id: string
  readonly providerId?: string
  readonly modelId?: string
  readonly variant?: string
}

/** The composer's selected model. */
interface HostComposerModel {
  readonly providerId: string
  readonly modelId: string
  readonly name: string
  readonly variant?: string
}

/** Which composer picker overlay is open, if any. */
type HostComposerPicker = "agent" | "model" | "effort" | "speed" | "project"

/** The host's session state (`Sessions`). */
interface HostSessionsService {
  Get(sessionId: string, server?: string): HostSession | null
  Routed(): HostSession | null
  readonly Changed: Signal<[HostSession]>
  readonly RoutedChanged: Signal<[HostSession | undefined]>
}

/** The host's composer state (`Composer`). */
interface HostComposerService {
  Model(): HostComposerModel | null
  readonly PickerChanged: Signal<[HostComposerPicker | undefined]>
}

/** A JSON response from the window's OpenCode server. */
interface HostServerResponse {
  readonly ok: boolean
  readonly status: number
  readonly json?: unknown
  readonly text: string
  readonly error?: string
}

/** The OpenCode server this window works with (`Server`). */
interface HostServerService {
  RpcAsync(
    rpcId: string,
    method: string,
    input?: unknown,
    options?: { readonly server?: string; readonly timeout?: number },
  ): Promise<HostServerResponse>
}

/** The host's plugin modal dialogs (`Dialog`). */
interface HostDialogService {
  Open(id: string, data?: Record<string, unknown>): void
  Close(): void
  IsOpen(id: string): boolean
}

/** The lazy host services map. */
interface WindowServices {
  readonly Sessions: HostSessionsService
  readonly Models: unknown
  readonly Server: HostServerService
  readonly Composer: HostComposerService
  readonly Dialog: HostDialogService
}

/** What a window half's setup function receives. */
interface WindowContext {
  readonly id: string
  readonly half: Half
  readonly contract: string
  /** Read-only user-configured options from `opencode.json` (since contract 1.20). */
  readonly options: Readonly<Record<string, unknown>>
  /** A signal this plugin fires itself. */
  CreateSignal<T extends unknown[] = any[]>(): ScriptSignal<T>
  readonly services: WindowServices
  GetService(name: "Sessions"): HostSessionsService
  GetService(name: "Composer"): HostComposerService
  GetService(name: "Server"): HostServerService
  GetService(name: "Dialog"): HostDialogService
  AddComposerPill(spec: ComposerPillSpec): Contribution
  AddDialog(spec: DialogSpec): Contribution
  /** Fires as the half goes away (`"quit"`, `"reload"`, `"disable"`, `"window-close"`). */
  readonly Disposing: Signal<[DisposeReason]>
}

/** The window-half library (`plugin`). */
interface PluginLibrary {
  readonly contract: string
  defineWindow(setup: (ctx: WindowContext) => void): unknown
  defineApp(setup: (ctx: unknown) => void): unknown
}

// Globals -------------------------------------------------------------------------------------------

// The VM provides NO `plugin` / `ui` globals: both libraries come from `require` below.
// Relying on the bare identifiers throws `ReferenceError` in the Psychoscript VM
// (contracts/plugin-manifest.md, observed 2026-12-17).

/**
 * Loads a built-in host module: `require("@opencode/plugin")` → [`PluginLibrary`],
 * `require("@opencode/ui")` → [`UiLibrary`], `@rune/*` and local plugin modules as declared
 * by the host. The real `@opencode/plugin` Promise package is NOT ambient here: the server
 * half imports its real types from node_modules (this shim deliberately declares no module
 * for it).
 */
declare function require(id: "@opencode/plugin"): PluginLibrary
declare function require(id: "@opencode/ui"): UiLibrary
declare function require(id: string): unknown

/** CommonJS module object for plugin entrypoints. */
declare var module: { exports: unknown }
declare var exports: unknown

/** The host-provided console (surfaced in the Plugin Inspector). */
declare var console: {
  log: (...data: unknown[]) => void
  warn: (...data: unknown[]) => void
  error: (...data: unknown[]) => void
}

/** Standard cancellation signal (the host provides `AbortController`/`AbortSignal`). */
interface AbortSignal {
  readonly aborted: boolean
  readonly reason: unknown
  throwIfAborted(): void
  addEventListener(
    type: "abort",
    listener: () => unknown,
    options?: { readonly once?: boolean },
  ): void
  removeEventListener(type: "abort", listener: () => unknown): void
}

declare var AbortSignal: {
  readonly prototype: AbortSignal
  new (): never
  abort(reason?: unknown): AbortSignal
  timeout(milliseconds: number): AbortSignal
  any(signals: Iterable<AbortSignal>): AbortSignal
}

interface AbortController {
  readonly signal: AbortSignal
  abort(reason?: unknown): void
}

declare var AbortController: {
  readonly prototype: AbortController
  new (): AbortController
}

/** Schedules `callback` after `ms` milliseconds on the host frame clock. */
declare function setTimeout<A extends unknown[] = []>(
  callback: (...args: A) => unknown,
  ms?: number,
  ...args: A
): number
declare function clearTimeout(id?: number | null): void
declare function setInterval<A extends unknown[] = []>(
  callback: (...args: A) => unknown,
  ms?: number,
  ...args: A
): number
declare function clearInterval(id?: number | null): void
