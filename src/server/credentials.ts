import type { Plugin } from "@opencode/plugin"
import { isAbortError } from "../core/index.ts"

/**
 * The narrow part of the plugin setup context used to resolve provider credentials.
 */
export type OpenCodeCredentialContext = Pick<Plugin.Context, "provider" | "integration">

function createAbortError(): Error {
  const error = new Error("Aborted")
  error.name = "AbortError"
  return error
}

function throwIfAborted(signal: AbortSignal): void {
  if (signal.aborted) throw createAbortError()
}

/**
 * Resolves the active API key configured for one OpenCode provider.
 *
 * The provider record's integration ID is used to find the active connection, and that
 * connection is resolved to its current credential. Only a non-empty key credential is
 * accepted. Missing or failed lookups return undefined; cancellation rejects with an abort
 * error. Nothing is cached or logged.
 */
export async function resolveOpenCodeApiKey(
  context: OpenCodeCredentialContext,
  providerID: string,
  signal: AbortSignal,
): Promise<string | undefined> {
  throwIfAborted(signal)

  try {
    const provider = await context.provider.get({ providerID })
    throwIfAborted(signal)

    const integrationID = provider.data.integrationID
    if (integrationID === undefined) return undefined

    const connection = await context.integration.connection.active(integrationID)
    throwIfAborted(signal)
    if (connection === undefined) return undefined

    const credential = await context.integration.connection.resolve(connection)
    throwIfAborted(signal)
    if (credential === undefined || credential.type !== "key") return undefined

    const key = credential.key
    return typeof key === "string" && key.trim().length > 0 ? key : undefined
  } catch (error) {
    if (signal.aborted || isAbortError(error)) throw createAbortError()
    return undefined
  }
}
