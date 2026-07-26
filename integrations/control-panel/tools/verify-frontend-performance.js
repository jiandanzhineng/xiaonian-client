#!/usr/bin/env node

const fs = require('fs')
const path = require('path')
const zlib = require('zlib')

const root = path.resolve(__dirname, '..')
const dist = path.join(root, 'frontend/dist')
const assetsDir = path.join(dist, 'assets')
const indexPath = path.join(dist, 'index.html')
const failures = []

function fail(message) {
  failures.push(message)
}

function assertBudget(condition, message) {
  if (!condition) fail(message)
}

function bytesToKiB(bytes) {
  return `${(bytes / 1024).toFixed(2)} KiB`
}

function readFileInfo(file) {
  const filePath = path.join(assetsDir, file)
  const buffer = fs.readFileSync(filePath)
  return {
    file,
    raw: buffer.length,
    gzip: zlib.gzipSync(buffer).length,
  }
}

function findAssets(prefix, ext) {
  const suffix = ext ? `.${ext}` : ''
  return assetFiles.filter((file) => file.startsWith(`${prefix}-`) && (!suffix || file.endsWith(suffix))).sort()
}

function requireSingleAsset(prefix, ext) {
  const matches = findAssets(prefix, ext)
  assertBudget(matches.length === 1, `${prefix} ${ext || ''} chunk 应该存在且只有一个，当前 ${matches.length} 个。`)
  return matches[0] || ''
}

function assertAssetBudget(file, budgets, label) {
  if (!file) return null
  const info = readFileInfo(file)
  if (budgets.raw) {
    assertBudget(info.raw <= budgets.raw, `${label} raw 体积超预算：${bytesToKiB(info.raw)} > ${bytesToKiB(budgets.raw)}。`)
  }
  if (budgets.gzip) {
    assertBudget(info.gzip <= budgets.gzip, `${label} gzip 体积超预算：${bytesToKiB(info.gzip)} > ${bytesToKiB(budgets.gzip)}。`)
  }
  return info
}

function sumInfo(files) {
  return files.reduce((acc, file) => {
    const info = readFileInfo(file)
    acc.raw += info.raw
    acc.gzip += info.gzip
    return acc
  }, { raw: 0, gzip: 0 })
}

function htmlIncludesAsset(html, file) {
  return file && html.includes(`assets/${file}`)
}

if (!fs.existsSync(indexPath) || !fs.existsSync(assetsDir)) {
  console.error('frontend/dist 不存在。请先运行 npm --prefix integrations/control-panel/frontend run build。')
  process.exit(1)
}

const html = fs.readFileSync(indexPath, 'utf8')
const assetFiles = fs.readdirSync(assetsDir).filter((file) => fs.statSync(path.join(assetsDir, file)).isFile())
const jsFiles = assetFiles.filter((file) => file.endsWith('.js'))
const cssFiles = assetFiles.filter((file) => file.endsWith('.css'))
const referencedAssets = [...html.matchAll(/(?:src|href)="\.\/assets\/([^"]+)"/g)].map((match) => match[1])
const initialJs = referencedAssets.filter((file) => file.endsWith('.js'))
const initialCss = referencedAssets.filter((file) => file.endsWith('.css'))

const entryJs = requireSingleAsset('index', 'js')
const entryCss = requireSingleAsset('index', 'css')
const setupJs = requireSingleAsset('SetupAssistantView', 'js')
const setupCss = requireSingleAsset('SetupAssistantView', 'css')
const petJs = requireSingleAsset('GlobalXiaoNianPet', 'js')
const petCss = requireSingleAsset('GlobalXiaoNianPet', 'css')
const waveformJs = requireSingleAsset('WaveformStudio', 'js')
const waveformCss = requireSingleAsset('WaveformStudio', 'css')
const hudJs = requireSingleAsset('RealtimeControlHud', 'js')
const hudCss = requireSingleAsset('RealtimeControlHud', 'css')
const liquidGlassJs = requireSingleAsset('liquid-glass', 'js')

assertBudget(initialJs.includes(entryJs), '入口 index JS 必须由 index.html 直接加载。')
assertBudget(initialCss.includes(entryCss), '入口 index CSS 必须由 index.html 直接加载。')

for (const file of [setupJs, setupCss, petJs, petCss, waveformJs, waveformCss, hudJs, hudCss, liquidGlassJs]) {
  assertBudget(!htmlIncludesAsset(html, file), `${file} 不应被 index.html 直接引用；重型 UI 必须保持异步加载。`)
}

const entryJsInfo = assertAssetBudget(entryJs, { raw: 24 * 1024, gzip: 8 * 1024 }, '入口 index JS')
const entryCssInfo = assertAssetBudget(entryCss, { raw: 16 * 1024, gzip: 6 * 1024 }, '入口 index CSS')
const setupJsInfo = assertAssetBudget(setupJs, { raw: 180 * 1024, gzip: 60 * 1024 }, '欢迎/设备接入页 JS')
const setupCssInfo = assertAssetBudget(setupCss, { raw: 380 * 1024, gzip: 58 * 1024 }, '欢迎/设备接入页 CSS')
const petJsInfo = assertAssetBudget(petJs, { raw: 55 * 1024, gzip: 18 * 1024 }, '小念桌宠 JS')
const petCssInfo = assertAssetBudget(petCss, { raw: 28 * 1024, gzip: 7 * 1024 }, '小念桌宠 CSS')
const waveformJsInfo = assertAssetBudget(waveformJs, { raw: 24 * 1024, gzip: 8 * 1024 }, '波形工作区 JS')
const waveformCssInfo = assertAssetBudget(waveformCss, { raw: 16 * 1024, gzip: 4 * 1024 }, '波形工作区 CSS')
const hudJsInfo = assertAssetBudget(hudJs, { raw: 45 * 1024, gzip: 14 * 1024 }, '酒馆 HUD JS')
const hudCssInfo = assertAssetBudget(hudCss, { raw: 20 * 1024, gzip: 5 * 1024 }, '酒馆 HUD CSS')
const liquidGlassInfo = assertAssetBudget(liquidGlassJs, { raw: 70 * 1024, gzip: 24 * 1024 }, '液态玻璃效果 JS')

const initialJsTotal = sumInfo(initialJs)
const initialCssTotal = sumInfo(initialCss)
const totalJs = sumInfo(jsFiles)
const totalCss = sumInfo(cssFiles)

assertBudget(initialJs.length <= 3, `首屏 JS 直接引用不应超过 3 个，当前 ${initialJs.length} 个：${initialJs.join(', ')}。`)
assertBudget(initialCss.length <= 2, `首屏 CSS 直接引用不应超过 2 个，当前 ${initialCss.length} 个：${initialCss.join(', ')}。`)
assertBudget(initialJsTotal.raw <= 760 * 1024, `首屏 JS raw 总量超预算：${bytesToKiB(initialJsTotal.raw)} > 760.00 KiB。`)
assertBudget(initialJsTotal.gzip <= 250 * 1024, `首屏 JS gzip 总量超预算：${bytesToKiB(initialJsTotal.gzip)} > 250.00 KiB。`)
assertBudget(initialCssTotal.raw <= 210 * 1024, `首屏 CSS raw 总量超预算：${bytesToKiB(initialCssTotal.raw)} > 210.00 KiB。`)
assertBudget(initialCssTotal.gzip <= 32 * 1024, `首屏 CSS gzip 总量超预算：${bytesToKiB(initialCssTotal.gzip)} > 32.00 KiB。`)
assertBudget(totalJs.raw <= 1_100 * 1024, `全站 JS raw 总量超预算：${bytesToKiB(totalJs.raw)} > 1100.00 KiB。`)
assertBudget(totalJs.gzip <= 390 * 1024, `全站 JS gzip 总量超预算：${bytesToKiB(totalJs.gzip)} > 390.00 KiB。`)
// Welcome, pet, waveform, and bridge HUD styles are route-level async chunks. Keep
// their individual and gzip limits strict while allowing all optional surfaces to coexist.
assertBudget(totalCss.raw <= 600 * 1024, `全站 CSS raw 总量超预算：${bytesToKiB(totalCss.raw)} > 600.00 KiB。`)
assertBudget(totalCss.gzip <= 95 * 1024, `全站 CSS gzip 总量超预算：${bytesToKiB(totalCss.gzip)} > 95.00 KiB。`)

if (failures.length > 0) {
  console.error('Frontend performance contract failed:')
  for (const message of failures) console.error(`- ${message}`)
  process.exit(1)
}

const watched = [
  entryJsInfo,
  entryCssInfo,
  setupJsInfo,
  setupCssInfo,
  petJsInfo,
  petCssInfo,
  waveformJsInfo,
  waveformCssInfo,
  hudJsInfo,
  hudCssInfo,
  liquidGlassInfo,
].filter(Boolean)

console.log('Frontend performance contract passed:')
console.log(`- initial JS: ${bytesToKiB(initialJsTotal.raw)} raw / ${bytesToKiB(initialJsTotal.gzip)} gzip (${initialJs.join(', ')})`)
console.log(`- initial CSS: ${bytesToKiB(initialCssTotal.raw)} raw / ${bytesToKiB(initialCssTotal.gzip)} gzip (${initialCss.join(', ')})`)
console.log(`- total JS: ${bytesToKiB(totalJs.raw)} raw / ${bytesToKiB(totalJs.gzip)} gzip`)
console.log(`- total CSS: ${bytesToKiB(totalCss.raw)} raw / ${bytesToKiB(totalCss.gzip)} gzip`)
console.log(`- async watched: ${watched.map((info) => `${info.file} ${bytesToKiB(info.raw)}`).join('; ')}`)
