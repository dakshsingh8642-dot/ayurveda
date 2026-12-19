module.exports = {
  apps: [
    {
      name: 'dakshayurveda',
      script: './app.cjs',
      instances: 1,
      exec_mode: 'fork',
      watch: false,
      max_memory_restart: '512M',
      env: {
        NODE_ENV: 'production',
        PORT: 3000
      }
    }
  ]
};
