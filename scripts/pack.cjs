process.env.ELECTRON_BUILDER_BINARIES_MIRROR =
  process.env.ELECTRON_BUILDER_BINARIES_MIRROR ||
  'https://npmmirror.com/mirrors/electron-builder-binaries/';

const { execSync } = require('child_process');

execSync('electron-builder --win nsis --publish never', { stdio: 'inherit', env: process.env, shell: true });
