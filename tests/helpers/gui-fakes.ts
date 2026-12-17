import type { SubscriptionState } from "../../src/core/index"
import { renderDetails } from "../../src/gui/dialog"
import type { DialogReason } from "../../src/gui/ports"

const uiLib = createFakeUiLibrary().ui

/**
 * A recorded fake UI node: what the window-half renderers build.
 */
export interface FakeUiNode {
  readonly kind: string
  readonly props: Record<string, unknown>
  readonly children: FakeUiNode[]
  readonly content?: string
}

function node(
  kind: string,
  props: Record<string, unknown>,
  children: FakeUiNode[] = [],
  content?: string,
): FakeUiNode {
  return content === undefined ? { kind, props, children } : { kind, props, children, content }
}

/**
 * A fake `UiLibrary` that records plain nodes. Only the factories the window half uses are
 * implemented; the object is structurally cast to the ambient `UiLibrary`.
 */
export function createFakeUiLibrary(): { ui: UiLibrary } {
  const stack =
    (kind: string) =>
    (props: Record<string, unknown>, children?: FakeUiNode[]): FakeUiNode =>
      node(kind, props ?? {}, children ?? [])
  const fake = {
    box: stack("box"),
    row: stack("row"),
    col: stack("col"),
    frame: stack("frame"),
    text: (content: string | number, props?: Record<string, unknown>): FakeUiNode =>
      node("text", props ?? {}, [], String(content)),
    icon: (name: string, props?: Record<string, unknown>): FakeUiNode =>
      node("icon", { ...(props ?? {}), name }),
    button: (props: Record<string, unknown>): FakeUiNode => node("button", props ?? {}),
    dialogHeader: (props: Record<string, unknown>): FakeUiNode => node("dialogHeader", props ?? {}),
    divider: (): FakeUiNode => node("divider", {}),
    spacer: (): FakeUiNode => node("spacer", {}),
  }
  return { ui: fake as unknown as UiLibrary }
}

/**
 * A fake `View` whose `Memo` rebuilds only when the version changes — the host contract
 * `renderDetails` relies on for in-place dialog updates.
 */
export function createFakeView(): View {
  const versions = new Map<string, number>()
  const cache = new Map<string, FakeUiNode>()
  const fake = {
    dark: false,
    reducedMotion: false,
    Memo: (key: string, version: number, build: () => FakeUiNode | null | undefined): UiNode => {
      if (versions.get(key) === version && cache.has(key)) {
        return cache.get(key) as unknown as UiNode
      }
      versions.set(key, version)
      const built = build() ?? node("empty", {})
      cache.set(key, built)
      return built as unknown as UiNode
    },
    Handler: (handler: unknown) => handler,
  }
  return fake as unknown as View
}

/**
 * Flattens a fake node tree depth-first.
 */
export function flattenFakeUi(node: FakeUiNode): FakeUiNode[] {
  return [node, ...node.children.flatMap(flattenFakeUi)]
}

/**
 * The concatenated text content of a fake node tree (text nodes and button labels).
 */
export function fakeTextContent(node: FakeUiNode): string {
  return flattenFakeUi(node)
    .map((entry) => {
      if (entry.kind === "text") return entry.content ?? ""
      if (entry.kind === "button" || entry.kind === "dialogHeader") {
        return typeof entry.props.text === "string"
          ? entry.props.text
          : typeof entry.props.title === "string"
            ? entry.props.title
            : ""
      }
      return ""
    })
    .join("")
}

/**
 * Renders `renderDetails` against the fakes and exposes the accessors the provider
 * integration tests assert on: the whole-container text, the dialog header title, and the
 * body text block.
 */
export function renderDetailsCompat(
  state: SubscriptionState | (() => SubscriptionState),
  formatTime: (milliseconds: number) => string = () => "30.12.2026, 12:00",
): {
  container: { readonly textContent: string }
  readonly dialogTitle: string
  textBlock: () => { readonly textContent: string } | undefined
} {
  const resolve = (): SubscriptionState => (typeof state === "function" ? state() : state)
  const render = (): FakeUiNode =>
    renderDetails(
      uiLib,
      createFakeView(),
      { revision: 1, state: resolve(), inFlight: false, target: undefined },
      {
        refresh: () => undefined,
        close: () => undefined,
        formatLastUpdate: formatTime,
      },
    ) as unknown as FakeUiNode
  render()
  return {
    container: {
      get textContent(): string {
        return fakeTextContent(render())
      },
    },
    get dialogTitle(): string {
      const header = flattenFakeUi(render()).find((entry) => entry.kind === "dialogHeader")
      return header !== undefined && typeof header.props.title === "string"
        ? header.props.title
        : ""
    },
    textBlock: () => {
      const parts = flattenFakeUi(render())
        .filter((entry) => entry.kind === "text")
        .map((entry) => (typeof entry.content === "string" ? entry.content : ""))
      return parts.length === 0 ? undefined : { textContent: parts.join("\n") }
    },
  }
}

/**
 * A recording `DialogPort`.
 */
export class FakeDialogPort {
  readonly opened: DialogReason[] = []
  closed = 0

  open(request: { readonly reason: DialogReason }): void {
    this.opened.push(request.reason)
  }

  close(): void {
    this.closed += 1
  }
}
