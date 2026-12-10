import { useState } from 'react'
import { Keyboard, RotateCcw, X } from 'lucide-react'
import { DEFAULT_SHORTCUTS, type ShortcutSettings } from '@shared/types'
import { useShortcutStore } from '../store/useShortcutStore'
import {
  comboFromEvent,
  displayCombo,
  hasCommandModifier,
  isFunctionKeyCombo
} from '../lib/shortcuts'
import { IS_WEB } from '../lib/env'

const isMac = !IS_WEB && window.electron.process.platform === 'darwin'

const JUMP_MODIFIERS: { value: string; label: string }[] = [
  { value: 'Alt', label: isMac ? 'Option' : 'Alt' },
  { value: 'Ctrl', label: 'Ctrl' },
  { value: 'Ctrl+Alt', label: isMac ? 'Ctrl+Option' : 'Ctrl+Alt' },
  { value: 'Ctrl+Shift', label: 'Ctrl+Shift' },
  { value: 'Alt+Shift', label: isMac ? 'Option+Shift' : 'Alt+Shift' },
  ...(isMac ? [{ value: 'Cmd', label: '⌘' }] : []),
  { value: '', label: '不启用' }
]

type ComboKey = 'goHosts' | 'nextTab' | 'prevTab'

const COMBO_ROWS: { key: ComboKey; label: string }[] = [
  { key: 'goHosts', label: '切换到 Hosts 主页' },
  { key: 'nextTab', label: '下一个页签' },
  { key: 'prevTab', label: '上一个页签' }
]

/** 点一下进入录制,按下新组合即保存;Esc 取消,Backspace / Delete 清空。 */
function ComboRecorder({
  value,
  onChange
}: {
  value: string
  onChange: (combo: string) => void
}): React.ReactElement {
  const [recording, setRecording] = useState(false)
  const [hint, setHint] = useState('')

  const onKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>): void => {
    if (!recording) return
    e.preventDefault()
    e.stopPropagation()
    const native = e.nativeEvent
    const combo = comboFromEvent(native)
    if (!combo) return // 只按了修饰键,继续等
    if (combo === 'Esc') {
      setRecording(false)
      setHint('')
      return
    }
    if (combo === 'Backspace' || combo === 'Delete') {
      onChange('')
      setRecording(false)
      setHint('')
      return
    }
    if (!hasCommandModifier(combo) && !isFunctionKeyCombo(combo)) {
      setHint('需要带 Ctrl / Alt' + (isMac ? ' / ⌘' : '') + ',否则会影响正常输入')
      return
    }
    if (/^(Ctrl|Alt|Shift|Cmd)(\+(Ctrl|Alt|Shift|Cmd))*\+[1-9]$/.test(combo)) {
      // 「修饰键+数字」交给「跳到第 N 个」那一行统一设置,单独绑会互相抢。
      setHint('数字键请在「跳到第 N 个页签」里设置')
      return
    }
    onChange(combo)
    setRecording(false)
    setHint('')
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-1">
        <button
          data-shortcut-recorder=""
          type="button"
          onClick={() => {
            setRecording(true)
            setHint('')
          }}
          onBlur={() => {
            setRecording(false)
            setHint('')
          }}
          onKeyDown={onKeyDown}
          className={`min-w-[150px] rounded-[var(--radius-sm)] border px-2.5 py-1 text-center font-mono text-xs transition ${
            recording
              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'border-[var(--panel-border)] bg-[var(--content-bg)] text-[var(--text-dark)] hover:border-[var(--accent)]'
          }`}
        >
          {recording ? '请按下快捷键…' : value ? displayCombo(value) : '未设置'}
        </button>
        <button
          type="button"
          title="清除"
          disabled={!value}
          onClick={() => onChange('')}
          className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--nav-bg-hover)] hover:text-[var(--text-dark)] disabled:invisible"
        >
          <X size={13} />
        </button>
      </div>
      {hint && <div className="text-[11px] text-[var(--danger)]">{hint}</div>}
    </div>
  )
}

export function ShortcutSettingsCard({ onSaved }: { onSaved: () => void }): React.ReactElement {
  const { shortcuts, save } = useShortcutStore()

  const update = (patch: Partial<ShortcutSettings>): void => {
    void save({ ...shortcuts, ...patch }).then(onSaved)
  }

  // 同一个组合绑在两个动作上时,只有排在前面的那个会生效。
  const counts = new Map<string, number>()
  for (const { key } of COMBO_ROWS) {
    const v = shortcuts[key]
    if (v) counts.set(v, (counts.get(v) ?? 0) + 1)
  }
  const isDefault = (Object.keys(DEFAULT_SHORTCUTS) as (keyof ShortcutSettings)[]).every(
    (k) => shortcuts[k] === DEFAULT_SHORTCUTS[k]
  )
  const jumpLabel = JUMP_MODIFIERS.find((m) => m.value === shortcuts.jumpModifier)

  return (
    <div className="card mb-4 max-w-xl p-4">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
          <Keyboard size={16} strokeWidth={1.75} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-3">
            <div className="text-sm font-medium text-[var(--text-dark)]">标签页快捷键</div>
            <button
              onClick={() => update(DEFAULT_SHORTCUTS)}
              disabled={isDefault}
              className="btn-secondary shrink-0"
              title="恢复默认"
            >
              <RotateCcw size={14} />
              默认
            </button>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
            数字按标签栏从左到右计数,Hosts 主页不算在内(1 = 第一个打开的终端等页签)。
            快捷键在终端里按下时由 NebuShell 处理,不会发给远程服务器。点击按钮后按下新组合即可修改,
            Esc 取消,Backspace 清除。
          </p>

          <div className="mt-3 divide-y divide-[var(--panel-border)]">
            {COMBO_ROWS.slice(0, 1).map(({ key, label }) => (
              <Row key={key} label={label} conflict={(counts.get(shortcuts[key]) ?? 0) > 1}>
                <ComboRecorder value={shortcuts[key]} onChange={(v) => update({ [key]: v })} />
              </Row>
            ))}

            <Row label="跳到第 N 个页签">
              <div className="flex items-center gap-1.5">
                <select
                  value={jumpLabel ? shortcuts.jumpModifier : ''}
                  onChange={(e) => update({ jumpModifier: e.target.value })}
                  className="rounded-[var(--radius-sm)] border border-[var(--panel-border)] bg-[var(--content-bg)] px-2 py-1 text-xs text-[var(--text-dark)]"
                >
                  {JUMP_MODIFIERS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
                <span
                  className={`font-mono text-xs ${
                    shortcuts.jumpModifier ? 'text-[var(--text-dark)]' : 'text-[var(--text-muted)]'
                  }`}
                >
                  + 1 … 9
                </span>
                {/* 和清除按钮对齐 */}
                <span className="w-[21px]" />
              </div>
            </Row>

            {COMBO_ROWS.slice(1).map(({ key, label }) => (
              <Row key={key} label={label} conflict={(counts.get(shortcuts[key]) ?? 0) > 1}>
                <ComboRecorder value={shortcuts[key]} onChange={(v) => update({ [key]: v })} />
              </Row>
            ))}
          </div>

          {IS_WEB && (
            <div className="mt-2 text-[11px] text-[var(--text-muted)]">
              浏览器会抢先占用部分组合(如 Ctrl+Tab 切换浏览器标签),这类组合在 Web
              版里不生效,可改成别的键。
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function Row({
  label,
  conflict,
  children
}: {
  label: string
  conflict?: boolean
  children: React.ReactNode
}): React.ReactElement {
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <div className="text-sm text-[var(--text-dark)]">
        {label}
        {conflict && (
          <span className="ml-2 text-[11px] text-[var(--danger)]">与其它快捷键重复</span>
        )}
      </div>
      {children}
    </div>
  )
}
