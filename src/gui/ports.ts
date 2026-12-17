import { normalizeRefreshIntervalSeconds } from "../core/index"
import { INTERVAL_OPTION_KEY } from "./ids"

/**
 * The narrow port to the host's server RPC (`ServerService.RpcAsync`).
 *
 * Implementations throw on transport failure; callers map failures to the generic safe
 * result (contracts/status-rpc.md).
 */
export interface StatusGateway {
  /** Calls one registered server RPC method by name. */
  call(method: string, input: unknown): Promise<unknown>
}

/**
 * Why the details dialog was opened, matching the openable snapshot state.
 */
export type DialogReason = "loaded" | "failed" | "stale"

/**
 * The narrow port to the host's plugin dialog lifecycle (`DialogService`).
 *
 * The host owns placement, focus, and dismissal; the plugin only opens and closes.
 */
export interface DialogPort {
  /** Opens the details dialog for the given snapshot state. */
  open(request: { readonly reason: DialogReason }): void
  /** Closes this plugin's open dialog. */
  close(): void
}

/**
 * The routed-session identity the pill sits above.
 */
export interface PillTargetRequest {
  /** The session whose composer the pill is rendered for. */
  readonly sessionId: string
}

/**
 * The model-bearing fields the window half reads from a host session.
 *
 * Optional fields mirror the host's optional session model attributes.
 */
export interface SessionModelInfo {
  readonly id?: string | undefined
  readonly providerId?: string | undefined
  readonly modelId?: string | undefined
  readonly variant?: string | undefined
}

/**
 * The model-bearing fields the window half reads from the visible composer.
 */
export interface ComposerModelInfo {
  readonly providerId: string
  readonly modelId: string
  readonly variant?: string | undefined
}

/**
 * The raw material for target derivation (data-model.md §3 `ActiveTarget`).
 */
export interface TargetResolution {
  readonly session: SessionModelInfo | null
  readonly composer: ComposerModelInfo | null
}

/**
 * The narrow port to the host's session/composer state (`Sessions`, `Composer`).
 */
export interface TargetSource {
  /** Resolves the session and composer model for one pill target request. */
  resolve(request: PillTargetRequest): TargetResolution
  /** Calls the handler when routing, session, or composer model state changes. */
  onChanged(handler: () => void): () => void
}

/**
 * Reads the configured interval from the plugin options snapshot.
 *
 * Invalid or missing values silently normalize to the 180-second default
 * (data-model.md §2; spec FR-006).
 */
export function configuredIntervalSeconds(options: Readonly<Record<string, unknown>>): number {
  return normalizeRefreshIntervalSeconds(options[INTERVAL_OPTION_KEY])
}
