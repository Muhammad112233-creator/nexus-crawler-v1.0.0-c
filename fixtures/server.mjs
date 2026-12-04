// Local fixture web server for trying the crawler against safe, known pages.
//
//   npm run fixtures
//
// Serves the HTML files in fixtures/site on two ports:
//   http://localhost:4400  sends CORS headers   -> the browser lets NEXUS CRAWLER read it
//   http://localhost:4401  sends NO CORS headers -> the browser blocks reads (shows the CORS limit)
//
// Extra test routes (same on both ports): /__redirect, /__slow, /__big, /__error, /__json
// Only 127.0.0.1 is bound, so nothing here is reachable from other machines.
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, normalize, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(fileURLToPath(new URL('./site', import.meta.url)))
const HOST = '127.0.0.1'
const CORS_PORT = Number(process.env.FIXTURE_PORT ?? 4400)
const NO_CORS_PORT = Number(process.env.FIXTURE_NO_CORS_PORT ?? 4401)

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.pdf': 'application/pdf',
}

function send(res, status, headers, body) {
  res.writeHead(status, headers)
  res.end(body)
}

function createFixtureServer(withCors) {
  return createServer(async (req, res) => {
    const cors = withCors
      ? { 'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': 'Content-Type, Content-Length, Retry-After' }
      : {}
    if (req.method === 'OPTIONS') return send(res, 204, { ...cors, 'Access-Control-Allow-Headers': '*' })
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, cors, 'Method not allowed')

    const url = new URL(req.url ?? '/', `http://${HOST}`)
    const path = url.pathname

    if (path === '/__redirect') return send(res, 302, { ...cors, Location: '/about.html' }, '')
    if (path === '/__error') return send(res, 500, { ...cors, 'Content-Type': 'text/html' }, '<title>Server error</title>')
    if (path === '/__json') return send(res, 200, { ...cors, 'Content-Type': 'application/json' }, '{"hello":"world"}')
    if (path === '/__slow') {
      await new Promise((done) => setTimeout(done, 5000))
      return send(res, 200, { ...cors, 'Content-Type': 'text/html' }, '<title>Slow page</title><p>Finally.</p>')
    }
    if (path === '/__big') {
      res.writeHead(200, { ...cors, 'Content-Type': 'text/html' })
      const chunk = 'a'.repeat(64 * 1024)
      let sent = 0
      const timer = setInterval(() => {
        if (res.destroyed || sent >= 64) {
          clearInterval(timer)
          res.end()
          return
        }
        res.write(chunk)
        sent += 1
      }, 5)
      res.on('close', () => clearInterval(timer))
      return
    }

    // Static files, confined to fixtures/site.
    let relative
    try {
      relative = decodeURIComponent(path)
    } catch {
      return send(res, 400, cors, 'Bad request')
    }
    let file = normalize(join(root, relative))
    if (file !== root && !file.startsWith(root + sep)) return send(res, 403, cors, 'Forbidden')
    try {
      if ((await stat(file)).isDirectory()) file = join(file, 'index.html')
      const body = await readFile(file)
      return send(res, 200, { ...cors, 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' }, body)
    } catch {
      return send(res, 404, { ...cors, 'Content-Type': 'text/html; charset=utf-8' }, '<title>Not found</title><h1>404</h1>')
    }
  })
}

function listen(server, port, label) {
  server.on('error', (error) => {
    if (error.code === 'EADDRINUSE') {
      console.error(`Port ${port} is already in use. Close the other program or set FIXTURE_PORT / FIXTURE_NO_CORS_PORT.`)
    } else {
      console.error(error)
    }
    process.exit(1)
  })
  server.listen(port, HOST, () => console.log(`  ${label}  http://localhost:${port}/`))
}

console.log('NEXUS CRAWLER fixture site (press Ctrl+C to stop)')
listen(createFixtureServer(true), CORS_PORT, 'with CORS   ')
listen(createFixtureServer(false), NO_CORS_PORT, 'without CORS')
