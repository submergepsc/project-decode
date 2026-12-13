import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { constants, copyFileSync, existsSync } from 'node:fs'

// Never overwrite previous releases. Rebuild each prior edition beside it;
// only seed a missing file on a clean checkout, with exclusive creation.
const keepFirstEdition = page => ({
  name: 'keep-first-edition',
  closeBundle() {
    if (!existsSync('offline/' + page)) {
      copyFileSync('offline/rebuild/' + page,'offline/' + page,constants.COPYFILE_EXCL)
    }
  },
})
const editions = new Map([['offline','play.html'],['metro','metro.html'],['lab','lab.html'],['zero','zero.html'],['challenge','challenge.html'],['workbench','workbench.html'],['evidence','evidence.html'],['guided','guided.html']])

export default defineConfig(({ mode }) => {
  // Local-only opt-in build. Do not put the debug picker in the normal dist, web navigation, or game entries.
  const inspection = mode === 'local-debug'
  const trial = mode === 'map-playtest'
  const single = inspection ? 'debug.html' : trial ? 'playtest.html' : editions.get(mode)
  const prior = single && !inspection && !trial && mode !== 'guided'
  return {
    plugins: single ? [viteSingleFile(), ...(prior ? [keepFirstEdition(single)] : [])] : [],
    build: {
      target: 'es2022',
      outDir: prior ? 'offline/rebuild' : single ? 'offline' : 'dist',
      emptyOutDir: !single,
      rollupOptions: { input: single ?? ['index.html', ...editions.values()] },
    },
  }
})
