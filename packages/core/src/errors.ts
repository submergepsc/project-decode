import type { Feedback } from './types.js'

// Validation failures are returned as data; malformed inputs at an API boundary
// may throw. Both carry the same localization fields, never translated strings.
export class DecodeError extends Error implements Feedback {
  readonly code: string
  readonly feedbackKey: string
  readonly args?: Feedback['args']

  constructor({ code, feedbackKey, args }: Feedback) {
    super(code)
    this.name = 'DecodeError'
    this.code = code
    this.feedbackKey = feedbackKey
    this.args = args
  }

  toJSON(): Feedback {
    const { code, feedbackKey, args } = this
    return args === undefined ? { code, feedbackKey } : { code, feedbackKey, args }
  }
}
