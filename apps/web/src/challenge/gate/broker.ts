import type { Admission } from '../types.ts'

export type Ticket = { pending:Promise<Admission>; cancel:()=>void }

// Each admission is isolated. A hard outer deadline also stops code that never
// returns to its own cooperative clock; old workers cannot replace a new board.
export function request(create:()=>Worker, id:string, seed:number, ms=5000):Ticket {
  let cancel = () => {}
  const pending = new Promise<Admission>(resolve=>{
    let done=false, worker: Worker|undefined
    const finish = (admission:Admission) => {
      if(done)return
      done=true
      clearTimeout(timer)
      worker?.terminate()
      resolve(admission)
    }
    const invalid=()=>finish({ok:false,reason:'INVALID'})
    const budget=Math.max(0, Math.min(5000, ms))
    const deadline=performance.now()+budget
    const timeout=()=>finish({ok:false,reason:'TIMEOUT'})
    const timer=setTimeout(timeout,budget)
    cancel=()=>finish({ok:false,reason:'UNKNOWN'})
    try {
      worker=create()
      worker.onmessage=({data})=>{
        if (performance.now()>=deadline) return timeout()
        if (data?.ok===true && ['UNIQUE','MULTIPLE'].includes(data.status) &&
          [data.spec,data.initial,data.solution].every(s=>typeof s==='string' && s.length<=65536)) return finish(data)
        if (data?.ok===false && ['TIMEOUT','INVALID','UNKNOWN','UNSAT'].includes(data.reason)) return finish(data)
        invalid()
      }
      worker.onerror=e=>{ e.preventDefault(); invalid() }
      worker.onmessageerror=invalid
      worker.postMessage({id,seed})
    } catch { invalid() }
  })
  return {pending, cancel:()=>cancel()}
}
