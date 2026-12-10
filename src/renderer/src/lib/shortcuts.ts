// 快捷键组合的表示与匹配。组合写成 `Ctrl+Alt+Shift+Cmd+键` 的字符串,修饰键顺序固定,
// 键名取自 KeyboardEvent.code(与键盘布局、Shift 状态无关:Alt+` 和 Alt+Shift+` 的
// code 都是 Backquote,不会因为 Shift 把 ` 变成 ~ 而对不上)。

type Modifier = 'Ctrl' | 'Alt' | 'Shift' | 'Cmd'

const SPECIAL_CODES: Record<string, string> = {
  Backquote: '`',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Tab: 'Tab',
  Space: 'Space',
  Enter: 'Enter',
  Escape: 'Esc',
  Backspace: 'Backspace',
  Delete: 'Delete',
  Insert: 'Insert',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right'
}

/** KeyboardEvent.code → 组合里的键名;纯修饰键或不认识的键返回 null。 */
export function keyNameFromCode(code: string): string | null {
  if (/^Key[A-Z]$/.test(code)) return code.slice(3)
  if (/^Digit[0-9]$/.test(code)) return code.slice(5)
  if (/^Numpad[0-9]$/.test(code)) return code
  if (/^F([1-9]|1[0-9]|2[0-4])$/.test(code)) return code
  return SPECIAL_CODES[code] ?? null
}

const KEY_ALIASES: Record<string, string> = {
  ' ': 'Space',
  Escape: 'Esc',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right'
}
const NAMED_KEYS = new Set(Object.values(SPECIAL_CODES))

/**
 * code 为空或不认识时(部分远程桌面 / VNC / 自动化工具发出的事件就是这样)退回用 e.key。
 * 只认不受 Shift 影响也能对上的键:字母、数字、上面表里的符号和功能键。
 */
function keyNameFromKey(key: string): string | null {
  if (/^[a-z]$/i.test(key)) return key.toUpperCase()
  if (/^[0-9]$/.test(key)) return key
  if (/^F([1-9]|1[0-9]|2[0-4])$/.test(key)) return key
  const alias = KEY_ALIASES[key] ?? key
  return NAMED_KEYS.has(alias) ? alias : null
}

function keyNameFromEvent(e: KeyboardEvent): string | null {
  return keyNameFromCode(e.code) ?? keyNameFromKey(e.key)
}

function modifiersOf(e: KeyboardEvent): Modifier[] {
  const mods: Modifier[] = []
  if (e.ctrlKey) mods.push('Ctrl')
  if (e.altKey) mods.push('Alt')
  if (e.shiftKey) mods.push('Shift')
  if (e.metaKey) mods.push('Cmd')
  return mods
}

/** 按键事件 → 组合字符串;只按了修饰键时返回 null。 */
export function comboFromEvent(e: KeyboardEvent): string | null {
  const key = keyNameFromEvent(e)
  if (!key) return null
  return [...modifiersOf(e), key].join('+')
}

/** 只取修饰键部分,如 `Ctrl+Shift`;没按修饰键时返回空串。 */
export function modifiersFromEvent(e: KeyboardEvent): string {
  return modifiersOf(e).join('+')
}

/** 组合里是否带了「真正的」修饰键(Shift 单独不算 —— Shift+字母就是在打大写)。 */
export function hasCommandModifier(combo: string): boolean {
  return combo.split('+').some((p) => p === 'Ctrl' || p === 'Alt' || p === 'Cmd')
}

/** 功能键(F1–F24)不带修饰键也可以单独做快捷键。 */
export function isFunctionKeyCombo(combo: string): boolean {
  return /(^|\+)F\d+$/.test(combo)
}

/** 「修饰键 + 1–9」里的数字;不是数字键返回 null。小键盘数字也算。 */
export function digitFromEvent(e: KeyboardEvent): number | null {
  const m = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)
  if (m) return Number(m[1])
  // code 缺失时退回 e.key(带 Shift 时 key 是 ! @ # 之类,自然对不上)。
  return !e.code && /^[1-9]$/.test(e.key) ? Number(e.key) : null
}

const isMac = typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform)

/** 展示用:mac 上把 Alt/Cmd 显示成 Option/⌘,其它照原样。 */
export function displayCombo(combo: string): string {
  if (!combo) return ''
  if (!isMac) return combo
  return combo
    .split('+')
    .map((p) => (p === 'Alt' ? 'Option' : p === 'Cmd' ? '⌘' : p))
    .join('+')
}
