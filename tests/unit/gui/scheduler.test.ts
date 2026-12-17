import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { hostClock, hostScheduler } from "../../../src/gui/scheduler"

describe("host scheduler adapter", () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("runs the callback after the delay and not before", () => {
    const scheduler = hostScheduler()
    let ran = 0
    scheduler.after(1_000, () => {
      ran += 1
    })
    vi.advanceTimersByTime(999)
    expect(ran).toBe(0)
    vi.advanceTimersByTime(1)
    expect(ran).toBe(1)
  })

  it("supports cancellation", () => {
    const scheduler = hostScheduler()
    let ran = 0
    const cancel = scheduler.after(1_000, () => {
      ran += 1
    })
    cancel()
    vi.advanceTimersByTime(5_000)
    expect(ran).toBe(0)
  })

  it("exposes the host clock time", () => {
    vi.setSystemTime(1_234_567)
    expect(hostClock().now()).toBe(1_234_567)
  })
})
