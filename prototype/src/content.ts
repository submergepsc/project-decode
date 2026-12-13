import parity from '../../fixtures/P01.json'
import protocol from '../../fixtures/P02.json'
import lights from '../../fixtures/P03.json'
import { parseLightsContent, parseParityContent, parseProtocolContent } from './rules.ts'

export const parityPuzzle = parseParityContent(parity)
export const protocolPuzzle = parseProtocolContent(protocol)
export const lightsPuzzle = parseLightsContent(lights)
