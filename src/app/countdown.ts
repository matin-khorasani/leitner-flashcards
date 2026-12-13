export const CARD_DURATION_MS = 15_000

export function watchDeadline(
  deadline: number,
  onTick: (seconds: number) => void,
  onExpire: () => void,
  events: EventTarget[] = [window, document],
): () => void {
  let stopped = false
  const timer = setInterval(tick, 100)
  function stop() {
    stopped = true
    clearInterval(timer)
    for (const target of events) {
      target.removeEventListener('visibilitychange', tick)
      target.removeEventListener('focus', tick)
    }
  }
  function tick() {
    if (stopped) return
    const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000))
    onTick(remaining)
    if (remaining === 0) { stop(); onExpire() }
  }
  for (const target of events) {
    target.addEventListener('visibilitychange', tick)
    target.addEventListener('focus', tick)
  }
  tick()
  return stop
}
