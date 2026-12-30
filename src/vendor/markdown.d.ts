export default class Markdown {
  constructor(opts: { html: false; breaks: boolean; maxNesting: number })
  disable(names: string[]): this
  render(value: string): string
  renderer: { rules: Record<string, () => string> }
}
