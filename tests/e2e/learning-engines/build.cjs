// Builds the website so that its learning pages talk to server.cjs.
// --clear: the bundler otherwise keeps the addresses of an earlier build.
const { execFileSync } = require('child_process');
const path = require('path');
const { ports } = require('./people.cjs');

const env = { ...process.env, CI: '1' };
for (const [name, service] of [['ASSESSMENT', 'assessment'], ['CONTENT', 'content'], ['TEACHING', 'teaching'], ['ENGINES', 'engines']]) env[`EXPO_PUBLIC_${name}_URL`] = `http://localhost:${ports.api}/${service}`;
execFileSync('npx', ['expo', 'export', '--clear', '--platform', 'web', '--output-dir', path.join(__dirname, '.web')], { cwd: path.join(__dirname, '../../../frontend'), env, stdio: 'inherit', shell: process.platform === 'win32' });
