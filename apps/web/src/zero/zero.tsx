import { chapter } from '../campaign/player'
import { zeroRoute } from '../campaign/engine/run'
import { recoveryDevices } from './recovery'
import { gridDevices } from './grid'
import { logicDevices } from './logic'
import { evidenceDevices } from './evidence'
import { WorldMap } from './world'
import { Finale } from './world/Finale'
import './zero.css'

export const zero = chapter({
  route:zeroRoute, devices:[...recoveryDevices,...gridDevices,...logicDevices,...evidenceDevices], WorldMap, Finale,
  name:['零号空间','Zero Space'],
  objective:['追溯失序的源头','Trace the mismatch'],
  restored:['索引已恢复','Index restored'],
  line: next => next
    ? ['“最后一份记录指向这里。三地的档案都在恢复台上。先核验它们，再决定让系统按什么顺序重连。”',
      '“This is where the last record leads. Check the three regions’ files at the console, then decide how to bring the system back online.”']
    : ['“第一条消息终于找到了它的收件人。我们可以一起打开最后的通信了。”',
      '“The first message has finally reached its recipient. We can open the last transmission together.”'],
  enterLabel:['接入零号恢复台','Open recovery console'],
  endingLabel:['查看全篇结局','Read the epilogue'],
})
