import type { Lang, PanelProps, View } from '../types.ts'
import { readMoves, readSpec } from './engine.ts'
import { cellName, cells, dark, nearby, simulate, size } from './matrix.ts'

const tr = (lang:Lang,zh:string,en:string) => lang==='zh'?zh:en
function el<K extends keyof HTMLElementTagNameMap>(tag:K,className:string,text?:string):HTMLElementTagNameMap[K] {
  const item=document.createElement(tag)
  if(className)item.className=className
  if(text!==undefined)item.textContent=text
  return item
}

function render({spec,draft,lang,disabled,setDraft}:PanelProps):HTMLElement {
  const panel=el('section','clx-panel')
  panel.setAttribute('aria-label',tr(lang,'十字熄灯阵列','Cross-switch Lights Out array'))
  const board=readSpec(spec)
  if(!board) {
    panel.append(el('p','clx-caption',tr(lang,'灯阵配置损坏。','This light array is invalid.')))
    return panel
  }
  const parsed=readMoves(draft,board)
  const moves=parsed??[]
  const safeDraft=parsed?draft:dark
  const display=simulate(board,moves)!
  const lit=[...display].filter(tile=>tile==='1').length
  panel.dataset.lightsBoard=display

  const top=el('header','clx-head')
  top.append(el('strong','clx-tag',tr(lang,'独立练习 / 十字阵列','PRACTICE / CROSS ARRAY')),
    el('span','clx-livelights',`${tr(lang,'亮灯','ON')} ${String(lit).padStart(2,'0')} / ${cells}`))
  panel.append(top)
  const tray=el('div','clx-body')
  const grid=el('div','clx-grid')
  grid.setAttribute('role','group')
  grid.setAttribute('aria-label',tr(lang,'五行五列可翻转灯阵','Five by five pressable light array'))
  const axis=(label:string)=>el('span','clx-axis',label)
  grid.append(axis('+'))
  for(let x=0;x<size;x++)grid.append(axis(String.fromCharCode(65+x)))
  const controls:HTMLButtonElement[]=[]
  for(let r=0;r<size;r++) {
    grid.append(axis(String(r+1)))
    for(let c=0;c<size;c++){
      const i=r*size+c
      const on=display[i]==='1'
      const fixed=board.sealed.includes(i)
      const key=el('button','clx-cell')
      key.type='button'
      key.dataset.lightsPress=String(i)
      key.dataset.on=String(on)
      key.dataset.sealed=String(fixed)
      key.dataset.cross='false'
      key.disabled=disabled||fixed
      key.setAttribute('aria-label',cellName(i)+' · '+(on?tr(lang,'亮','on'):tr(lang,'灭','off'))
        +(fixed?' · '+tr(lang,'开关封闭','switch sealed'):''))
      key.append(el('span','clx-flame',on?'●':'○'))
      if(fixed)key.append(el('small','clx-seal','×'))
      if(!fixed && safeDraft[i]==='1')key.append(el('small','clx-parity','•'))
      const focusCross=()=>{
        const affected=nearby(i)
        controls.forEach((node,index)=>{node.dataset.cross=String(affected.includes(index))})
      }
      const clear=()=>controls.forEach(node=>{node.dataset.cross='false'})
      key.addEventListener('pointerenter',focusCross)
      key.addEventListener('pointerleave',clear)
      key.addEventListener('focus',focusCross)
      key.addEventListener('blur',clear)
      key.addEventListener('click',()=>{
        if(key.disabled)return
        setDraft(safeDraft.slice(0,i)+(safeDraft[i]==='1'?'0':'1')+safeDraft.slice(i+1))
      })
      controls.push(key)
      grid.append(key)
    }
  }
  tray.append(grid)
  const right=el('aside','clx-legend')
  right.append(el('h3','',tr(lang,'继电器监视','Relay monitor')),
    el('p','clx-caption',tr(lang,'点击改变本格和上下左右邻格，边缘不连通，不影响斜角。','Each press toggles that tile and its orthogonal neighbors. Edges do not wrap; diagonals are unchanged.')),
    el('p','clx-caption',tr(lang,'• 表示该开关累计按了奇数次。用鼠标悬停或键盘聚焦，可预览十字范围。','A dot marks an odd press count. Hover or focus a switch to preview its cross.')))
  if(board.sealed.length)right.append(el('p','clx-caption',tr(lang,
    '× 表示封闭开关：'+board.sealed.map(cellName).join('、')+'。封闭灯仍可被邻格翻转。',
    '× marks sealed switches: '+board.sealed.map(cellName).join(', ')+'. Neighbor presses can still change those lights.')))
  const readout=el('output','clx-meter',lit?tr(lang,'等待熄灯','ARRAY LIVE'):tr(lang,'全部熄灭，可以验证','ALL DARK. READY TO VERIFY.'))
  readout.dataset.lightsDark=String(lit===0)
  right.append(readout)
  tray.append(right)
  panel.append(tray)
  return panel
}

export const view:View={
  title:['十字熄灯','Cross-switch Lights Out'],
  goal:['使用可按的开关，让二十五盏灯全部熄灭。','Use the available switches to turn off all 25 lights.'],
  rules:[
    ['每次按动翻转本格与上、下、左、右四个正交邻格。到边缘就截断；不会跨边或翻转斜角。','A press toggles its tile and the adjacent tiles above, below, left and right. There is no wraparound or diagonal influence.'],
    ['若有 ×，该开关不可按，但它上面的灯仍可由邻格改变。灯全灭即可验证，不要求按键次数最少。','A × marks a sealed switch. Its light can still be toggled by neighbors. Any all-dark solution is valid; there is no minimum-length requirement.'],
  ],
  hints:(spec,solution)=>{
    const board=readSpec(spec)
    const steps=board?readMoves(solution,board)??[]:[]
    const names=steps.map(cellName)
    const top=steps.filter(i=>i<size).map(cellName)
    return [
      ['角只有三个受影响格，普通边缘四个，盘内五个。','A corner influences three tiles, an edge four, and an interior switch five.'],
      ['同一开关按两次等于不按；不同开关的先后顺序不必固定。','Pressing a switch twice cancels out. The order of different switches does not matter.'],
      ['试着从顶部向下追灯：按亮灯正下方的开关来消除上一行。顶行的按法决定后续结果。','Chase from the top: pressing directly below a lit tile clears it in the preceding row. Top-row choices determine all later rows.'],
      ['顶行有至多 32 种奇偶组合；如果追灯要求按封闭开关，就淘汰此组合。最后核对底行。','There are at most 32 top-row parity patterns. Reject any chase that needs a sealed switch, and check the bottom row.'],
      top.length
        ? ['这条合法解在顶行按 '+top.join('、')+'。从初始盘按这些开关，再按行追灯。','In one legal solution, the top-row presses are '+top.join(', ')+'. Begin there on the initial board, then chase by row.']
        : ['这条合法解不按顶行开关。从初始盘直接用第二行处理顶行。','One legal solution does not press any top-row switches. Start on the initial board, using row 2 to handle the top row.'],
      names.length
        ? ['回到初始盘，各按一次 '+names.join('、')+'，顺序任意。','From the initial board, press '+names.join(', ')+' once each in any order.']
        : ['初态已经全灭，无需按动。','The initial board is already dark. No presses are needed.'],
    ]
  },
  render,
}
