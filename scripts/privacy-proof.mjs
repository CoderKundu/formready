// Privacy check: drives a real Chrome or Edge through FormReady and records
// every request made by the page, its workers and the service worker.
//
//   npm run build && npm run privacy-proof          checks the local build
//   npm run privacy-proof -- https://example.com    checks a live site
//
// It passes only if every request is a plain GET for one of the site's own
// published files, with no body, no unusual headers and nothing added to the
// address. Controls show the check can fail: a deliberate leak with the
// security policy off must be recorded, and with it on must be blocked, from
// the page and from the worker. The leaks go to a server on this computer.
//
// It does not cover WebRTC, page navigation away from the site, or what the
// browser itself or its extensions do.

import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PDFDocument } from 'pdf-lib'

const BROWSERS = [
  process.env.BROWSER_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
]
const EXAMS = ['ibps-po', 'nta-jee-main', 'nta-neet-ug', 'ssc-cgl', 'upsc', 'upsssc']
const ALLOWED_HEADERS =
  /^(user-agent|referer|accept|accept-language|accept-encoding|origin|range|cache-control|pragma|upgrade-insecure-requests|service-worker|if-none-match|if-modified-since|priority|sec-.*)$/i
const LOCAL_URL = /^(blob|data|about):/
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// ---- Where to test ------------------------------------------------------

let base = process.argv[2]?.replace(/\/$/, '')
if (!base) {
  if (!existsSync('dist/sw.js')) throw new Error('Run `npm run build` first.')
  const { preview } = await import('vite')
  await preview({ preview: { port: 4199, strictPort: true }, logLevel: 'error' })
  base = 'http://localhost:4199'
}
const origin = new URL(base).origin

// The site's own list of its files, from the service worker it serves.
const sw = await (await fetch(`${base}/sw.js`)).text()
const list = (name) => JSON.parse(sw.match(new RegExp(`^const ${name} = (.*)$`, 'm'))[1])
const published = new Set([...list('SHELL'), ...list('HEAVY').map((file) => file.url), '/sw.js'])

// ---- A local server that stands in for "another site" -------------------

let leaksReceived = 0
const otherSite = createServer((request, response) => {
  leaksReceived++
  request.resume()
  response.setHeader('Access-Control-Allow-Origin', '*')
  response.end()
})
await new Promise((resolve) => otherSite.listen(0, '127.0.0.1', resolve))
const otherUrl = `http://127.0.0.1:${otherSite.address().port}`

// ---- Browser over the DevTools protocol ---------------------------------

const work = mkdtempSync(join(tmpdir(), 'formready-proof-'))
const profile = join(work, 'profile')
mkdirSync(profile)
const browserPath = BROWSERS.find((path) => path && existsSync(path))
if (!browserPath) throw new Error('No Chrome or Edge found. Set BROWSER_PATH.')
const browser = spawn(
  browserPath,
  [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--disable-extensions',
    // Chrome stops public sites reaching this computer. Switch that off, or
    // on a live site it, not the security policy, would block the leaks.
    '--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights',
    '--window-size=1000,1400',
    'about:blank',
  ],
  { stdio: 'ignore' },
)

const portFile = join(profile, 'DevToolsActivePort')
for (let i = 0; i < 100 && !existsSync(portFile); i++) await sleep(100)
await sleep(300)
const [port, path] = readFileSync(portFile, 'utf8').trim().split('\n')
const socket = new WebSocket(`ws://127.0.0.1:${port}${path.trim()}`)
await new Promise((resolve, reject) => {
  socket.onopen = resolve
  socket.onerror = () => reject(new Error('Could not reach the browser.'))
})

let nextId = 1
const pending = new Map()
const targets = new Map() // target id -> session id
const sessions = new Map() // session id -> target type
const workers = [] // session ids, in the order the workers started
let requests = []
let consoleErrors = []

function send(method, params = {}, sessionId) {
  const id = nextId++
  socket.send(JSON.stringify({ id, method, params, sessionId }))
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject, method }))
}
const trySend = (...args) => send(...args).catch(() => undefined)
const autoAttach = { autoAttach: true, waitForDebuggerOnStart: true, flatten: true }

function onAttached({ sessionId, targetInfo }) {
  const { type, targetId } = targetInfo
  // The browser and the page can both report one worker; record it once.
  if (!targets.has(targetId)) {
    targets.set(targetId, sessionId)
    sessions.set(sessionId, type)
    if (type === 'worker') workers.push(sessionId)
    // Started paused, so even its first request is recorded.
    trySend('Network.enable', {}, sessionId)
    trySend('Runtime.enable', {}, sessionId)
    trySend('Log.enable', {}, sessionId)
    trySend('Target.setAutoAttach', autoAttach, sessionId)
  }
  trySend('Runtime.runIfWaitingForDebugger', {}, sessionId)
}

socket.onmessage = ({ data }) => {
  const { id, method, params, sessionId, error, result } = JSON.parse(data)
  if (id) {
    const call = pending.get(id)
    pending.delete(id)
    if (error) call.reject(new Error(`${call.method}: ${error.message}`))
    else call.resolve(result)
    return
  }
  const from = sessions.get(sessionId)
  if (method === 'Target.attachedToTarget') {
    onAttached(params)
  } else if (method === 'Network.requestWillBeSent') {
    const { url, method: verb, hasPostData, postData, headers } = params.request
    requests.push({ from, url, verb, body: Boolean(hasPostData || postData), headers: Object.keys(headers) })
  } else if (method === 'Network.requestWillBeSentExtraInfo') {
    if (Object.keys(params.headers).some((name) => name.toLowerCase() === 'cookie')) requests.push({ from, cookie: true })
  } else if (method === 'Network.webSocketCreated' || method === 'Network.webTransportCreated') {
    requests.push({ from, url: params.url, verb: method, body: true, headers: [] })
  } else if (method === 'Runtime.consoleAPICalled' && (params.type === 'error' || params.type === 'warning')) {
    consoleErrors.push(`${from}: ${params.args.map((arg) => arg.value ?? arg.description).join(' ')}`)
  } else if (method === 'Log.entryAdded' && params.entry.level === 'error') {
    consoleErrors.push(`${from}: ${params.entry.text}`)
  }
}

await send('Target.setAutoAttach', autoAttach)
const { targetId } = await send('Target.createTarget', { url: 'about:blank' })
for (let i = 0; i < 50 && !targets.has(targetId); i++) await sleep(100)
const page = targets.get(targetId)
await send('Page.enable', {}, page)
await send('DOM.enable', {}, page)

async function evaluate(expression) {
  const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, page)
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? 'Page error')
  return result.result.value
}
async function go(url) {
  await send('Page.navigate', { url }, page)
  await sleep(1500)
}
async function until(expression, what, seconds = 120) {
  for (let i = 0; i < seconds * 4; i++) {
    if (await evaluate(expression)) return
    await sleep(250)
  }
  throw new Error(`Timed out waiting for ${what}`)
}
async function choose(selector, index, files) {
  const { root } = await send('DOM.getDocument', { depth: 0 }, page)
  const { nodeIds } = await send('DOM.querySelectorAll', { nodeId: root.nodeId, selector }, page)
  await send('DOM.setFileInputFiles', { nodeId: nodeIds[index], files }, page)
}
async function screenshot(file) {
  const { data } = await send('Page.captureScreenshot', { format: 'png' }, page)
  writeFileSync(file, Buffer.from(data, 'base64'))
}

// ---- Test files ---------------------------------------------------------

async function drawImage(name, code) {
  const data = await evaluate(`(() => {
    const c = document.createElement('canvas'); c.width = 1600; c.height = 1200
    const g = c.getContext('2d'); g.fillStyle = '#efece4'; g.fillRect(0, 0, 1600, 1200); ${code}
    return c.toDataURL('image/jpeg', 0.95).split(',')[1]
  })()`)
  const file = join(work, name)
  writeFileSync(file, Buffer.from(data, 'base64'))
  return file
}

// ---- Judging ------------------------------------------------------------

function judge(recorded) {
  const problems = []
  for (const request of recorded) {
    if (request.cookie) problems.push(`${request.from} sent a cookie`)
    if (!request.url || LOCAL_URL.test(request.url)) continue
    const url = new URL(request.url)
    const isPage =
      url.pathname === '/' &&
      [...url.searchParams].every(([key, value]) => ['exam', 'step'].includes(key) && /^[a-z-]+$/.test(value))
    if (url.origin !== origin) problems.push(`${request.from} contacted ${url.origin}`)
    else if (request.verb !== 'GET') problems.push(`${request.from} used ${request.verb} ${url.pathname}`)
    else if (request.body) problems.push(`${request.from} sent a body to ${url.pathname}`)
    else if (!isPage && (url.search || !published.has(url.pathname)))
      problems.push(`${request.from} asked for ${url.pathname}${url.search}, which is not a published file`)
    const unusual = request.headers.filter((name) => !ALLOWED_HEADERS.test(name))
    if (unusual.length) problems.push(`${request.from} sent headers ${unusual}`)
  }
  return [...new Set(problems)]
}

const results = []
function check(name, pass, detail = '') {
  results.push(pass)
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `: ${detail}` : ''}`)
}

try {
  console.log(`Checking ${base}\n`)
  const leak = `(async () => {
    navigator.sendBeacon('${otherUrl}/beacon', 'file bytes')
    await fetch('${otherUrl}/fetch', { method: 'POST', body: 'file bytes' }).catch(() => {})
    await new Promise((r) => setTimeout(r, 800))
  })()`

  // Control 1: with the policy off, a leak must be recorded.
  await send('Page.setBypassCSP', { enabled: true }, page)
  await go(base)
  requests = []
  await evaluate(leak)
  const caught = judge(requests).some((problem) => problem.includes(otherUrl))
  check('Control: the recorder catches a deliberate leak', leaksReceived > 0 && caught, `${leaksReceived} reached the other server`)

  // Control 2: with it on, the same leak must be blocked.
  await send('Page.setBypassCSP', { enabled: false }, page)
  await go(base)
  leaksReceived = 0
  await evaluate(leak)
  check('Control: the security policy blocks the same leak', leaksReceived === 0, `${leaksReceived} reached the other server`)

  const photo = await drawImage(
    'private-photo.jpg',
    `g.fillStyle = '#d9a77f'; g.beginPath(); g.ellipse(800, 560, 230, 300, 0, 0, 7); g.fill()`,
  )
  const ink = await drawImage(
    'private-signature.jpg',
    `g.fillStyle = '#123'; g.font = 'italic 150px cursive'; g.fillText('A. Kumar', 400, 400); g.fillText('A. Kumar', 400, 800)`,
  )
  const scan = await drawImage(
    'scan.jpg',
    `const d = g.getImageData(0, 0, 1600, 1200); for (let i = 0; i < d.data.length; i++) if (i % 4 < 3) d.data[i] = 180 + Math.random() * 70; g.putImageData(d, 0, 0)`,
  )
  const pdfs = []
  for (const name of ['private-marksheet-1.pdf', 'private-marksheet-2.pdf']) {
    const doc = await PDFDocument.create()
    const picture = await doc.embedJpg(readFileSync(scan))
    doc.addPage([595.28, 841.89]).drawImage(picture, { x: 0, y: 0, width: 595, height: 446 })
    const file = join(work, name)
    writeFileSync(file, await doc.save())
    pdfs.push(file)
  }

  // Start again with nothing cached, then use every tool.
  await go('about:blank')
  await send('Storage.clearDataForOrigin', { origin, storageTypes: 'all' }, page)
  await send('Network.clearBrowserCache', {}, page)
  requests = []
  consoleErrors = []
  await go(base)
  const cardCount = await evaluate(`document.querySelectorAll('.exam-card').length`)
  let asked = 0
  let prepared = 0
  for (const exam of EXAMS) {
    for (const step of ['photo', 'signature', 'documents']) {
      await go(`${base}/?exam=${exam}&step=${step}`)
      const cards = await evaluate(`[...document.querySelectorAll('.upload-card')].map((c) => ({
        pdf: c.querySelector('input[type=file]').accept.includes('pdf'),
        photo: !!c.querySelector('input[type=checkbox]') }))`)
      for (const [index, card] of cards.entries()) {
        asked++
        const at = `document.querySelectorAll('.upload-card')[${index}]`
        await choose('.upload-card input[type=file]', index, card.pdf ? pdfs : [card.photo ? photo : ink])
        await until(`!!${at}.querySelector('.upload-verdict, .upload-error')`, `${exam} ${step} ${index}`)
        if (await evaluate(`!!${at}.querySelector('.report')`)) prepared++
      }
      // Build the ZIP too, without saving it to this computer.
      if (cards.length) {
        await evaluate(`HTMLAnchorElement.prototype.click = () => {}; document.querySelector('.download-all button').click()`)
        await sleep(300)
      }
    }
  }
  check(
    'Every upload of every exam was prepared',
    asked > 0 && prepared === asked && cardCount === EXAMS.length,
    `${prepared} of ${asked}, across ${cardCount} exams`,
  )

  await go(base)
  await until(`!!document.querySelector('.tools input[type=file]')`, 'the PDF tool')
  await choose('.tools input[type=file]', 0, pdfs)
  const mergeButton = `[...document.querySelectorAll('.tools button')].find((b) => b.textContent.startsWith('Merge 2'))`
  await until(`!!${mergeButton}`, 'the page previews')
  await evaluate(`${mergeButton}.click()`)
  await until(`!!document.querySelector('.compress')`, 'the merge')
  await evaluate(`document.querySelector('.compress-quick button').click()`)
  await sleep(300)
  await evaluate(`document.querySelector('.compress-target').requestSubmit()`)
  await until(`document.querySelectorAll('.tools a[download]').length >= 2`, 'the compression')
  check('The PDF tool merged and compressed', true)

  await evaluate(`document.querySelector('.offline-panel').open = true`)
  await until(`!!document.querySelector('.offline-list')`, 'the offline panel')
  await evaluate(`document.querySelector('.offline-panel button')?.click()`)
  await until(`document.querySelector('.offline-panel').innerText.includes('Everything is saved')`, 'saving for offline use')
  check('Everything was saved for offline use', true)

  // Crash the real worker while it is busy, and look at the report panel.
  await go(`${base}/?exam=ibps-po&step=documents`)
  workers.length = 0
  await choose('.upload-card input[type=file]', 0, pdfs)
  for (let i = 0; i < 200 && workers.length === 0; i++) await sleep(25)
  const quietUntil = consoleErrors.length

  // Control 3: files are handled in the worker, so try the leak there too.
  const beforeLeak = requests
  requests = []
  leaksReceived = 0
  const attempt = await send(
    'Runtime.evaluate',
    {
      expression: `fetch('${otherUrl}/worker', { method: 'POST', body: 'file bytes' }).then(() => 'sent', () => 'blocked')`,
      awaitPromise: true,
      returnByValue: true,
    },
    workers[0],
  )
  check(
    'Control: the security policy blocks a leak from the worker',
    attempt.result.value === 'blocked' && leaksReceived === 0,
    `${leaksReceived} reached the other server`,
  )
  requests = [...beforeLeak, ...requests.filter((request) => !request.url?.startsWith(otherUrl))]
  await send('Runtime.evaluate', { expression: `setTimeout(() => { throw new Error('deliberate crash') })` }, workers[0])
  await until(`!!document.querySelector('.report-problem')`, 'the report panel', 20)
  await evaluate(`document.querySelector('.report-problem').open = true; document.querySelector('.report-problem').scrollIntoView({ block: 'center' })`)
  const panel = await evaluate(`({
    text: document.querySelector('.report-problem pre').textContent,
    link: document.querySelector('.report-problem a').href,
    status: document.querySelector('.upload-status').innerText })`)
  if (process.env.PROOF_SCREENSHOT) await screenshot(process.env.PROOF_SCREENSHOT)
  check(
    'A crashed worker shows a report panel whose link carries no details',
    panel.text.includes('crashed') && panel.status === '' && new URL(panel.link).search === '?template=bug-report.yml',
  )
  await sleep(1000)
  consoleErrors.length = quietUntil // the deliberate crash logs an error

  const real = requests.filter((request) => request.url && !LOCAL_URL.test(request.url))
  const counts = {}
  for (const request of real) counts[request.from] = (counts[request.from] ?? 0) + 1
  const problems = judge(requests)
  check(
    'The page, workers and service worker were all recorded',
    ['page', 'worker', 'service_worker'].every((type) => counts[type] > 0),
    JSON.stringify(counts),
  )
  check(
    'Every request was a plain GET for a published file of this site',
    problems.length === 0,
    problems.join('; ') || `${real.length} requests`,
  )
  check('No errors or warnings in the console', consoleErrors.length === 0, [...new Set(consoleErrors)].slice(0, 8).join(' | '))
} catch (error) {
  check('The run finished', false, error.message)
  if (process.env.PROOF_SCREENSHOT) await screenshot(process.env.PROOF_SCREENSHOT).catch(() => {})
} finally {
  await trySend('Browser.close')
  browser.kill()
  otherSite.close()
  await sleep(1000)
  rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 })
}
const failed = results.filter((pass) => !pass).length
console.log(`\n${failed ? `${failed} check(s) failed` : 'All checks passed'}`)
process.exit(failed ? 1 : 0)
