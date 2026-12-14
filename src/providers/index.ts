import type { ProviderAdapter } from "../core/index.ts"
import { createDeepSeekAdapter, type DeepSeekAdapterDependencies } from "./deepseek/index.ts"
import {
  createMoonshotBalanceAdapter,
  MOONSHOT_AI_CN,
  MOONSHOT_AI_GLOBAL,
  type MoonshotAdapterDependencies,
} from "./moonshot/index.ts"
import {
  createZaiCodingPlanAdapter,
  type ZaiCodingPlanAdapterDependencies,
} from "./zai-coding-plan/index.ts"

/**
 * The dependencies injected into the production adapter catalog.
 */
export interface ProductionAdapterDependencies {
  /** Credential source and HTTP transport for the built-in DeepSeek adapter. */
  readonly deepseek: DeepSeekAdapterDependencies
  /** Credential source, HTTP transport, and clock for the built-in Z.AI Coding Plan adapter. */
  readonly zaiCodingPlan: ZaiCodingPlanAdapterDependencies
  /** Platform, credential source, and HTTP transport for the global Moonshot adapter. */
  readonly moonshotAi: MoonshotAdapterDependencies
  /** Platform, credential source, and HTTP transport for the China Moonshot adapter. */
  readonly moonshotAiCn: MoonshotAdapterDependencies
}

/**
 * The production adapter catalog.
 *
 * Built-in provider adapters are registered here; providers add one module under
 * `src/providers/<provider-id>/` and one entry in this factory. No GUI, RPC, or core
 * changes are needed.
 *
 * @param dependencies - Injected dependencies for every registered built-in adapter.
 * @returns All production adapters ready to hand to the server registry.
 */
export function createProductionAdapters(
  dependencies: ProductionAdapterDependencies,
): readonly ProviderAdapter[] {
  return [
    createDeepSeekAdapter(dependencies.deepseek),
    createZaiCodingPlanAdapter(dependencies.zaiCodingPlan),
    createMoonshotBalanceAdapter(MOONSHOT_AI_GLOBAL, dependencies.moonshotAi),
    createMoonshotBalanceAdapter(MOONSHOT_AI_CN, dependencies.moonshotAiCn),
  ]
}
