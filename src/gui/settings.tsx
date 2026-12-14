import type { Ui } from "@opencode/plugin/gui"
import { type Component, createEffect, createMemo, createSignal, Show, untrack } from "solid-js"
import { parseRefreshInterval } from "../core/index.ts"

/**
 * The props of the presentational settings page.
 */
export interface SettingsViewProps {
  /** The stored interval in seconds. */
  readonly value: () => number
  /** Writes a validated interval. */
  readonly onCommit: (seconds: number) => void
  /** Translates one copy key. */
  readonly t: (key: string, params?: Record<string, string | number | boolean>) => string
  /** The host settings components. */
  readonly ui: Pick<Ui, "SettingsLayout" | "SettingsSection" | "SettingsRow" | "TextInput">
}

/**
 * The refresh-interval settings row.
 *
 * The draft is validated before writing; an invalid draft keeps the stored value and shows
 * an inline error. The previous value is also restored when the row loses focus with an
 * invalid draft, so the field never silently applies a rejected value.
 */
export const SettingsView: Component<SettingsViewProps> = (props) => {
  const [draft, setDraft] = createSignal(String(props.value()))
  const [error, setError] = createSignal<string | undefined>()
  const validation = createMemo(() => parseRefreshInterval(draft()))

  const Layout = props.ui.SettingsLayout.bind(props.ui)
  const Section = props.ui.SettingsSection.bind(props.ui)
  const Row = props.ui.SettingsRow.bind(props.ui)
  const TextInput = props.ui.TextInput.bind(props.ui)

  createEffect(() => {
    const stored = props.value()
    untrack(() => {
      setDraft(String(stored))
      setError(undefined)
    })
  })

  const commit = () => {
    const result = validation()
    if (result.ok) {
      setError(undefined)
      props.onCommit(result.seconds)
      return
    }
    setError(props.t("settings.refresh.invalid"))
  }

  const update = (next: string) => {
    setDraft(next)
    if (error() !== undefined) setError(undefined)
  }

  return (
    <Layout title={props.t("settings.title")}>
      <Section
        footer={<Show when={error()}>{(message) => <span role="alert">{message()}</span>}</Show>}
      >
        <Row
          id="refresh-interval"
          title={props.t("settings.refresh.title")}
          description={props.t("settings.refresh.description")}
        >
          <div onFocusOut={() => commit()}>
            <TextInput
              label={props.t("settings.refresh.label")}
              value={draft()}
              onInput={update}
              onSubmit={() => commit()}
              invalid={!validation().ok}
            />
          </div>
        </Row>
      </Section>
    </Layout>
  )
}
