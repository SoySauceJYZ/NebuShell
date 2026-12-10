export interface Group {
  id: string
  name: string
  parentId?: string | null
}

/**
 * Payload for tearing a tab off into another window. `tab` is the renderer's `Tab`
 * object (all plain serializable data); it's typed loosely here so the main process
 * can route it without importing renderer code — the renderer casts back to `Tab`.
 * `cursor` is the drop point in screen coordinates, used to place/target the window.
 */
export interface AdoptPayload {
  tab: Record<string, unknown>
  cursor?: { x: number; y: number }
}

export interface Credential {
  id: string
  name: string
  type: 'password' | 'key'
  username?: string
  password?: string
  privateKey?: string
  passphrase?: string
}

export interface Host {
  id: string
  label: string
  address: string
  port: number
  username: string
  groupId?: string | null
  credentialId?: string | null
  tags?: string[]
  authType: 'password' | 'key' | 'credential'
  password?: string
  privateKey?: string
  passphrase?: string
}

export interface LlmModel {
  id: string
  name: string // model string sent to the API, e.g. "gpt-4o-mini"
  label?: string // optional display name
  contextWindow?: number // 上下文窗口 token 上限;未设置时由模型名推断
}

export interface LlmProvider {
  id: string
  name: string // display name, e.g. "DeepSeek"
  baseUrl: string
  apiKey: string
  models: LlmModel[]
}

export interface LlmSettings {
  providers: LlmProvider[]
  activeProviderId?: string
  activeModelId?: string
}

// Renderer-facing variants that never carry the plaintext key.
export interface LlmProviderPublic {
  id: string
  name: string
  baseUrl: string
  models: LlmModel[]
  hasKey: boolean
}
export interface LlmSettingsPublic {
  providers: LlmProviderPublic[]
  activeProviderId?: string
  activeModelId?: string
}

// Legacy single-config shape kept only for migration.
export interface LlmConfigLegacy {
  baseUrl: string
  apiKey: string
  model: string
}

// ---- 代理管理 (Proxy Manager) ----------------------------------------------

/** 'https' = 与代理之间走 TLS 的 HTTP 代理;'http' = 明文 HTTP 代理(CONNECT 隧道)。 */
export type ProxyType = 'http' | 'https' | 'socks5'

/** 一次代理检测的结果。按检测位置(本机 / 某台主机)分别保存。 */
export interface ProxyCheckResult {
  ok: boolean
  checkedAt: number
  /** TCP 连到代理本身的耗时(ms)。 */
  connectMs?: number
  /** 经代理完成一次 HTTPS 请求的总耗时(ms)。 */
  latencyMs?: number
  /** 经代理看到的出口 IP。 */
  exitIp?: string
  country?: string
  countryCode?: string
  region?: string
  city?: string
  isp?: string
  /** 智能体检测时附带的站点可达性探测(如 https://github.com)。 */
  probe?: { url: string; ok: boolean; status?: number; ms?: number; error?: string }
  error?: string
}

/** 检测位置:本机。其余检测位置的 key 为主机的 vault id。 */
export const PROXY_LOCAL_KEY = 'local'

export interface ProxyEntry {
  id: string
  name: string
  type: ProxyType
  host: string
  port: number
  username?: string
  password?: string
  remark?: string
  createdAt: number
  /** key = 'local' 或 hostId。 */
  checks?: Record<string, ProxyCheckResult>
}

/** 智能体遇到外网连接问题时如何使用代理:关闭 / 先询问用户 / 自动选用。 */
export type AgentProxyMode = 'off' | 'ask' | 'auto'

export interface VaultData {
  hosts: Host[]
  groups: Group[]
  credentials: Credential[]
  llm?: LlmSettings | LlmConfigLegacy
  proxies?: ProxyEntry[]
}

/** Number of records merged in by an import operation. */
export interface VaultImportResult {
  hosts: number
  groups: number
  credentials: number
}

export interface ToolCall {
  id: string
  type: 'function'
  function: { name: string; arguments: string }
}

export type AttachmentKind = 'text' | 'pdf' | 'docx' | 'conversation'

/**
 * A document the user attached to a message, already extracted to text.
 *
 * Only the bounded `preview` travels with the message (and into persistence) — the
 * full text stays in a renderer-side LRU keyed by `id`, and the model pulls more of
 * it on demand via `read_attachment`. That keeps a 50-page PDF out of both the
 * context window and the conversation JSON.
 */
export interface Attachment {
  id: string
  name: string
  kind: AttachmentKind
  /** Original file size in bytes. */
  size: number
  /** Total characters of extracted text (may exceed what `preview` holds). */
  chars: number
  /** PDF only. */
  pages?: number
  preview: string
  truncated: boolean
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool'
  content: string
  tool_calls?: ToolCall[]
  tool_call_id?: string
  /**
   * Images attached to a user message, as `data:image/...;base64,...` URLs. Kept
   * beside `content` so every consumer can keep treating content as plain text;
   * LlmClient folds them into OpenAI multimodal parts on the way out.
   */
  images?: string[]
  /**
   * Documents attached to a user message. Same deal as `images`: kept beside
   * `content`, folded into `<attachment>` envelopes by LlmClient on the way out.
   */
  attachments?: Attachment[]
}

// tool/function definition sent to the LLM (OpenAI format)
export interface ChatTool {
  type: 'function'
  function: {
    name: string
    description: string
    parameters: Record<string, unknown>
  }
}

/**
 * LLM 请求失败的结构化信息(main → renderer 的 `llm:error:<runId>`)。
 * 渲染层据 status / code / body 分类成「鉴权 / 限流 / 上下文超限 / 网络…」再展示。
 */
export interface LlmErrorInfo {
  message: string
  /** HTTP 状态码(请求已到达服务端时)。 */
  status?: number
  /** 响应体原文(截断)。 */
  body?: string
  /** 错误码:Node 网络错误码(ECONNREFUSED…)或内部码(NO_PROVIDER / BAD_CONFIG)。 */
  code?: string
}

export interface AgentConversationMeta {
  id: string
  hostId: string
  title: string
  updatedAt: number
  messageCount: number
}

/** 命令历史来源:用户手输 vs 智能体执行。 */
export type CommandSource = 'user' | 'agent'

/** 一条本地持久化的命令历史,按服务器(hostId)归档。 */
export interface CommandHistoryEntry {
  /** 稳定唯一键,供删除单条使用(时间戳可能碰撞,故不以它作删除键)。 */
  id: string
  command: string
  /** Date.now() at capture。 */
  timestamp: number
  source: CommandSource
}

/**
 * 一条用户自定义的「快捷命令」:保存一批命令,一键写入终端执行。
 * hostId 有值 → 绑定该服务器(点击时新开标签并连接);为空/未设 → 在当前活跃终端执行。
 */
export interface QuickCommand {
  id: string
  title: string
  description: string
  /** 原始多行文本(一批命令,按行执行)。 */
  commands: string
  /** 绑定的服务器 vault id;为空/null 表示不绑定,在当前终端执行。 */
  hostId?: string | null
  /** Date.now() at creation。 */
  createdAt: number
}

/**
 * runInShell 的终局状态,取代过去仅有的 timedOut 布尔:
 * - completed:   命令正常跑完,exitCode 有效。
 * - interrupted: 命令超时/静默/疑似等待输入,系统已自动中断并夺回提示符(终端仍可用)。
 * - stuck:       连按键升级(Ctrl-C/Ctrl-Z 等)都无法恢复,建议断开重连该终端。
 */
export type ShellRunState = 'completed' | 'interrupted' | 'stuck'

export interface RunShellResult {
  output: string
  exitCode: number | null
  timedOut: boolean
  state: ShellRunState
  /** 面向模型的可读诊断/恢复说明(为何中断、如何恢复、是否疑似等待输入等)。 */
  note?: string
}

/**
 * ssh:execFull 的结果。与只回 stdout 的 ssh:exec 不同,它把 stderr 与退出码一并带回,
 * 调用方因此不必再拼 `2>&1`、也不必靠输出内容猜测成败(docker 面板即依赖这一点)。
 */
export interface ExecResult {
  stdout: string
  stderr: string
  /** 通道异常关闭、没拿到 exit-status 时为 null。 */
  code: number | null
}

export interface SshConnectOptions {
  sessionId: string
  host: string
  port: number
  username: string
  password?: string
  privateKey?: string
  passphrase?: string
  /** 有值时:不开登录 shell,改为在 exec 通道上以 PTY 运行该命令(容器终端等)。 */
  execCommand?: string
}

/** 容器文件浏览会话(SSH 到宿主机后,经 docker exec / docker cp 操作容器内文件)。 */
export interface ContainerFsConnectOptions extends SshConnectOptions {
  containerId: string
  /** 'docker' 或 'sudo -n docker' —— 由渲染进程探测得出。 */
  dockerCmd: string
}

/**
 * 容器内目录列表 + 它是怎么来的。
 * viaTar:容器没运行(或镜像里没有 ls)时走 docker cp 的兜底路径;
 * truncated:兜底路径触顶提前中止,列表可能不完整。
 */
export interface ContainerListResult {
  entries: SftpListEntry[]
  viaTar: boolean
  truncated: boolean
}

export interface SftpListEntry {
  name: string
  path: string
  type: 'file' | 'directory' | 'symlink' | 'other'
  size: number
  modifyTime: number
  permissions: string
}

export interface LocalListEntry {
  name: string
  path: string
  type: 'file' | 'directory' | 'symlink' | 'other'
  size: number
  modifyTime: number
}

/** Progress for a recursive file transfer (upload/download/copy/cross-host). */
export interface TransferProgress {
  transferId: string
  phase: 'scan' | 'transfer' | 'done' | 'error'
  currentPath?: string
  doneBytes: number
  totalBytes: number
  doneFiles: number
  totalFiles: number
  error?: string
}

/**
 * Dry-run result for a transfer: what a recursive copy *would* move.
 * Symlinks are skipped by the scanners, so they are excluded here too.
 */
export interface TransferPlan {
  totalFiles: number
  totalBytes: number
}

/** Persisted, non-sensitive app preferences (stored unencrypted, outside the vault). */
export interface AppSettings {
  /** Concurrent in-flight SFTP packets per file for fastGet/fastPut transfers. */
  transferConcurrency: number
  /** Ask GitHub for a newer release shortly after startup. */
  autoCheckUpdate: boolean
  /** 是否开启内置 MCP 服务(让其他智能体使用已保存的服务器)。 */
  mcpEnabled: boolean
  /** MCP 服务监听端口(被占用时自动回退到随机端口)。 */
  mcpPort: number
  /** MCP 访问令牌(Bearer)。首次开启时自动生成,可在设置中重新生成。 */
  mcpToken: string
  /** 智能体遇到外网连接问题时使用代理的策略。 */
  agentProxyMode: AgentProxyMode
  /** 标签页切换快捷键。 */
  shortcuts: ShortcutSettings
}

/**
 * 标签页切换快捷键。组合键写成 `Ctrl+Shift+Tab` / `Alt+\`` 这样的字符串
 * (修饰键顺序固定为 Ctrl、Alt、Shift、Cmd),空串表示不启用。
 */
export interface ShortcutSettings {
  /** 切到 Hosts 主页。 */
  goHosts: string
  /** 「修饰键 + 数字 1–9」跳到第 N 个页签(Hosts 不计入)的修饰键部分,如 `Alt`。 */
  jumpModifier: string
  /** 下一个页签(循环)。 */
  nextTab: string
  /** 上一个页签(循环)。 */
  prevTab: string
}

export const DEFAULT_SHORTCUTS: ShortcutSettings = {
  goHosts: 'Alt+`',
  jumpModifier: 'Alt',
  nextTab: 'Ctrl+Tab',
  prevTab: 'Ctrl+Shift+Tab'
}

/** MCP 服务运行状态(设置页展示用)。 */
export interface McpStatus {
  running: boolean
  port: number | null
  /** 本机可用于连接的地址(含回环与局域网 IP),形如 http://192.168.1.5:46300/mcp。 */
  urls: string[]
  error?: string
}

export const DEFAULT_MCP_PORT = 46300

export const DEFAULT_TRANSFER_CONCURRENCY = 64
export const MIN_TRANSFER_CONCURRENCY = 1
export const MAX_TRANSFER_CONCURRENCY = 256

export const DEFAULT_APP_SETTINGS: AppSettings = {
  transferConcurrency: DEFAULT_TRANSFER_CONCURRENCY,
  autoCheckUpdate: true,
  mcpEnabled: false,
  mcpPort: DEFAULT_MCP_PORT,
  mcpToken: '',
  agentProxyMode: 'ask',
  shortcuts: DEFAULT_SHORTCUTS
}

// ---- 更新检查 (Update check) -------------------------------------------------

/** 发布包所在的 GitHub 仓库(owner/repo)。 */
export const UPDATE_GITHUB_REPO = 'SoySauceJYZ/NebuShell'

/** Release 里与当前平台匹配的安装包。 */
export interface UpdateAsset {
  name: string
  /** 浏览器下载直链。 */
  url: string
  /** 字节数。 */
  size: number
}

/** 一次更新检查的结果。 */
export interface UpdateInfo {
  /** 当前运行的版本。 */
  currentVersion: string
  /** GitHub 上最新发布的版本号(已去掉 v 前缀)。 */
  latestVersion: string
  /** 最新版本是否比当前版本新。 */
  hasUpdate: boolean
  /** Release 页面地址;没有匹配安装包时回退到这里。 */
  releaseUrl: string
  /** Release 标题。 */
  releaseName: string
  /** Release 说明(Markdown 原文)。 */
  notes: string
  /** 发布时间(ISO 字符串)。 */
  publishedAt: string
  /** 与当前平台/架构匹配的安装包;无匹配项时为 null。 */
  asset: UpdateAsset | null
  /** 本次检查完成的时间戳。 */
  checkedAt: number
}

// ---- 远程桌面 (Remote Desktop) ----------------------------------------------

/** 被控端服务启动后的信息:控制端据此连接。 */
export interface RdStartResult {
  port: number
  /** 本机所有局域网 IPv4 地址,供控制端选用。 */
  ips: string[]
  /** 6 位随机访问码,控制端连接时必须提供。 */
  accessCode: string
}

/** 被控端当前状态。 */
export interface RdAgentStatus {
  serving: boolean
  port: number
  ips: string[]
  accessCode: string
  /** 当前是否有控制端已连接。 */
  peerConnected: boolean
}

/** 可序列化的 ICE 候选(避免在 main 侧依赖 DOM 的 RTCIceCandidateInit 类型)。 */
export interface RdIceCandidate {
  candidate?: string
  sdpMid?: string | null
  sdpMLineIndex?: number | null
  usernameFragment?: string | null
}

/** WebRTC 信令消息(SDP / ICE),经 main 的 ws 通道在两端间转发。 */
export type RdSignal =
  { kind: 'offer' | 'answer'; sdp: string } | { kind: 'ice'; candidate: RdIceCandidate }

/** 控制端捕获、转发给被控端注入的输入事件。坐标为相对画面的归一化值 0..1。 */
export type RdInputEvent =
  | { type: 'move'; x: number; y: number }
  | { type: 'down' | 'up'; x: number; y: number; button: number }
  | { type: 'wheel'; dx: number; dy: number }
  | { type: 'key'; down: boolean; code: string }
  // 以下两种主要给「画面操控 Agent」用:整段文本键入与可靠的双击。
  | { type: 'text'; text: string }
  | { type: 'double'; x: number; y: number; button: number }

/** 被控端主屏采集源信息(经 desktopCapturer 获取,供 getUserMedia 使用)。 */
export interface RdScreenSource {
  id: string
  width: number
  height: number
}

/** 远程命令行(被控端 PowerShell / cmd 终端)启动参数。 */
export interface RdShellOpts {
  shell: 'powershell' | 'cmd'
  cols: number
  rows: number
}

/** 被控端一块显示器的信息(供控制端切换显示器用)。 */
export interface RdScreen {
  /** desktopCapturer 采集源 id(getUserMedia 的 chromeMediaSourceId)。 */
  sourceId: string
  /** Electron display id(字符串化),供 main 计算注入坐标的显示器边界。 */
  displayId: string
  /** 展示名,如「显示器 1」。 */
  name: string
  /** 物理像素宽高。 */
  width: number
  height: number
  primary: boolean
}

export interface HistoryVersion {
  id: string
  label: string
  mtime: number
}

export interface HistoryDocument {
  fileKey: string
  hostId: string
  remotePath: string
  fileName: string
  versionCount: number
  updatedAt: number
}
