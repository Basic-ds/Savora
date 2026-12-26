import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, resolve } from 'node:path'
import { networkInterfaces } from 'node:os'
import { fileURLToPath } from 'node:url'
const isProd = process.env.NODE_ENV === 'production'
const port = Number(process.env.PORT) || 3000
const network = process.argv.includes('--network')
const host = network ? '0.0.0.0' : '127.0.0.1'
process.env.SAVORA_HOST = host
const rootDir = resolve(fileURLToPath(new URL('..', import.meta.url)))
const distDir = join(rootDir, 'dist')
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.csv': 'text/csv; charset=utf-8',
  '.zip': 'application/zip',
}
async function serveStatic(res, pathname) {
  let filePath = resolve(distDir, '.' + decodeURIComponent(pathname))
  if (filePath !== distDir && !filePath.startsWith(distDir + '/')) {
    res.writeHead(403); res.end('Forbidden'); return
  }
  try {
    const info = await stat(filePath)
    if (info.isDirectory()) filePath = join(filePath, 'index.html')
  } catch {
    if (extname(pathname)) { res.writeHead(404); res.end('Not found'); return }
    filePath = join(distDir, 'index.html')
  }
  try {
    const content = await readFile(filePath)
    res.writeHead(200, { 'content-type': MIME[extname(filePath)] || 'application/octet-stream' })
    res.end(content)
  } catch {
    res.writeHead(404); res.end('Not found')
  }
}
async function start() {
  const vite = isProd ? null : await (await import('vite')).createServer({
    root: rootDir,
    server: { host, middlewareMode: true, hmr: false },
    appType: 'spa',
  })
  createServer(async (req, res) => {
    const pathname = new URL(req.url || '/', 'http://localhost').pathname
    if (pathname.startsWith('/api/')) {
      res.writeHead(503, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ error: 'Mode lokal: API dinonaktifkan.' }))
      return
    }
    if (vite) return vite.middlewares(req, res, () => { res.writeHead(404); res.end('Not found') })
    return serveStatic(res, pathname)
  }).listen(port, host, () => {
    console.log(`Savora (${isProd ? 'prod' : 'dev'})`)
    console.log(`  Local: http://127.0.0.1:${port}`)
    if (network) {
      const addresses = Object.values(networkInterfaces()).flatMap(entries => (entries || [])
        .filter(entry => !entry.internal && (entry.family === 'IPv4' || entry.family === 4))
        .map(entry => entry.address))
      for (const address of [...new Set(addresses)]) console.log(`  Network: http://${address}:${port}`)
      if (!addresses.length) console.log('  Network: alamat IP tidak terdeteksi')
    }
  })
}
start()
