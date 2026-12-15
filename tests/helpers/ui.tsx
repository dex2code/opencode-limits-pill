import type {
  Ui,
  UiButtonProps,
  UiDialogProps,
  UiSettingsLayoutProps,
  UiSettingsRowProps,
  UiSettingsSectionProps,
  UiTextInputProps,
} from "@opencode/plugin/gui"
import { en } from "../../src/gui/i18n/en.ts"

/**
 * A minimal dialog frame for presentational tests.
 */
export function Dialog(props: UiDialogProps) {
  return (
    <section data-testid="dialog" data-title={props.title}>
      <h2>{props.title}</h2>
      <div>{props.children}</div>
      <footer>{props.footer}</footer>
    </section>
  )
}

/**
 * A minimal button for presentational tests.
 */
export function Button(props: UiButtonProps) {
  return (
    <button
      type="button"
      data-autofocus={props.autofocus === true ? "true" : "false"}
      data-busy={props.busy === true ? "true" : "false"}
      data-disabled={props.disabled === true ? "true" : "false"}
      onClick={(event) => {
        if (props.busy === true || props.disabled === true) return
        props.onClick?.(event)
      }}
    >
      {props.children}
    </button>
  )
}

/**
 * A minimal settings page frame.
 */
export function SettingsLayout(props: UiSettingsLayoutProps) {
  return (
    <div data-testid="settings-layout" data-title={props.title}>
      <h1>{props.title}</h1>
      {props.children}
    </div>
  )
}

/**
 * A minimal settings section.
 */
export function SettingsSection(props: UiSettingsSectionProps) {
  return (
    <section data-testid="settings-section">
      {props.title === undefined ? null : <h2>{props.title}</h2>}
      {props.children}
      <div data-testid="settings-footer">{props.footer}</div>
    </section>
  )
}

/**
 * A minimal settings row.
 */
export function SettingsRow(props: UiSettingsRowProps) {
  return (
    <div data-testid="settings-row" data-id={props.id}>
      <span>{props.title}</span>
      <span>{props.description}</span>
      {props.children}
    </div>
  )
}

/**
 * A minimal text input.
 */
export function TextInput(props: UiTextInputProps) {
  return (
    <input
      aria-label={props.label}
      value={props.value}
      aria-invalid={props.invalid === true}
      onInput={(event) => props.onInput(event.currentTarget.value)}
      onKeyDown={(event) => {
        if (event.key === "Enter") props.onSubmit?.(props.value)
      }}
    />
  )
}

/**
 * The fake host components used by UI tests.
 */
export const fakeUi: Pick<
  Ui,
  "Dialog" | "Button" | "SettingsLayout" | "SettingsSection" | "SettingsRow" | "TextInput"
> = {
  Dialog,
  Button,
  SettingsLayout,
  SettingsSection,
  SettingsRow,
  TextInput,
}

/**
 * Translates with the production English catalog and interpolates `{{name}}` params.
 */
export function translate(key: string, params?: Record<string, string | number | boolean>): string {
  const template = en[key as keyof typeof en] ?? key
  if (params === undefined) return template
  return template.replace(/\{\{(\w+)\}\}/g, (_match, name: string) => String(params[name] ?? ""))
}
