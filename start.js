/* eslint-disable @typescript-eslint/no-require-imports -- runs as plain Node in the container, next to server.js */
// Starts the Next.js server, waits until it answers, then prints the two links
// people need: this computer, and the address phones on the same Wi-Fi use.
// (Next's own "Network: http://0.0.0.0:3000" line can't be opened from a phone.)
const { spawn } = require('child_process')
const http = require('http')

const port = process.env.PORT || '3000'
const publicPort = process.env.PUBLIC_PORT || port
const lanIp = (process.env.HOST_LAN_IP || '').trim()

const child = spawn(process.execPath, ['server.js'], { stdio: 'inherit', env: process.env })
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig))
child.on('exit', (code, signal) => process.exit(code ?? (signal ? 0 : 1)))

function ready() {
  const domain = (process.env.SITE_DOMAIN || '').trim()
  const network = domain ? `https://${domain}   (phones, the driver and parent apps, any computer)` : lanIp && !lanIp.startsWith('127.')
    ? `http://${lanIp}:${publicPort}   (phones, the driver and parent apps, other computers)`
    : `not set: add HOST_LAN_IP=<this computer's address> to .env (see: hostname -I)`
  console.log('')
  console.log('  BusTracker is ready')
  console.log(`  On this computer:  http://localhost:${publicPort}/dashboard`)
  console.log(`  On your network:   ${network}`)
  console.log('')
}

let tries = 0
function poll() {
  const req = http.get({ host: '127.0.0.1', port, path: '/api/health', timeout: 2000 }, res => {
    res.resume()
    ready()
  })
  req.on('error', retry)
  req.on('timeout', () => { req.destroy(); })
}
function retry() {
  if (++tries > 120) return
  setTimeout(poll, 500)
}
setTimeout(poll, 300)
