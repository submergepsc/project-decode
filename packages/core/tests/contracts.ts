import { createEventBus, createRng, parseSeed } from '@decode/core'
import type { Budget, Context, Seed } from '@decode/core'

const seed = parseSeed(20261212)
const context: Context = { seed, tick: 0, rng: createRng(seed) }
const budget: Budget = { maxNodes: 1000, deadlineMs: 100, signal: { aborted: false } }
const bus = createEventBus()
bus.emit('scene:enter', { sceneId: 'R01' })
bus.on('puzzle:completed', ({ assisted }) => assisted satisfies boolean)
const custom = createEventBus<{ tick: number }>()
if (!budget.signal.aborted) custom.emit('tick', context.tick)

// @ts-expect-error Raw numbers must be validated before entering Context.
const invalid: Seed = 1
// @ts-expect-error Unknown game event.
bus.emit('device:unknown', {})
// @ts-expect-error The payload must belong to this specific event.
bus.emit('scene:enter', { archiveId: 'A01' })
// @ts-expect-error Listener parameters are inferred from the event key.
bus.on('save:committed', ({ sceneId }) => sceneId)
// @ts-expect-error Custom events retain their payload types too.
custom.emit('tick', '1')
