import { devices as intake } from './intake'
import { devices as story } from './story'
import { devices as circuit } from './circuit'
import { devices as signal } from './signal'
import { WorldMap } from './world'
import { Finale } from './world/Finale'
import { ruinsRoute } from './engine/run'
import { chapter } from './player'

export const ruins = chapter({
  route: ruinsRoute, devices:[...intake,...story,...circuit,...signal], WorldMap, Finale,
  name:['数字废墟','Digital Ruins'],
  objective:['恢复本地通信','Restore the local link'],
  restored:['通信已恢复','Signal restored'],
  line: next => next
    ? ['“解码者，你能听见吗？索引全乱了。沿着实线修好五台设备，帮我把信号送回主控。”',
      '“Decoder, are you there? The indexes are scrambled. Follow the solid line and bring five devices back online.”']
    : ['“主控收到了。还有一条回音，你应该亲自听听。”','“The core received your message. There’s an echo you should hear.”'],
  enterLabel:['接入入口终端','Enter terminal'],
  endingLabel:['接收回音','Receive echo'],
})
