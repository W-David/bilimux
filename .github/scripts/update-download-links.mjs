import { readFile, writeFile } from 'node:fs/promises'

const repo = process.env.REPO || process.env.GITHUB_REPOSITORY
const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN
const releaseTag = process.env.RELEASE_TAG || ''
const isPrerelease = process.env.RELEASE_PRERELEASE === 'true'

if (!repo) throw new Error('REPO is required')

const headers = {
  Accept: 'application/vnd.github+json',
  'User-Agent': 'bilimux-docs'
}
if (token) headers.Authorization = `Bearer ${token}`

const endpoint =
  releaseTag && !isPrerelease
    ? `https://api.github.com/repos/${repo}/releases/tags/${encodeURIComponent(releaseTag)}`
    : `https://api.github.com/repos/${repo}/releases/latest`

const response = await fetch(endpoint, { headers })
if (!response.ok) {
  throw new Error(`GitHub API ${response.status}: ${await response.text()}`)
}
const release = await response.json()
const names = release.assets.map(asset => asset.name)

const pick = (pattern, label) => {
  const name = names.find(asset => pattern.test(asset))
  if (!name) throw new Error(`Missing ${label} asset in ${release.tag_name}`)
  return name
}

const assets = {
  windows: pick(/-setup\.exe$/i, 'Windows installer'),
  macos: pick(/\.dmg$/i, 'macOS DMG'),
  appimage: pick(/\.appimage$/i, 'Linux AppImage'),
  deb: pick(/\.deb$/i, 'Linux deb')
}

const links = Object.fromEntries(
  Object.entries(assets).map(([key, name]) => [
    key,
    `https://github.com/${repo}/releases/latest/download/${encodeURIComponent(name)}`
  ])
)

const labels = {
  'README.md': {
    windows: 'Windows x64 下载',
    macos: 'macOS Apple Silicon 下载',
    appimage: 'Linux AppImage 下载',
    deb: 'Linux deb 下载'
  },
  'README.en.md': {
    windows: 'Download for Windows x64',
    macos: 'Download for macOS Apple Silicon',
    appimage: 'Download Linux AppImage',
    deb: 'Download Linux .deb'
  }
}

const badges = {
  windows: 'https://img.shields.io/badge/Windows-x64-2f2f33?style=for-the-badge&logo=windows&logoColor=white',
  macos: 'https://img.shields.io/badge/macOS-Apple%20Silicon-2f2f33?style=for-the-badge&logo=apple&logoColor=white',
  appimage: 'https://img.shields.io/badge/Linux-AppImage-2f2f33?style=for-the-badge&logo=linux&logoColor=white',
  deb: 'https://img.shields.io/badge/Linux-deb-2f2f33?style=for-the-badge&logo=debian&logoColor=white'
}

const render = alt => [
  '<p align="center">',
  ...['windows', 'macos', 'appimage', 'deb'].flatMap(key => [
    `  <a href="${links[key]}">`,
    `    <img src="${badges[key]}" alt="${alt[key]}" />`,
    '  </a>'
  ]),
  '</p>'
].join('\n')

const start = '<!-- latest-downloads:start -->'
const end = '<!-- latest-downloads:end -->'

for (const [file, alt] of Object.entries(labels)) {
  const text = await readFile(file, 'utf8')
  const from = text.indexOf(start)
  const to = text.indexOf(end)
  if (from < 0 || to < 0 || to < from) throw new Error(`Markers not found in ${file}`)
  const next = text.slice(0, from + start.length) + '\n' + render(alt) + '\n' + text.slice(to)
  if (next !== text) {
    await writeFile(file, next)
    console.log(`Updated ${file}`)
  } else {
    console.log(`${file} already up to date`)
  }
}

console.log(`Latest release: ${release.tag_name}`)
