// 开发环境自检 / 修复:Windows、macOS、Linux 行为一致,npm install 之后自动运行
// (package.json 的 postinstall),换电脑、换系统、换 Node 版本后也可以手动跑 `npm run setup`。
//
// 1. 确保当前系统 / 架构对应的 Electron 本体真的装好了。
//    electron 自带的 install.js 用 extract-zip 解压,在较新的 Node(如 26)上会解压到一半
//    就静默退出(exit 0),dist/ 里只剩一个许可证文件,`npm run dev` 直接起不来。
//    这里改为:用 electron 自己的 @electron/get 下载(带 checksums.json 校验、走缓存),
//    再用系统自带的解压工具展开 —— macOS 用 ditto(保留 .app 里的符号链接)、
//    Windows 用系统自带的 tar.exe(失败再用 PowerShell Expand-Archive)、Linux 用 unzip。
// 2. 按 Electron 的 ABI 重新编译原生模块(node-pty、ssh2/cpu-features …),
//    等同于原来的 `electron-builder install-app-deps`。
/* eslint-disable @typescript-eslint/explicit-function-return-type -- 纯 JS 脚本,无法标注返回类型 */
import { existsSync, readFileSync, writeFileSync, rmSync, mkdirSync, renameSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { createRequire } from 'node:module'
import { spawnSync, execSync } from 'node:child_process'

const require = createRequire(import.meta.url)
const root = join(import.meta.dirname, '..')
const log = (msg) => console.log(`[setup] ${msg}`)

checkNode()
await ensureElectron()
rebuildNativeDeps()

function checkNode() {
  const { engines } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  const [major, minor] = process.versions.node.split('.').map(Number)
  const [minMajor = 0, minMinor = 0] = (/[\d.]+/.exec(engines?.node ?? '')?.[0] ?? '')
    .split('.')
    .map(Number)
  if (major < minMajor || (major === minMajor && minor < minMinor)) {
    console.error(`[setup] 需要 Node.js ${engines.node},当前是 ${process.version}`)
    process.exit(1)
  }
  log(`Node ${process.version} · ${process.platform}-${process.arch}`)
}

async function ensureElectron() {
  if (process.env.ELECTRON_SKIP_BINARY_DOWNLOAD)
    return log('跳过 Electron 下载(ELECTRON_SKIP_BINARY_DOWNLOAD)')

  const electronDir = dirname(require.resolve('electron/package.json'))
  const { version } = JSON.parse(readFileSync(join(electronDir, 'package.json'), 'utf8'))
  const platform = process.env.npm_config_platform || process.platform
  const arch = resolveArch(platform)
  const platformPath = {
    darwin: 'Electron.app/Contents/MacOS/Electron',
    mas: 'Electron.app/Contents/MacOS/Electron',
    win32: 'electron.exe',
    linux: 'electron',
    freebsd: 'electron',
    openbsd: 'electron'
  }[platform]
  if (!platformPath) throw new Error(`Electron 不支持该平台: ${platform}`)

  const distDir = join(electronDir, 'dist')
  const pathTxt = join(electronDir, 'path.txt')
  const installed = () => {
    try {
      return (
        readFileSync(join(distDir, 'version'), 'utf8').trim().replace(/^v/, '') === version &&
        readFileSync(pathTxt, 'utf8') === platformPath &&
        existsSync(join(distDir, platformPath))
      )
    } catch {
      return false
    }
  }
  if (installed()) return log(`Electron ${version} 已就绪`)

  log(`安装 Electron ${version} (${platform}-${arch}) …`)
  const electronRequire = createRequire(join(electronDir, 'package.json'))
  const { downloadArtifact } = electronRequire('@electron/get')
  const zipPath = await downloadArtifact({
    version,
    artifactName: 'electron',
    force: process.env.force_no_cache === 'true',
    cacheRoot: process.env.electron_config_cache,
    checksums:
      process.env.electron_use_remote_checksums ||
      process.env.npm_config_electron_use_remote_checksums
        ? undefined
        : electronRequire('./checksums.json'),
    platform,
    arch
  })

  rmSync(distDir, { recursive: true, force: true })
  mkdirSync(distDir, { recursive: true })
  unzip(zipPath, distDir)

  // 和 electron/install.js 一致:压缩包里若带 electron.d.ts,移到包根目录。
  const typeDefs = join(distDir, 'electron.d.ts')
  if (existsSync(typeDefs)) renameSync(typeDefs, join(electronDir, 'electron.d.ts'))
  writeFileSync(pathTxt, platformPath)

  if (!installed()) throw new Error(`Electron 解压后仍不完整: ${distDir}`)
  log(`Electron ${version} 已安装`)
}

// 与 electron/install.js 相同:在 macOS 的 Rosetta 下运行 x64 Node 时仍下载 arm64 版。
function resolveArch(platform) {
  const arch = process.env.npm_config_arch || process.arch
  if (
    platform === 'darwin' &&
    process.platform === 'darwin' &&
    arch === 'x64' &&
    !process.env.npm_config_arch
  ) {
    try {
      if (execSync('sysctl -in sysctl.proc_translated').toString().trim() === '1') return 'arm64'
    } catch {
      // 不在 Rosetta 下
    }
  }
  return arch
}

function unzip(zipPath, dest) {
  const candidates = {
    darwin: [['ditto', ['-x', '-k', zipPath, dest]]],
    win32: [
      [
        join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe'),
        ['-xf', zipPath, '-C', dest]
      ],
      [
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          `Expand-Archive -LiteralPath '${zipPath.replace(/'/g, "''")}' -DestinationPath '${dest.replace(/'/g, "''")}' -Force`
        ]
      ]
    ]
  }[process.platform] ?? [
    ['unzip', ['-q', '-o', zipPath, '-d', dest]],
    ['bsdtar', ['-xf', zipPath, '-C', dest]],
    ['python3', ['-m', 'zipfile', '-e', zipPath, dest]]
  ]
  for (const [cmd, args] of candidates) {
    const r = spawnSync(cmd, args, { stdio: 'inherit' })
    if (r.status === 0) return
  }
  throw new Error(`无法解压 ${zipPath}:找不到可用的解压工具`)
}

function rebuildNativeDeps() {
  log('按 Electron ABI 重新编译原生模块 …')
  const cli = join(dirname(require.resolve('electron-builder/package.json')), 'cli.js')
  const r = spawnSync(process.execPath, [cli, 'install-app-deps'], { cwd: root, stdio: 'inherit' })
  if (r.status !== 0) process.exit(r.status ?? 1)
}
