import { CANVAS, Core, Game, Geom, Scale, Scene } from 'phaser'
import type { GameObjects } from 'phaser'

interface SceneCallbacks {
  ready: (sendPulse: () => void) => void
  pulse: () => void
}

const cyan = 0x60f6ff
const sceneKey = 'R01'
const point = (x: number, y: number) => ({ x, y })
const diamond = (x: number, y: number, r: number) => [
  point(x, y - r / 2), point(x + r, y), point(x, y + r / 2), point(x - r, y),
]

// Shared isometric projection for the platform, ruins and translucent core.
function block(g: GameObjects.Graphics, x: number, y: number, r: number, h: number,
  [top, left, right, edge]: [number, number, number, number], alpha = 1) {
  const face = diamond(x, y, r)
  const front = point(x, y + r / 2)
  const base = point(x, front.y + h)
  g.fillStyle(left, alpha).fillPoints([point(x - r, y), front, base, point(x - r, y + h)])
  g.fillStyle(right, alpha).fillPoints([point(x + r, y), front, base, point(x + r, y + h)])
  g.fillStyle(top, alpha).fillPoints(face)
  g.lineStyle(1.5, edge, 0.85).strokePoints(face, true)
  g.lineBetween(x, front.y, x, base.y)
}

function drawPlatform(g: GameObjects.Graphics) {
  for (let i = -6; i <= 6; i++) {
    const x = i * 48
    g.lineStyle(1, 0x4385bc, 0.24)
    g.lineBetween(x - 336, x / 2 + 168, x + 336, x / 2 - 168)
    g.lineBetween(x - 336, -x / 2 - 168, x + 336, -x / 2 + 168)
  }

  const ruins: [number, number, number, number][] = [
    [-408, -24, 48, 36], [-336, -60, 24, 78], [-264, -96, 24, 32],
    [288, -84, 48, 86], [384, -36, 48, 42], [456, 0, 24, 20],
    [-336, 60, 24, 18], [-240, 108, 48, 38], [264, 96, 24, 20], [336, 60, 24, 48],
  ]
  for (const [x, y, r, h] of ruins) {
    block(g, x, y - h, r, h, [0x163853, 0x10273e, 0x0b1b30, 0x26516e])
    g.fillStyle(cyan, 0.75).fillRect(x - 9, y - h + r / 2 + 4, 3, 6)
    g.lineStyle(1, cyan, 0.16).lineBetween(x, y - h, x, y - h * 2 - r)
  }

  for (const sign of [-1, 1]) {
    for (const slope of [-0.5, 0.5]) {
      g.lineStyle(2, cyan, 0.45).lineBetween(0, 0, sign * 240, slope * 240)
      g.fillStyle(cyan).fillPoints(diamond(sign * 216, slope * 216, 7))
    }
  }
  block(g, 0, 0, 192, 34, [0x183b5c, 0x0f2943, 0x0a1c33, 0x326491])
  block(g, 0, -10, 176, 7, [0x143855, 0x19cfe5, 0x0994c2, cyan])
  block(g, 0, -36, 180, 24, [0x184869, 0x163854, 0x0a253e, 0x478bb2])
  block(g, 0, -42, 148, 6, [0x0c2944, 0x0b2135, 0x081a2c, 0x41bbe0])
  for (const r of [120, 94, 68, 42]) {
    g.fillStyle(0x00deff, 0.13).fillPoints(diamond(0, -42, r))
    g.lineStyle(2, cyan, 0.55).strokePoints(diamond(0, -42, r), true)
  }
  for (let i = -3; i <= 3; i++) {
    g.lineStyle(2, cyan, 0.35).lineBetween(i * 13, -42, i * 13, -120)
  }
}

class RuinsScene extends Scene {
  constructor(private readonly callbacks: SceneCallbacks) {
    super(sceneKey)
  }

  create() {
    const x = 720
    const y = 442
    drawPlatform(this.add.graphics({ x, y }))
    const core = this.add.graphics({ x, y: y - 206 })
    block(core, 0, -54, 104, 108, [0x87ffff, 0x00bfef, 0x147bc2, 0xacffff], 0.64)
    core.lineStyle(2, cyan).strokePoints(diamond(0, 54, 104), true)
    for (const side of [-1, 1]) {
      core.lineBetween(104 * side, -54, 104 * side, 54)
      block(core, side * 143, side * 34, 12, 13, [cyan, 0x39e6fc, 0x1088c5, cyan], 0.85)
    }
    block(core, 0, -23, 44, 46, [0xd9ffff, cyan, 0x2fc8eb, 0xffffff])

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!reducedMotion) {
      this.tweens.add({ targets: core, y: core.y - 12, duration: 1800, ease: 'Sine.inOut', yoyo: true, repeat: -1 })
    }
    const sendPulse = () => {
      const wave = this.add.graphics({ x, y: y - 42 })
      wave.lineStyle(3, cyan).strokePoints(diamond(0, 0, 156), true)
      this.tweens.add({
        targets: wave, scale: reducedMotion ? 1 : 2.6, alpha: 0, duration: reducedMotion ? 200 : 750,
        ease: 'Cubic.out', onComplete: () => wave.destroy(),
      })
      this.callbacks.pulse()
    }
    core.setInteractive({
      hitArea: new Geom.Polygon([0, -106, 104, -54, 104, 54, 0, 106, -104, 54, -104, -54]),
      hitAreaCallback: Geom.Polygon.Contains,
      useHandCursor: true,
    }).on('pointerdown', sendPulse)
    this.game.events.once(Core.Events.POST_RENDER, () => this.callbacks.ready(sendPulse))
  }
}

export function mountScene(parent: HTMLElement, callbacks: SceneCallbacks) {
  const game = new Game({
    parent, type: CANVAS, transparent: true, banner: false, autoFocus: false,
    scale: { width: 1440, height: 720, mode: Scale.FIT, autoCenter: Scale.CENTER_BOTH },
    audio: { noAudio: true },
    input: { keyboard: false },
    scene: new RuinsScene(callbacks),
  })

  // Phaser 3.90 registers a document visibility listener per Game. Keep one
  // renderer for the lifetime of the React host, even when replacing scenes.
  return {
    disconnect() {
      game.scene.remove(sceneKey)
      game.pause()
      game.canvas.remove()
    },
    reconnect() {
      parent.append(game.canvas)
      game.scale.refresh()
      game.scene.add(sceneKey, new RuinsScene(callbacks), true)
      game.resume()
    },
    destroy: () => game.destroy(true),
  }
}
