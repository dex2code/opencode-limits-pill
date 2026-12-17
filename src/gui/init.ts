import { renderDetails } from "./dialog"
import { DIALOG_ID, PILL_ID, RPC_ID } from "./ids"
import { projectPill } from "./pill"
import {
  configuredIntervalSeconds,
  type DialogPort,
  type StatusGateway,
  type TargetSource,
} from "./ports"
import { hostClock, hostScheduler } from "./scheduler"
import { createRpcStatusClient } from "./status-client"
import { deriveTarget, SubscriptionRuntime } from "./target"

/**
 * The window half's composition root (plan §R5–R7).
 *
 * Exports the plugin half: `module.exports = plugin.defineWindow(setup)`. All side effects
 * (catalog load, controller scheduling, signal subscriptions) start inside this setup.
 *
 * The host library comes from `require("@opencode/plugin")` (contract 1.21 docs): the VM
 * provides no `plugin` global — relying on one throws `ReferenceError: Unknown identifier
 * 'plugin'` (observed 2026-12-17, host 2.6.1).
 */
const plugin = require("@opencode/plugin") as PluginLibrary
module.exports = plugin.defineWindow((ctx) => {
  const server = ctx.GetService("Server")
  const dialogService = ctx.GetService("Dialog")
  const sessions = ctx.GetService("Sessions")
  const composer = ctx.GetService("Composer")
  const uiLib = require("@opencode/ui")

  // The configured interval is constant for this window session (research R7/R9).
  const intervalSeconds = configuredIntervalSeconds(ctx.options)

  const gateway: StatusGateway = {
    async call(method, input) {
      const response = await server.RpcAsync(RPC_ID, method, input)
      if (!response.ok) {
        // The message stays transport-shaped; the status client maps every failure to the
        // generic safe result, so nothing raw reaches the UI (spec FR-010).
        throw new Error(`status rpc failed with status ${response.status}`)
      }
      // The server wraps an RPC result in `{ "output": ... }` (packages/server rpc handler),
      // and `ServerResponse.json` is the raw body. Unwrap the envelope when present so the
      // core decoders see the method's output schema directly.
      const body: unknown = response.json
      return body !== null && typeof body === "object" && "output" in body
        ? (body as { output: unknown }).output
        : body
    },
  }
  const statusClient = createRpcStatusClient(gateway)
  const dialogPort: DialogPort = {
    open: (request) => {
      dialogService.Open(DIALOG_ID, { reason: request.reason })
    },
    close: () => {
      dialogService.Close()
    },
  }

  const redrawSignal = ctx.CreateSignal()
  let pill: Contribution | undefined
  let currentSessionId: string | undefined

  const runtime = new SubscriptionRuntime({
    client: statusClient,
    clock: hostClock(),
    scheduler: hostScheduler(),
    intervalSeconds,
    dialog: dialogPort,
    onSnapshotChange: () => {
      pill?.Refresh()
      // The fired signal asks the window to redraw, so an open dialog re-renders its
      // memoized body at the new revision (research R5).
      redrawSignal.Fire()
    },
  })

  const targetSource: TargetSource = {
    resolve(request) {
      const session = sessions.Get(request.sessionId)
      const composerModel = composer.Model()
      return {
        session:
          session === null
            ? null
            : {
                id: session.id,
                providerId: session.providerId,
                modelId: session.modelId,
                variant: session.variant,
              },
        composer: composerModel,
      }
    },
    onChanged(handler) {
      const connections = [
        sessions.Changed.Connect(() => {
          handler()
        }),
        sessions.RoutedChanged.Connect(() => {
          handler()
        }),
        composer.PickerChanged.Connect(() => {
          handler()
        }),
      ]
      return () => {
        for (const connection of connections) connection.Disconnect()
      }
    },
  }

  const retarget = (sessionId: string | undefined): void => {
    const resolution = targetSource.resolve({ sessionId: sessionId ?? "" })
    runtime.setTarget(
      deriveTarget({ session: resolution.session, composer: resolution.composer }, runtime.catalog),
    )
  }

  pill = ctx.AddComposerPill({
    id: PILL_ID,
    order: 0,
    show: (props) => {
      currentSessionId = props.sessionId
      retarget(props.sessionId)
      const view = projectPill(runtime.snapshot.state)
      return view === undefined
        ? undefined
        : {
            label: view.label,
            icon: view.icon,
            ...(view.tone === undefined ? {} : { tone: view.tone }),
          }
    },
    run: () => {
      runtime.openDialog()
    },
  })

  targetSource.onChanged(() => {
    pill?.Refresh()
  })

  // One catalog bootstrap: a failure leaves the catalog empty and the pill hidden
  // (zero provider requests — the status client maps every failure safely).
  const log = (...args: unknown[]): void => {
    if (typeof console !== "undefined") console.log("[limits-pill]", ...args)
  }
  void statusClient
    .listProviders()
    .then((catalog) => {
      log("catalog loaded:", [...catalog].join(", "))
      runtime.setCatalog(catalog)
      retarget(currentSessionId)
      pill?.Refresh()
    })
    .catch((error) => {
      log("catalog bootstrap failed:", error)
    })

  ctx.AddDialog({
    id: DIALOG_ID,
    render: (view) =>
      renderDetails(uiLib, view, runtime.snapshot, {
        refresh: () => {
          runtime.refresh()
        },
        close: () => {
          dialogPort.close()
        },
      }),
  })

  ctx.Disposing.Connect(() => {
    runtime.dispose()
  })
})
