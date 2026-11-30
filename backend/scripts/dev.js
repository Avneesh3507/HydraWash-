'use strict';

const { spawn } = require('child_process');

const procs = [];

function launch(name, args) {
  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const child = spawn(npmCmd, args, {
    cwd: process.cwd(),
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  child.on('exit', (code) => {
    if (code !== null && code !== 0) {
      console.error(`[${name}] exited with code ${code}`);
    }
  });
  procs.push(child);
  return child;
}

launch('backend', ['--prefix', 'backend', 'run', 'dev']);
launch('frontend', ['--prefix', 'frontend', 'run', 'dev']);

function shutdown() {
  for (const p of procs) {
    try { p.kill(); } catch {}
  }
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
