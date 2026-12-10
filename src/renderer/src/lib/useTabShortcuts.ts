import { useEffect } from 'react'
import { useSessionStore, type LayoutNode, type Tab } from '../store/useSessionStore'
import { useShortcutStore } from '../store/useShortcutStore'
import { comboFromEvent, digitFromEvent, modifiersFromEvent } from './shortcuts'

/** 录快捷键的按钮(设置页)带这个属性:在里面按键时全局快捷键不响应。 */
const SHORTCUT_RECORDER_ATTR = 'data-shortcut-recorder'

const HOSTS_TAB: Tab = { id: 'hosts', kind: 'hosts', title: 'Hosts' }

function collectTabIds(node: LayoutNode, out: string[]): void {
  if (node.type === 'pane') out.push(...node.tabIds)
  else node.children.forEach((c) => collectTabIds(c, out))
}

/**
 * 标签栏上从左到右看到的顺序。不分屏时顶部标签栏按 tabs 数组渲染;
 * 分屏后每个 pane 各有一条标签栏,按 pane 从左到右 / 从上到下依次拼起来。
 */
function visibleTabOrder(): string[] {
  const { tabs, layout } = useSessionStore.getState()
  if (layout.type === 'pane') return tabs.map((t) => t.id)
  const ids: string[] = []
  collectTabIds(layout, ids)
  return ids
}

function activate(id: string): void {
  const { activeTabId, setActiveTab } = useSessionStore.getState()
  if (id === activeTabId) return
  // 焦点还留在旧 tab 里(比如终端的隐藏输入框)的话,切过去后继续打字会打进
  // 看不见的旧终端。先放掉焦点;切到终端时终端自己会重新聚焦。
  ;(document.activeElement as HTMLElement | null)?.blur?.()
  setActiveTab(id)
}

type Action = { kind: 'hosts' } | { kind: 'jump'; n: number } | { kind: 'cycle'; dir: 1 | -1 }

function resolveAction(e: KeyboardEvent): Action | null {
  const { goHosts, jumpModifier, nextTab, prevTab } = useShortcutStore.getState().shortcuts
  const combo = comboFromEvent(e)
  if (combo) {
    if (goHosts && combo === goHosts) return { kind: 'hosts' }
    if (nextTab && combo === nextTab) return { kind: 'cycle', dir: 1 }
    if (prevTab && combo === prevTab) return { kind: 'cycle', dir: -1 }
  }
  if (jumpModifier) {
    const n = digitFromEvent(e)
    if (n !== null && modifiersFromEvent(e) === jumpModifier) return { kind: 'jump', n }
  }
  return null
}

function run(action: Action): void {
  const order = visibleTabOrder()
  switch (action.kind) {
    case 'hosts': {
      if (order.includes('hosts')) activate('hosts')
      else {
        // 分屏后 Hosts 可能被关掉了:重新打开。
        ;(document.activeElement as HTMLElement | null)?.blur?.()
        useSessionStore.getState().openTab(HOSTS_TAB)
      }
      return
    }
    case 'jump': {
      // Hosts 用单独的快捷键,数字从第一个非 Hosts 的页签开始数。
      const id = order.filter((t) => t !== 'hosts')[action.n - 1]
      if (id) activate(id)
      return
    }
    case 'cycle': {
      if (order.length < 2) return
      const cur = order.indexOf(useSessionStore.getState().activeTabId)
      const next = (cur + action.dir + order.length) % order.length
      activate(order[next])
      return
    }
  }
}

/** 全局标签页切换快捷键(Alt+` / Alt+1…9 / Ctrl+Tab 等,可在设置里改)。 */
export function useTabShortcuts(): void {
  useEffect(() => {
    const hydrate = (): void => void useShortcutStore.getState().hydrate()
    hydrate()

    // 捕获阶段挂在 window 上:比终端(xterm)和编辑器(Monaco)自己的按键处理更早,
    // 命中后截住,快捷键不会再被当成输入发给远程。
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.isComposing) return
      const target = e.target as Element | null
      if (target?.closest?.(`[${SHORTCUT_RECORDER_ATTR}]`)) return
      const action = resolveAction(e)
      if (!action) return
      e.preventDefault()
      e.stopPropagation()
      run(action)
    }
    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('focus', hydrate)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('focus', hydrate)
    }
  }, [])
}
