/**
 * Shared shape of the opt-in local ADE panel handle. The Server module owns
 * the socket; this type-only module is what Chat and the plugin import so UI
 * code never pulls node:http into its module graph.
 */

export interface AdePanelStartResult {
  readonly ok: boolean
  /** Full page URL including the token in its fragment. */
  readonly url?: string
  readonly error?: string
}

export interface AdePanelStatus {
  readonly url: string
  readonly port: number
  readonly startedAt: number
}

export interface AdePanelHandle {
  /** Start the server if needed; resolves with the tokenized page URL. */
  start(): Promise<AdePanelStartResult>
  /** Stop the server; false when it was not running. */
  stop(): Promise<boolean>
  /** Currently running panel, or null. */
  status(): AdePanelStatus | null
  /** Permanent teardown on TUI exit; later starts fail closed. */
  dispose(): Promise<void>
}
