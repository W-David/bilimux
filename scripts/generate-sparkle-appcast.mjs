import { spawnSync } from 'node:child_process'
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import path from 'node:path'

const repository = 'W-David/bilimux'
const tagPrefix = 'v'
const packageJson = JSON.parse(readFileSync('package.json', 'utf8'))
const tag = process.env.RELEASE_TAG || `v${packageJson.version}`
const version = tag.replace(/^v/, '')
const zipName = `BiliMux-${version}-arm64-mac.zip`
const distDir = path.resolve('dist')
const sourceZip = path.join(distDir, zipName)
const archivesDir = path.join(distDir, 'sparkle-appcast')
const appcastPath = path.join(archivesDir, 'appcast.xml')

if (!existsSync(sourceZip)) {
  throw new Error(`Missing macOS archive: ${sourceZip}`)
}

let keyFile = ''
let temporaryKeyFile = ''
const envKey = process.env.SPARKLE_ED_PRIVATE_KEY?.trim()
if (envKey) {
  temporaryKeyFile = path.join(tmpdir(), `bilimux-sparkle-ed-key-${process.pid}`)
  writeFileSync(temporaryKeyFile, envKey, { mode: 0o600 })
  chmodSync(temporaryKeyFile, 0o600)
  keyFile = temporaryKeyFile
} else if (process.env.SPARKLE_ED_KEY_FILE && existsSync(process.env.SPARKLE_ED_KEY_FILE)) {
  keyFile = process.env.SPARKLE_ED_KEY_FILE
} else {
  const localKey = path.join(homedir(), '.config', 'bilimux', 'sparkle-ed-key')
  if (existsSync(localKey)) keyFile = localKey
}

if (!keyFile) {
  throw new Error('SPARKLE_ED_PRIVATE_KEY is not configured')
}

try {
  rmSync(archivesDir, { recursive: true, force: true })
  mkdirSync(archivesDir, { recursive: true })
  copyFileSync(sourceZip, path.join(archivesDir, zipName))

  const cli = path.resolve('node_modules/electron-sparkle-updater/bin/electron-sparkle-updater.js')
  const result = spawnSync(
    process.execPath,
    [
      cli,
      'generate-appcast',
      archivesDir,
      '--ed-key-file',
      keyFile,
      '--download-url-prefix',
      `https://github.com/${repository}/releases/download/${tag}/`,
      '--repo',
      repository,
      '--tag-prefix',
      tagPrefix
    ],
    { cwd: process.cwd(), stdio: 'inherit' }
  )

  if (result.error) throw result.error
  if (result.status !== 0) {
    throw new Error(`generate-appcast failed with exit code ${result.status ?? 'unknown'}`)
  }
  if (!existsSync(appcastPath)) {
    throw new Error(`appcast.xml was not generated at ${appcastPath}`)
  }
  console.log(`Sparkle appcast generated: ${appcastPath}`)
} finally {
  if (temporaryKeyFile) rmSync(temporaryKeyFile, { force: true })
}
