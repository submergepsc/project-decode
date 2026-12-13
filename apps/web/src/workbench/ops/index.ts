import type { Kind, Operation, Pair, Port, Value } from '../types.ts'
import {
  bits, bool, byte, bytes, decimal, int, invalidParam, invalidRange, invalidType,
  matrix, maxItems, parseBits, parseBytes, parseMatrix, parseSequence, sequence, text, tooLarge,
} from './values.ts'

type Inputs = Record<string, Value>
type Execute = (inputs: Inputs, param: string) => Value
type PortType = Port['type']
const p = (id: string, type: PortType, label: Pair): Port => Object.freeze({ id,type,label:Object.freeze(label) })
const input = (kind: Kind) => [p('in',kind,['输入','Input'])]
const one = (kind: Kind) => [p('out',kind,['输出','Output'])]
const take = (inputs: Inputs,id: string): Value =>
  Object.hasOwn(inputs,id) ? inputs[id]! : invalidType(['缺少必需的输入。','A required input is missing.'])

function define(id: string,title: Pair,help: Pair,inputs: readonly Port[],outputs: readonly Port[],
  run: Operation['run'], defaultParam?: string): Operation {
  return Object.freeze({
    id,title:Object.freeze(title),help:Object.freeze(help),
    inputs:Object.freeze(inputs),outputs:Object.freeze(outputs),baseCost:0,
    ...(defaultParam === undefined ? {} : {defaultParam}),
    run(values: Inputs, param: string) {
      const raw = text(param)
      if (defaultParam === undefined && raw !== '') {
        return invalidParam(['此节点不接受参数。','This node does not take a parameter.'])
      }
      return run(values,raw)
    },
  })
}

function scalar(id: string,title: Pair,help: Pair,inputs: readonly Port[],kind: Kind,
  execute: Execute, defaultParam?: string): Operation {
  return define(id,title,help,inputs,one(kind),(values,param)=>({out:execute(values,param)}),defaultParam)
}

function source(id: string,title: Pair,help: Pair,kind: Kind,
  defaultParam: string, parse: (parameter: string) => Value): Operation {
  return scalar(id,title,help,[],kind,(_inputs,param)=>parse(param),defaultParam)
}

function bytesAt(values: Inputs,id = 'in') { return bytes(take(values,id)) }
function boolAt(values: Inputs,id = 'in') { return bool(take(values,id)) }

function parseBoolean(raw: string): boolean {
  if (raw.trim() === 'true') return true
  if (raw.trim() === 'false') return false
  return invalidParam(['布尔输入只能是 true 或 false。','Boolean input must be true or false.'])
}

function endpoint(token: string): number {
  const trimmed = token.trim()
  if (!/^\d+$/.test(trimmed)) return invalidParam(['切片端点需要非负整数。','Slice indices must be nonnegative integers.'])
  return decimal(trimmed)
}

function cut(values: Inputs,param: string): number[] {
  const data=bytesAt(values)
  const [from,to,...extra]=param.split(':')
  if (from===undefined || to===undefined || extra.length) {
    return invalidParam(['使用 起点:终点，例如 0:2。','Use start:end, such as 0:2.'])
  }
  const start=from.trim()==='' ? 0 : endpoint(from)
  const explicitEnd=to.trim()==='' ? undefined : endpoint(to)
  if (explicitEnd!==undefined && explicitEnd<start) {
    return invalidParam(['切片终点不得在起点之前。','The slice end cannot precede its start.'])
  }
  return data.slice(start,explicitEnd)
}

const operators = {
  '>=':(a:number,b:number)=>a>=b,
  '<=':(a:number,b:number)=>a<=b,
  '==':(a:number,b:number)=>a===b,
  '!=':(a:number,b:number)=>a!==b,
  '<':(a:number,b:number)=>a<b,
  '>':(a:number,b:number)=>a>b,
} as const
type Comparison = keyof typeof operators

function filter(values: Inputs,param: string): number[] {
  const raw=param.trim()
  const match=/^(>=|<=|==|!=|<|>)\s*(\d+)$/.exec(raw)
  if (!match || match[0]!==raw) {
    return invalidParam(['使用固定比较，例如 >=65；不接受程序或表达式。','Use one fixed comparison, such as >=65; programs and expressions are not accepted.'])
  }
  const compare=operators[match[1] as Comparison]
  const limit=byte(decimal(match[2]!))
  return bytesAt(values).filter(value=>compare(value,limit))
}

function hexDigit(code: number): number {
  if (code>=48 && code<=57) return code-48
  if (code>=65 && code<=70) return code-55
  if (code>=97 && code<=102) return code-87
  return -1
}

function readHex(value: string): number[] {
  const result: number[]=[]
  let first = -1
  for (let i=0;i<value.length;i++) {
    const code=value.charCodeAt(i)
    if (first<0 && (code===32 || code===9 || code===10 || code===13)) continue
    const digit=hexDigit(code)
    if (digit<0) return invalidParam(['每个十六进制字节需两位；空格只能出现在字节之间。','Each hexadecimal byte needs two digits. Whitespace may appear only between bytes.'])
    if (first<0) first=digit
    else {
      if (result.length>=maxItems) return tooLarge()
      result.push(first*16+digit)
      first=-1
    }
  }
  if (first>=0) return invalidParam(['少了一个十六进制半字节。','The final hexadecimal byte is missing a digit.'])
  return result
}

function decodeAscii(data: number[]): string {
  return data.map(value=>value<=127?String.fromCharCode(value):invalidRange(['ASCII 字节不得大于 127。','ASCII bytes must not exceed 127.'])).join('')
}

function encodeAscii(data: string): number[] {
  if (data.length>maxItems) return tooLarge()
  const values=[]
  for (let i=0;i<data.length;i++) {
    const code=data.charCodeAt(i)
    if (code>127) return invalidRange(['文本含有非 ASCII 字符。','Text contains a non-ASCII character.'])
    values.push(code)
  }
  return values
}

const bytesPair=()=>[p('a','ByteArray',['左字节串','Left bytes']),p('b','ByteArray',['右字节串','Right bytes'])]
const boolPair=()=>[p('a','Bool',['左输入','Left input']),p('b','Bool',['右输入','Right input'])]

const definitions: readonly Operation[] = [
  source('bytes',['字节输入','Byte input'],['逗号分隔的 0–255 整数；留空表示空数组。','Comma-separated integers from 0 to 255. Blank means an empty array.'],'ByteArray','65,66,67',parseBytes),
  source('int',['整数输入','Integer input'],['输入安全范围内的十进制整数。','Enter a safe decimal integer.'],'Int','0',decimal),
  source('text',['文本输入','Text input'],['原样传递文本，包括空格和换行。','Pass through the exact text, including spaces and line breaks.'],'Text','DECODE',text),
  source('bits',['位数组输入','Bit input'],['输入 0101，或者逗号分隔的位。','Enter a bit string such as 0101, or comma-separated bits.'],'BitArray','01000001',parseBits),
  source('matrix',['矩阵输入','Matrix input'],['输入长方形 JSON 整数矩阵，例如 [[1,2],[3,4]]。','Enter a rectangular JSON integer matrix, such as [[1,2],[3,4]].'],'Matrix','[[1,2],[3,4]]',parseMatrix),
  source('grid',['格网输入','Grid input'],['输入每行等宽的 JSON 整数格网。','Enter a JSON integer grid whose rows all have equal width.'],'Grid','[[0,1],[1,0]]',parseMatrix),
  source('sequence',['序列输入','Sequence input'],['输入逗号分隔的十进制整数。','Enter comma-separated decimal integers.'],'Sequence','3,2,4,1',parseSequence),
  source('bool',['布尔输入','Boolean input'],['输入 true 或 false。','Enter true or false.'],'Bool','true',parseBoolean),
  scalar('reverse',['反转','Reverse'],['按相反顺序输出字节。','Emit the bytes in reverse order.'],input('ByteArray'),'ByteArray',values=>bytesAt(values).reverse()),
  scalar('ascii',['ASCII 解码','Decode ASCII'],['把 0–127 字节解码为 ASCII 文本。','Decode bytes 0–127 into ASCII text.'],input('ByteArray'),'Text',values=>decodeAscii(bytesAt(values))),
  scalar('encode-ascii',['ASCII 编码','Encode ASCII'],['把 ASCII 文本显式转换为字节；拒绝非 ASCII。','Explicitly convert ASCII text to bytes; reject non-ASCII characters.'],input('Text'),'ByteArray',values=>encodeAscii(text(take(values,'in')))),
  scalar('hex',['HEX 编码','Encode HEX'],['每个字节输出两个大写十六进制字符。','Encode each byte as two uppercase hexadecimal digits.'],input('ByteArray'),'Text',values=>bytesAt(values).map(value=>value.toString(16).toUpperCase().padStart(2,'0')).join('')),
  scalar('unhex',['HEX 解码','Decode HEX'],['每两个十六进制字符还原一个字节，字节之间可以有空格。','Decode each pair of hexadecimal digits. Whitespace is allowed between bytes.'],input('Text'),'ByteArray',values=>readHex(text(take(values,'in')))),
  scalar('slice',['字节切片','Byte slice'],['起点包含、终点不含，零下标。超出长度截断；例如 0:2。','Zero-based start inclusive, end exclusive. Oversized indices are clipped; e.g. 0:2.'],input('ByteArray'),'ByteArray',cut,'0:2'),
  scalar('xor',['字节 XOR','Byte XOR'],['每个字节与 0–255 的整数密钥做 XOR。','XOR each byte with a single integer key from 0 to 255.'],[p('in','ByteArray',['字节','Bytes']),p('key','Int',['密钥','Key'])],'ByteArray',values=>{
    const key=byte(take(values,'key'))
    return bytesAt(values).map(value=>value^key)
  }),
  scalar('sort',['字节升序','Sort bytes'],['按数值从小到大排序，不按字符排序。','Sort numerically in ascending order, not lexically.'],input('ByteArray'),'ByteArray',values=>bytesAt(values).sort((a,b)=>a-b)),
  scalar('filter',['筛选字节','Filter bytes'],['只接受 <、<=、==、!=、>=、> 加上一个字节数。','Use one of <, <=, ==, !=, >= or > followed by a byte value.'],input('ByteArray'),'ByteArray',filter,'>=65'),
  scalar('concat',['拼接','Concatenate'],['先输出左字节串，再输出右字节串。','Output the left byte sequence followed by the right.'],bytesPair(),'ByteArray',values=>{
    const left=bytesAt(values,'a'),right=bytesAt(values,'b')
    if (left.length+right.length>maxItems) return tooLarge()
    return left.concat(right)
  }),
  scalar('checksum',['8 位校验和','8-bit checksum'],['字节求和后对 256 取余；空串校验和为 0。','Sum the bytes modulo 256. An empty sequence has checksum 0.'],input('ByteArray'),'Int',values=>bytesAt(values).reduce((sum,b)=>(sum+b)%256,0)),
  scalar('and',['与门','AND gate'],['两个布尔输入都为真时输出真。','Emit true only if both Boolean inputs are true.'],boolPair(),'Bool',values=>{
    const left=boolAt(values,'a'),right=boolAt(values,'b')
    return left&&right
  }),
  scalar('not',['非门','NOT gate'],['反转布尔输入。','Invert the Boolean input.'],input('Bool'),'Bool',values=>!boolAt(values)),
  scalar('or',['或门','OR gate'],['至少一个布尔输入为真时输出真。','Emit true if at least one Boolean input is true.'],boolPair(),'Bool',values=>{
    const left=boolAt(values,'a'),right=boolAt(values,'b')
    return left||right
  }),
  scalar('int-equal',['整数相等','Integer equality'],['把两个整数的相等结果作为布尔值。','Compare two integers and report Boolean equality.'],[p('a','Int',['左整数','Left integer']),p('b','Int',['右整数','Right integer'])],'Bool',values=>int(take(values,'a'))===int(take(values,'b'))),
  scalar('choose',['条件选择','Conditional select'],['条件为真选 A，否则选 B。两侧均为字节串。','Select byte sequence A when true, or B when false.'],[p('test','Bool',['条件','Condition']),p('a','ByteArray',['真 · A','True · A']),p('b','ByteArray',['假 · B','False · B'])],'ByteArray',values=>{
    const test=boolAt(values,'test'),a=bytesAt(values,'a'),b=bytesAt(values,'b')
    return test?a:b
  }),
  scalar('transpose',['矩阵转置','Transpose'],['交换行和列。','Exchange rows and columns.'],input('Matrix'),'Matrix',values=>{
    const data=matrix(take(values,'in'))
    return Array.from({length:data[0]?.length??0},(_,col)=>data.map(row=>row[col]!))
  }),
  scalar('pack-bits',['位合成字节','Pack bits'],['每八位转为一个字节；最高位在前。','Pack eight bits per byte, most significant bit first.'],input('BitArray'),'ByteArray',values=>{
    const data=bits(take(values,'in'))
    if (data.length%8!==0) return invalidRange(['位数必须是八的倍数。','The bit count must be a multiple of eight.'])
    return Array.from({length:data.length/8},(_,i)=>data.slice(i*8,i*8+8).reduce((value,bit)=>value*2+bit,0))
  }),
  scalar('unpack-bits',['字节拆位','Unpack bits'],['逐字节展开八位；最高位在前。','Expand each byte into eight bits, most significant bit first.'],input('ByteArray'),'BitArray',values=>{
    const data=bytesAt(values)
    if (data.length*8>maxItems) return tooLarge()
    return data.flatMap(value=>Array.from({length:8},(_,i)=>(value>>(7-i))&1))
  }),
  scalar('sequence-to-bytes',['序列转字节','Sequence to bytes'],['要求所有整数在 0–255 之间。','Require every integer to be in the range 0–255.'],input('Sequence'),'ByteArray',values=>sequence(take(values,'in')).map(byte)),
  define('queue',['队列取首','Queue dequeue'],['分别输出队首和剩余字节。空队列的队首为 -1。','Emit the first byte and the remaining queue. An empty queue has head −1.'],input('ByteArray'),[p('head','Int',['队首','Head']),p('rest','ByteArray',['余项','Rest'])],values=>{
    const data=bytesAt(values)
    return {head:data[0]??-1,rest:data.slice(1)}
  }),
  define('output',['输出','Output'],['把连接值交给工作台输出。','Send the connected value to the workbench output.'],[p('in','Any',['接收值','Value'])],[],values=>{
    take(values,'in')
    return {}
  }),
]

const registry: Record<string,Operation> = Object.create(null)
for (const op of definitions) registry[op.id]=op
export const ops: Record<string,Operation> = Object.freeze(registry)
export { OperationError } from './values.ts'
