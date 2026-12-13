export interface GameEvents {
  'scene:enter': { sceneId: string }
  'device:interact': { deviceId: string; puzzleId: string }
  'puzzle:completed': { instanceId: string; puzzleId: string; assisted: boolean }
  'resource:changed': { resourceId: string; available: number }
  'archive:granted': { archiveId: string }
  'save:committed': { slotId: string; revision: number }
}

type Listener<T> = (payload: T) => void
export interface EventBus<E extends object = GameEvents> {
  on<K extends keyof E>(type: K, listener: Listener<E[K]>): () => void
  emit<K extends keyof E>(type: K, payload: E[K]): void
}

export function createEventBus<E extends object = GameEvents>(): EventBus<E> {
  const groups: { [K in keyof E]?: Set<Listener<E[K]>> } = Object.create(null)

  return {
    on(type, listener) {
      const group = groups[type] ??= new Set()
      // Each subscription has its own identity, even for the same callback.
      const subscription: typeof listener = payload => listener(payload)
      group.add(subscription)
      return () => {
        if (group.delete(subscription) && group.size === 0) delete groups[type]
      }
    },
    emit(type, payload) {
      const group = groups[type]
      if (!group) return
      // Additions wait for the next emit; removals take effect immediately.
      const failures: unknown[] = []
      for (const subscription of [...group]) {
        if (!group.has(subscription)) continue
        try {
          subscription(payload)
        } catch (error) {
          failures.push(error)
        }
      }
      if (failures.length) throw new AggregateError(failures, 'EVENT_LISTENER_FAILED')
    },
  }
}
