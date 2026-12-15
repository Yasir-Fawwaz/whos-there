export type OwlRisk = 'green' | 'amber' | 'red'

/** The recorded voices the owl can speak in. */
export type OwlVoice = 'heart' | 'bella' | 'michael'

/** The permission ask the owl is acting out right now. */
export type OwlAsk = {
  /** The tool being asked about, as the engine names it. */
  tool: string
  /** Which scene the owl plays: knock, edit, delete, command … */
  scene: string
  risk: OwlRisk
  /** One plain sentence: "Wants to delete files". */
  head: string
  /** A short label: a path, a command, a domain. */
  target: string
}

declare module 'claude-code' {
  interface PluginState {
    'whos-there': { ask: OwlAsk | null; voice: boolean; voiceName: OwlVoice }
  }
}
