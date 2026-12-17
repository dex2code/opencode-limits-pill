/**
 * Contract literals shared by the Psychoscript window half.
 *
 * The RPC literals are guarded against drift from `src/rpc.ts` by
 * `tests/unit/gui/ids.test.ts` (contracts/status-rpc.md).
 */

/** The plugin id, equal to the server half's `Plugin.define` id. */
export const PLUGIN_ID = "opencode-limits-pill"

/** The server RPC id this window half calls (`ServerService.RpcAsync`). */
export const RPC_ID = PLUGIN_ID

/** The RPC method listing the supported provider catalog. */
export const LIST_PROVIDERS_METHOD = "listProviders"

/** The RPC method retrieving one provider's normalized status. */
export const FETCH_STATUS_METHOD = "fetchStatus"

/** The opencode.json(c) option key holding the refresh interval (data-model.md §2). */
export const INTERVAL_OPTION_KEY = "refreshIntervalSeconds"

/** The composer pill contribution id. */
export const PILL_ID = "limits"

/** The details dialog contribution id. */
export const DIALOG_ID = "details"
