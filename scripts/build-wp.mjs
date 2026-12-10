import { spawnSync } from 'node:child_process'
const res = spawnSync('npx', ['vite', 'build'], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env, SINA_TARGET: 'wordpress' },
})
process.exit(res.status ?? 1)
