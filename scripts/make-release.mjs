#!/usr/bin/env node
/**
 * Sina Factor 2.0 — release builder.
 *
 *   node scripts/make-release.mjs windows    → release/sinafactor-windows.zip
 *   node scripts/make-release.mjs wordpress  → release/sinafactor-wordpress.zip
 *   node scripts/make-release.mjs all        → both + release/sinafactor-full.zip
 *
 * Needs only Node itself (no extra npm package): the ZIP writer below is
 * implemented on top of node:zlib.
 */
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { execFileSync } from 'node:child_process'

const root = process.cwd()
const releaseDir = path.join(root, 'release')
const log = (...a) => console.log('  •', ...a)

/* --------------------------------- helpers -------------------------------- */

function rm(p) {
  fs.rmSync(p, { recursive: true, force: true })
}

function copy(src, dest) {
  if (!fs.existsSync(src)) return false
  fs.mkdirSync(path.dirname(dest), { recursive: true })
  fs.cpSync(src, dest, { recursive: true, dereference: true })
  return true
}

function walk(dir, base = dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(full, base, out)
    else if (entry.isFile()) out.push(full)
  }
  return out
}

function crc32(buf) {
  let c = ~0
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i]
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1))
  }
  return ~c >>> 0
}

function zipDir(sourceDir, zipPath, prefix = '') {
  const files = walk(sourceDir)
  const chunks = []
  const central = []
  let offset = 0

  for (const file of files) {
    const rel = path.relative(sourceDir, file).split(path.sep).join('/')
    const name = Buffer.from(prefix ? `${prefix}/${rel}` : rel, 'utf8')
    const data = fs.readFileSync(file)
    const crc = crc32(data)
    const deflated = zlib.deflateRawSync(data, { level: 9 })
    const useDeflate = deflated.length < data.length
    const body = useDeflate ? deflated : data
    const method = useDeflate ? 8 : 0

    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(0x0800, 6)
    local.writeUInt16LE(method, 8)
    local.writeUInt16LE(0, 10)
    local.writeUInt16LE(0x21, 12)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(body.length, 18)
    local.writeUInt32LE(data.length, 22)
    local.writeUInt16LE(name.length, 26)
    local.writeUInt16LE(0, 28)
    chunks.push(local, name, body)

    const cen = Buffer.alloc(46)
    cen.writeUInt32LE(0x02014b50, 0)
    cen.writeUInt16LE(0x031e, 4)
    cen.writeUInt16LE(20, 6)
    cen.writeUInt16LE(0x0800, 8)
    cen.writeUInt16LE(method, 10)
    cen.writeUInt16LE(0, 12)
    cen.writeUInt16LE(0x21, 14)
    cen.writeUInt32LE(crc, 16)
    cen.writeUInt32LE(body.length, 20)
    cen.writeUInt32LE(data.length, 24)
    cen.writeUInt16LE(name.length, 28)
    cen.writeUInt16LE(0, 30)
    cen.writeUInt16LE(0, 32)
    cen.writeUInt16LE(0, 34)
    cen.writeUInt16LE(0, 36)
    const mode = file.endsWith('.bat') || file.endsWith('.sh') ? 0o100755 : 0o100644
    cen.writeUInt32LE(((mode & 0xffff) << 16) >>> 0, 38)
    cen.writeUInt32LE(offset, 42)
    central.push(cen, name)

    offset += local.length + name.length + body.length
  }

  const centralBuf = Buffer.concat(central)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(0, 4)
  end.writeUInt16LE(0, 6)
  end.writeUInt16LE(files.length, 8)
  end.writeUInt16LE(files.length, 10)
  end.writeUInt32LE(centralBuf.length, 12)
  end.writeUInt32LE(offset, 16)
  end.writeUInt16LE(0, 20)

  fs.mkdirSync(path.dirname(zipPath), { recursive: true })
  fs.writeFileSync(zipPath, Buffer.concat([...chunks, centralBuf, end]))
  const size = (fs.statSync(zipPath).size / 1024 / 1024).toFixed(1)
  log(`${path.basename(zipPath)} (${size} MB, ${files.length} فایل)`)
}

function run(cmd, args, env = {}) {
  execFileSync(cmd, args, { stdio: 'inherit', cwd: root, env: { ...process.env, ...env }, shell: process.platform === 'win32' })
}

function viteBuild(extraEnv = {}) {
  log('ساخت فرانت‌اند…')
  run('npx', ['vite', 'build'], extraEnv)
}

/** Copy only production dependencies recorded in package-lock.json. */
function copyProdModules(dest) {
  const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'))
  let count = 0
  for (const [pkgPath, meta] of Object.entries(lock.packages ?? {})) {
    if (!pkgPath.startsWith('node_modules/')) continue
    if (meta.dev || meta.optional) continue
    if (!copy(path.join(root, pkgPath), path.join(dest, pkgPath))) continue
    count++
  }
  log(`${count} پکیج تولیدی کپی شد`)
}

function writeSeedDatabase(destDir) {
  const dataDir = path.join(destDir, 'data')
  fs.mkdirSync(dataDir, { recursive: true })
  const script = path.join(root, 'scripts', 'seed-db.mjs')
  fs.writeFileSync(
    script,
    `import { db } from '../server/db.js'\ndb.close()\nconsole.log('seeded')\n`,
  )
  try {
    run(process.execPath, [script], { SINA_DATA_DIR: dataDir })
  } finally {
    rm(script)
  }
}

/* --------------------------------- windows -------------------------------- */

function buildWindows() {
  const out = path.join(releaseDir, 'windows')
  rm(out)
  fs.mkdirSync(out, { recursive: true })

  viteBuild()

  log('کپی بک‌اند…')
  copy(path.join(root, 'server'), path.join(out, 'server'))
  fs.writeFileSync(path.join(out, 'package.json'), JSON.stringify({ name: 'sinafactor', version: '2.0.0', private: true, type: 'module' }, null, 2))

  log('کپی وابستگی‌ها…')
  copyProdModules(out)

  copy(path.join(root, 'dist'), path.join(out, 'public'))

  fs.writeFileSync(
    path.join(out, 'start.bat'),
    [
      '@echo off',
      'chcp 65001 >nul',
      'title سینا فاکتور',
      'cd /d "%~dp0"',
      '',
      'where node >nul 2>nul',
      'if errorlevel 1 (',
      '  echo.',
      '  echo   Node.js روی این سیستم نصب نیست.',
      '  echo   نسخه 24 یا بالاتر را از https://nodejs.org نصب کنید و دوباره اجرا کنید.',
      '  echo.',
      '  pause',
      '  exit /b 1',
      ')',
      '',
      'for /f "delims=." %%v in (\'node -p "process.versions.node"\') do set NODE_MAJOR=%%v',
      'set SQLITE_FLAG=',
      'if %NODE_MAJOR% LSS 24 set SQLITE_FLAG=--experimental-sqlite',
      '',
      'set "SINA_DIST=%~dp0public"',
      'set "SINA_DATA_DIR=%~dp0data"',
      'set "SINA_OPEN=1"',
      'set "PORT=4173"',
      '',
      'echo.',
      'echo   در حال اجرای سینا فاکتور...',
      'echo   آدرس: http://localhost:%PORT%',
      'echo   ورود: sinakaleji / Sina4694  (در data\\first-login.txt هم هست)',
      'echo   برای توقف: Ctrl + C',
      'echo.',
      'node %SQLITE_FLAG% server\\index.js',
      'pause',
      '',
    ].join('\r\n'),
  )


  fs.writeFileSync(
    path.join(out, 'README.txt'),
    [
      'سینا فاکتور ۲.۰ — نسخه ویندوز',
      '===============================',
      '',
      'اجرا:',
      '  ۱) Node.js نسخه ۲۴ (یا بالاتر) را از nodejs.org نصب کنید.',
      '  ۲) روی فایل start.bat دوبار کلیک کنید.',
      '  ۳) مرورگر به صورت خودکار باز می‌شود. اگر باز نشد: http://localhost:4173',
      '  ۴) وارد شوید؛ اطلاعات ورود پایین آمده است.',
      '',
      'ورود ادمین کل:',
      '  نام: سینا کالجی',
      '  نام کاربری: sinakaleji',
      '  ایمیل: sinakaleji@gmail.com',
      '  شماره تماس: 09117444694',
      '  رمز عبور: Sina4694',
      '  همین اطلاعات در data\\first-login.txt هم ذخیره می‌شود.',
      '  بعد از اولین ورود رمز را از صفحهٔ تنظیمات عوض کنید.',
      '',
      'اگر رمز دیگری می‌خواهید، قبل از اولین اجرا در start.bat اضافه کنید:',
      '  set SINA_ADMIN_USERNAME=sinakaleji',
      '  set SINA_ADMIN_PASSWORD=YourStrongPassword',
      '',
      'دادهٔ نمونه (فقط برای آموزش):',
      '  set SINA_SEED_DEMO=1',
      '',
      'داده‌ها:',
      '  تمام اطلاعات در پوشه data\\sinafactor.db ذخیره می‌شود.',
      '  برای پشتیبان‌گیری، همین پوشه را کپی کنید.',
      '',
      'تنظیمات اختیاری (قبل از اجرا در start.bat):',
      '  set PORT=8080              تغییر پورت',
      '  set SINA_OPEN=0            باز نشدن خودکار مرورگر',
      '  set SINA_SECRET=<مقدار>    کلید امضای توکن‌ها (در محیط واقعی تغییر دهید)',
      '',
    ].join('\r\n'),
  )

  zipDir(out, path.join(releaseDir, 'sinafactor-windows.zip'), 'sinafactor')
}

/* -------------------------------- wordpress ------------------------------- */

function buildWordpress() {
  const pluginSrc = path.join(root, 'wordpress-plugin', 'sinafactor')
  if (!fs.existsSync(pluginSrc)) {
    console.error('پوشه wordpress-plugin/sinafactor پیدا نشد.')
    process.exit(1)
  }

  const stage = path.join(releaseDir, 'wordpress', 'sinafactor')
  rm(path.join(releaseDir, 'wordpress'))
  fs.mkdirSync(stage, { recursive: true })

  viteBuild({ SINA_TARGET: 'wordpress' })

  log('کپی اضطراری افزونه…'.replace('اضطراری', 'فایل‌های'))
  copy(pluginSrc, stage)
  copy(path.join(root, 'dist-wp'), path.join(stage, 'assets'))

  zipDir(path.join(releaseDir, 'wordpress'), path.join(releaseDir, 'sinafactor-wordpress.zip'), '')
  log('نصب: پوشه sinafactor را در wp-content/plugins آپلود و افزونه را فعال کنید، سپس شورت‌کد [sina_factor] را در یک برگه بگذارید.')
}

/* ---------------------------------- full ---------------------------------- */

function buildFull() {
  const stage = path.join(releaseDir, 'full', 'sinafactor')
  rm(path.join(releaseDir, 'full'))
  fs.mkdirSync(stage, { recursive: true })

  for (const item of ['src', 'server', 'scripts', 'wordpress-plugin']) {
    copy(path.join(root, item), path.join(stage, item))
  }
  for (const file of ['package.json', 'package-lock.json', 'vite.config.ts', 'tsconfig.json', 'index.html', 'README.md', 'build-windows.bat', 'build-wordpress.bat', '.gitignore', '.env.example', 'Dockerfile', 'docker-compose.yml', '.dockerignore']) {
    copy(path.join(root, file), path.join(stage, file))
  }
  copy(path.join(root, 'deploy'), path.join(stage, 'deploy'))

  copy(path.join(releaseDir, 'windows'), path.join(stage, 'windows'))
  copy(path.join(releaseDir, 'wordpress', 'sinafactor'), path.join(stage, 'wordpress', 'sinafactor'))

  zipDir(path.join(releaseDir, 'full'), path.join(releaseDir, 'sinafactor-full.zip'), '')
}

/* ---------------------------------- main ---------------------------------- */

const target = process.argv[2] ?? 'all'
fs.mkdirSync(releaseDir, { recursive: true })

if (target === 'windows' || target === 'all') buildWindows()
if (target === 'wordpress' || target === 'all') buildWordpress()
if (target === 'all') buildFull()

console.log('\n  ✓ آماده است — پوشه release را ببینید.\n')
