module.exports = {
  apps: [
    {
      name: 'sina-factor',
      script: 'server/index.js',
      cwd: __dirname + '/..',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '512M',
      env: {
        NODE_ENV: 'production',
        PORT: 4173,
        HOST: '0.0.0.0',
      },
      env_file: '.env',
      error_file: './.run/pm2-error.log',
      out_file: './.run/pm2-out.log',
      time: true,
    },
  ],
}