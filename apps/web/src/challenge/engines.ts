import { engine as lights } from './lights/engine.ts'
import { engine as order } from './order/engine.ts'
import { engine as paths } from './paths/engine.ts'

export const engines = [lights, order, paths] as const
