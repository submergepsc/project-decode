import { engines } from './engines.ts'
import { admit } from './gate/index.ts'

self.onmessage = ({data}) => {
  const engine = engines.find(candidate => candidate.id === data?.id)
  self.postMessage(engine ? admit(engine, data.seed) : {ok:false,reason:'INVALID'})
}
