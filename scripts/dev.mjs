import { spawn } from 'node:child_process';

const children = [];

function start(name, args) {
  const child = spawn('npm', args, {
    stdio: 'inherit',
    shell: true,
  });
  child.on('exit', (code) => {
    if (code && code !== 0) {
      console.error(`[dev] ${name} exited with code ${code}`);
    }
  });
  children.push(child);
}

start('server', ['run', 'dev', '--workspace=server']);
start('client', ['run', 'dev', '--workspace=client']);

function shutdown() {
  for (const child of children) {
    if (!child.killed) child.kill('SIGINT');
  }
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
