import { create } from 'zustand'
import { DEFAULT_SHORTCUTS, type ShortcutSettings } from '@shared/types'

interface ShortcutState {
  shortcuts: ShortcutSettings
  /** 从持久化的设置里读一遍(启动时、窗口重新获得焦点时 —— 别的窗口可能改过)。 */
  hydrate: () => Promise<void>
  save: (next: ShortcutSettings) => Promise<void>
}

export const useShortcutStore = create<ShortcutState>((set) => ({
  shortcuts: DEFAULT_SHORTCUTS,

  hydrate: async () => {
    try {
      const s = await window.api.settings.get()
      if (s.shortcuts) set({ shortcuts: s.shortcuts })
    } catch {
      // 读不到就继续用内存里的值
    }
  },

  save: async (next) => {
    set({ shortcuts: next })
    const saved = await window.api.settings.set({ shortcuts: next })
    if (saved.shortcuts) set({ shortcuts: saved.shortcuts })
  }
}))
