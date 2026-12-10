import { app } from 'electron'
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'fs'
import { join, dirname } from 'path'
import {
  DEFAULT_APP_SETTINGS,
  DEFAULT_SHORTCUTS,
  MIN_TRANSFER_CONCURRENCY,
  MAX_TRANSFER_CONCURRENCY,
  type AppSettings,
  type ShortcutSettings
} from '../../shared/types'

/**
 * Lightweight, unencrypted persistence for non-sensitive app preferences.
 * Kept separate from the vault so settings are readable without unlocking.
 */
export class SettingsManager {
  private filePath: string
  private data: AppSettings

  constructor() {
    this.filePath = join(app.getPath('userData'), 'settings.json')
    this.data = this.load()
  }

  private load(): AppSettings {
    try {
      if (existsSync(this.filePath)) {
        const raw = JSON.parse(readFileSync(this.filePath, 'utf8')) as Partial<AppSettings>
        return this.sanitize(raw)
      }
    } catch {
      // fall through to defaults on any parse/read error
    }
    return { ...DEFAULT_APP_SETTINGS }
  }

  /** Coerce arbitrary/partial input into a valid, fully-populated settings object. */
  private sanitize(raw: Partial<AppSettings>): AppSettings {
    return {
      transferConcurrency: clampConcurrency(
        raw.transferConcurrency ?? DEFAULT_APP_SETTINGS.transferConcurrency
      ),
      autoCheckUpdate:
        typeof raw.autoCheckUpdate === 'boolean'
          ? raw.autoCheckUpdate
          : DEFAULT_APP_SETTINGS.autoCheckUpdate,
      mcpEnabled:
        typeof raw.mcpEnabled === 'boolean' ? raw.mcpEnabled : DEFAULT_APP_SETTINGS.mcpEnabled,
      mcpPort:
        Number.isInteger(raw.mcpPort) && raw.mcpPort! >= 1024 && raw.mcpPort! <= 65535
          ? raw.mcpPort!
          : DEFAULT_APP_SETTINGS.mcpPort,
      mcpToken: typeof raw.mcpToken === 'string' ? raw.mcpToken : DEFAULT_APP_SETTINGS.mcpToken,
      agentProxyMode:
        raw.agentProxyMode === 'off' || raw.agentProxyMode === 'ask' || raw.agentProxyMode === 'auto'
          ? raw.agentProxyMode
          : DEFAULT_APP_SETTINGS.agentProxyMode,
      shortcuts: sanitizeShortcuts(raw.shortcuts)
    }
  }

  get(): AppSettings {
    return { ...this.data }
  }

  /** Merge a partial patch, persist, and return the effective settings. */
  update(patch: Partial<AppSettings>): AppSettings {
    this.data = this.sanitize({ ...this.data, ...patch })
    this.persist()
    return this.get()
  }

  private persist(): void {
    mkdirSync(dirname(this.filePath), { recursive: true })
    writeFileSync(this.filePath, JSON.stringify(this.data, null, 2))
  }
}

/** 逐个字段校验:缺失或类型不对就用默认值(空串表示用户主动关掉,原样保留)。 */
function sanitizeShortcuts(raw: unknown): ShortcutSettings {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const pick = (key: keyof ShortcutSettings): string => {
    const v = src[key]
    return typeof v === 'string' && v.length <= 40 ? v : DEFAULT_SHORTCUTS[key]
  }
  return {
    goHosts: pick('goHosts'),
    jumpModifier: pick('jumpModifier'),
    nextTab: pick('nextTab'),
    prevTab: pick('prevTab')
  }
}

export function clampConcurrency(n: number): number {
  const v = Math.round(Number(n))
  if (!Number.isFinite(v)) return DEFAULT_APP_SETTINGS.transferConcurrency
  return Math.min(MAX_TRANSFER_CONCURRENCY, Math.max(MIN_TRANSFER_CONCURRENCY, v))
}

export const settingsManager = new SettingsManager()
