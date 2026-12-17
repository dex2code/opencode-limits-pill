import type { Clock, Scheduler } from "../core/index"

/**
 * Creates the host frame clock (`Clock` port).
 */
export function hostClock(): Clock {
  return { now: () => Date.now() }
}

/**
 * Creates the timer adapter over the host's ambient frame-clock timers
 * (`Scheduler` port). The Psychoscript runtime tears timers down with the plugin half;
 * controllers additionally cancel their own pending timers on dispose.
 */
export function hostScheduler(): Scheduler {
  return {
    after(milliseconds: number, callback: () => void): () => void {
      const id = setTimeout(() => {
        callback()
      }, milliseconds)
      return () => {
        clearTimeout(id)
      }
    },
  }
}
