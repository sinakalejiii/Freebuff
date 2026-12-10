import 'dotenv/config'
import { app } from './app.js'
import { db } from './db.js'

const PORT = Number(process.env.PORT || 4173)
const HOST = process.env.HOST || '0.0.0.0'

if (!Number.isFinite(PORT) || PORT < 1 || PORT > 65535) {
  console.error('PORT نامعتبر است:', process.env.PORT)
  process.exit(1)
}

const server = app.listen(PORT, HOST, () => {
  const url = `http://localhost:${PORT}`
  console.log('')
  console.log('  ┌──────────────────────────────────────────────┐')
  console.log('  │        سینا فاکتور — Sina Factor 2.0         │')
  console.log('  └──────────────────────────────────────────────┘')
  console.log(`  آدرس برنامه:  ${url}`)
  console.log(`  پوشه داده:    ${process.env.SINA_DATA_DIR || 'data/'}`)
  console.log(`  محیط:        ${process.env.NODE_ENV || 'development'}`)
  console.log('  برای توقف: Ctrl + C')
  console.log('')

  if (process.env.SINA_OPEN === '1') {
    import('node:child_process')
      .then(({ spawn }) => {
        const cmd = process.platform === 'win32' ? 'cmd' : process.platform === 'darwin' ? 'open' : 'xdg-open'
        const args = process.platform === 'win32' ? ['/c', 'start', '', url] : [url]
        spawn(cmd, args, { detached: true, stdio: 'ignore' }).unref()
      })
      .catch(() => {
        /* ignore — user can open the URL manually */
      })
  }
})

function shutdown(signal) {
  console.log(`\n  دریافت ${signal} — در حال بستن سرویس…`)
  server.close(() => {
    try {
      db.exec('PRAGMA wal_checkpoint(TRUNCATE)')
      db.close()
    } catch {
      /* already closed */
    }
    process.exit(0)
  })
  setTimeout(() => process.exit(1), 10000).unref()
}

process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('uncaughtException', (err) => {
  console.error('uncaughtException:', err)
  shutdown('uncaughtException')
})
process.on('unhandledRejection', (reason) => {
  console.error('unhandledRejection:', reason)
})