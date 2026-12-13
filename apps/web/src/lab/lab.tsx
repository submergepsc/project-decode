import { chapter } from '../campaign/player'
import { labRoute } from '../campaign/engine/run'
import { kernelDevices } from './kernel'
import { recordsDevices } from './records'
import { syntaxDevices } from './syntax'
import { spectraDevices } from './spectra'
import { WorldMap } from './world'
import { Finale } from './world/Finale'
import './lab.css'

export const lab = chapter({
  route:labRoute, devices:[...kernelDevices,...recordsDevices,...syntaxDevices,...spectraDevices], WorldMap, Finale,
  name:['科研禁区','Restricted Lab'],
  objective:['追查急停信号','Trace the stop signal'],
  restored:['时间线已还原','Timeline restored'],
  line: next => {
    switch (next) {
      case 'P26': return ['“机械都市停机前，这里发出过一条指令。先在虚拟网络中把三份记录送回对应的端口。”',
        '“The city received a stop order from this lab. Route three records to their ports on the virtual network.”']
      case 'P30': return ['“中继记录找到了，仪表上的时间却对不上。把编译链修好，我们要读出时钟校准值。”',
        '“We found the relay record, but the clocks disagree. Rebuild the compiler chain to recover the clock correction.”']
      case 'P35': return ['“只差一份原始记录。校正时间，再用仪表读数核验候选档案。你需要的旧记录都在核验台上。”',
        '“One original record is missing. Correct the clock and check the instrument readings against each candidate. Copies are on the desk.”']
      default: return ['“日志没有说谎，只是时钟错了。跟我一起看看校正后的时间线。”',
        '“The log told the truth. Its clock was wrong. Let’s look at the corrected timeline.”']
    }
  },
  enterLabel:['接入虚拟网络','Open virtual network'],
  endingLabel:['查看校正记录','Read corrected log'],
})
