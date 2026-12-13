import { chapter } from '../campaign/player'
import { cityRoute } from '../campaign/engine/run'
import { dispatchDevices } from './dispatch'
import { controlDevices } from './control'
import { gridDevices } from './grid'
import { foundryDevices } from './foundry'
import { WorldMap } from './world'
import { Finale } from './world/Finale'
import './metro.css'

export const city = chapter({
  route:cityRoute, devices:[...dispatchDevices,...controlDevices,...gridDevices,...foundryDevices], WorldMap, Finale,
  name:['机械都市','Mechanical City'],
  objective:['重启机械都市','Restart the city'],
  restored:['主控已恢复','Core online'],
  line: next => {
    switch (next) {
      case 'P16': return ['“废墟里的回音来自这里。所有吊臂都停在半空，一台设备在等另一台。先去调度中心排好启动顺序。”',
        '“The echo came from here. Every crane is frozen in midair, waiting for another machine. Set the start order at Dispatch.”']
      case 'P20': return ['“听，齿轮又转了。可控制台上只亮着几段残线。接好显示器，读出两路寄存器的限额。”',
        '“The gears are turning again. The display is still scrambled. Rewire it to read both register limits.”']
      case 'P25': return ['“调度协议、两路限额、第一章的信号帧，主控台都留了副本。把最后五台机件接上吧。”',
        '“The core has copies of the dispatch order, both limits and the signal frame from the Ruins. Connect the last five machines.”']
      default: return ['“这条急停指令的时间不对。把日志打开，看看它从哪里来。”',
        '“That emergency stop came too early. Open the log and trace its source.”']
    }
  },
  enterLabel:['接入调度中心','Enter Dispatch'],
  endingLabel:['读取急停日志','Read stop log'],
})
