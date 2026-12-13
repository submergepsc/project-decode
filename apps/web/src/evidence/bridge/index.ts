import type { Device } from '../../campaign/device.ts'
import { ruinsRoute, cityRoute, labRoute, zeroRoute } from '../../campaign/engine/run.ts'

// Import the authored Device collections only. No start.tsx, map, boot entry,
// browser save loader or IndexedDB is used by this notebook bridge.
import { devices as intake } from '../../campaign/intake.tsx'
import { devices as ruinsStory } from '../../campaign/story/index.tsx'
import { devices as circuits } from '../../campaign/circuit/index.tsx'
import { devices as signals } from '../../campaign/signal/index.tsx'
import { dispatchDevices } from '../../metro/dispatch/index.tsx'
import { controlDevices } from '../../metro/control/index.tsx'
import { gridDevices as cityGrid } from '../../metro/grid/index.tsx'
import { foundryDevices } from '../../metro/foundry/index.tsx'
import { kernelDevices } from '../../lab/kernel/index.tsx'
import { recordsDevices } from '../../lab/records/index.tsx'
import { syntaxDevices } from '../../lab/syntax/index.tsx'
import { spectraDevices } from '../../lab/spectra/index.tsx'
import { recoveryDevices } from '../../zero/recovery/index.tsx'
import { gridDevices as zeroGrid } from '../../zero/grid/index.tsx'
import { logicDevices } from '../../zero/logic/index.tsx'
import { evidenceDevices } from '../../zero/evidence/index.tsx'
import type { Archive, Result, Sector } from '../types.ts'
import { readEarned } from './reader.ts'
import type { ChapterSector, ChapterSource } from './reader.ts'

const sources: Readonly<Record<ChapterSector, ChapterSource>> = {
  r01: { route: ruinsRoute, devices: [...intake, ...ruinsStory, ...circuits, ...signals] },
  r02: { route: cityRoute, devices: [...dispatchDevices, ...controlDevices, ...cityGrid, ...foundryDevices] },
  r03: { route: labRoute, devices: [...kernelDevices, ...recordsDevices, ...syntaxDevices, ...spectraDevices] },
  r04: { route: zeroRoute, devices: [...recoveryDevices, ...zeroGrid, ...logicDevices, ...evidenceDevices] },
}

function archive(sector: ChapterSector, source: ChapterSource, device: Device): Archive {
  return Object.freeze({
    id: device.id, sector, title: Object.freeze([device.title[0], device.title[1]] as const),
    description: Object.freeze([device.archive[0], device.archive[1]] as const),
    tags: Object.freeze([device.id, sector.toUpperCase(), device.difficulty,
      source.route.story.includes(device.id) ? 'mainline' : 'optional']),
  })
}
const rows: readonly Archive[] = Object.freeze((Object.keys(sources) as ChapterSector[])
  .flatMap(sector => sources[sector].devices.map(device => archive(sector, sources[sector], device)))
  .sort((a, b) => a.id.localeCompare(b.id)))
const byId = new Map(rows.map(row => [row.id, row]))

/** Trusted metadata lookup for already-earned IDs stored by the notebook. */
export function catalog(): readonly Archive[] {
  return rows
}

export function parseChapter(raw: string): Result<{ sector: Sector; archives: Archive[] }> {
  const acquired = readEarned(raw, sources)
  if (!acquired.ok) return acquired
  return { ok: true, value: {
    sector: acquired.value.sector,
    archives: acquired.value.ids.map(id => byId.get(id)!),
  } }
}
