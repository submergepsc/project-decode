import type { ReactNode } from 'react'

export type Pair = readonly [zh: string, en: string]
export type Language = 'zh' | 'en'
export type Completion = 'solved' | 'assisted'
export interface PanelProps {
  lang: Language
  audioEnabled?: boolean
  draft: string
  setDraft: (value: string) => void
  submit: (value: string) => void
  disabled: boolean
}

export interface Device {
  id: string
  title: Pair
  difficulty: string
  goal: Pair
  rules: readonly Pair[]
  hints: readonly Pair[]
  archive: Pair
  initial: string
  solution: string
  assistDraft?: (draft: string) => string
  solvedDraft?: (draft: string) => string
  autoSubmit?: boolean
  check: (draft: string) => true | Pair
  Panel: (props: PanelProps) => ReactNode
}
