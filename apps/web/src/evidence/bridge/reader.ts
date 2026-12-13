import type { Device } from '../../campaign/device.ts'
import type { Route } from '../../campaign/engine/run.ts'
import { restore } from '../../campaign/engine/run.ts'
import { decodeSave } from '../../campaign/storage/index.ts'
import type { Result, Sector } from '../types.ts'

export type ChapterSector = Exclude<Sector, 'demo'>
export interface ChapterSource {
  readonly route: Route
  readonly devices: readonly Device[]
}
const sectors = ['r01', 'r02', 'r03', 'r04'] as const
const limit = 1024 * 1024
const utf8 = new TextEncoder()

/** Read user-selected export text only; never open or mutate campaign storage. */
export function readEarned(
  raw: string,
  sources: Readonly<Record<ChapterSector, ChapterSource>>,
): Result<{ sector: ChapterSector; ids: string[] }> {
  if (typeof raw !== 'string') {
    return { ok: false, code: 'SAVE_CORRUPT', message: ['需要章存档的 JSON 文本。', 'Select a chapter JSON backup.'] }
  }
  if (raw.length > limit || utf8.encode(raw).byteLength > limit) {
    return { ok: false, code: 'SAVE_TOO_LARGE', message: ['章存档超过 1 MiB。', 'The chapter backup exceeds 1 MiB.'] }
  }

  let sector: ChapterSector | undefined
  try {
    const header: unknown = JSON.parse(raw)
    if (header !== null && typeof header === 'object' && !Array.isArray(header)
      && Object.hasOwn(header, 'format')) {
      const format = (header as { format: unknown }).format
      sector = sectors.find(value => format === 'project-decode/' + value)
    }
  } catch {
    return { ok: false, code: 'SAVE_CORRUPT', message: ['无法读取章存档 JSON。', 'Could not read the chapter JSON backup.'] }
  }
  if (!sector) {
    return { ok: false, code: 'SAVE_SCHEMA', message: ['这不是任一正式章节的导出文件。', 'This is not a recognized chapter export.'] }
  }

  try {
    const { devices, route } = sources[sector]
    // A checksum isn't proof that a record was earned. The campaign restore
    // validates chapter membership, unlocked checkpoints and actual witnesses.
    const snapshot = restore(decodeSave(raw, sector), devices, route)
    const ids = devices.filter(device => !!snapshot.tracks[device.id]?.best).map(device => device.id).sort()
    return { ok: true, value: { sector, ids } }
  } catch {
    return { ok: false, code: 'SAVE_CORRUPT', message: [
      '章存档校验失败，未加入任何档案。', 'The chapter backup failed validation. No archives were added.',
    ] }
  }
}
