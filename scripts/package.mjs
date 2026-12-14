import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const directory = mkdtempSync(join(tmpdir(), 'kit-consumer-'));
const run = (cmd, args, cwd = directory) => execFileSync(cmd, args, { cwd, stdio: 'pipe' }).toString();

try {
  run('npm', ['pack', '--pack-destination', directory], process.cwd());
  const tar = join(directory, readdirSync(directory).find(name => name.endsWith('.tgz')));

  writeFileSync(join(directory, 'package.json'), JSON.stringify({ private: true, type: 'module' }));
  run('npm', ['install', '--ignore-scripts', '--offline', '--no-audit', '--no-fund', tar]);
  writeFileSync(join(directory, 'check.mjs'), `
    import { createItems, createSelection, SelectionService } from '@lupupa/kit';
    import * as kit from '@lupupa/kit';

    if (createItems().length || createSelection().mode !== 'single' || typeof SelectionService !== 'function') {
      throw Error('exports');
    }
    if ('createList' in kit) throw Error('Removed export');
  `);
  run('node', ['check.mjs']);
  writeFileSync(join(directory, 'check.ts'), `
    import { SelectionService, type SelectionOptions, type SelectionState } from '@lupupa/kit';

    const state: SelectionState = { mode: 'single', selected: [] };
    const options: SelectionOptions<number> = {
      read: () => ({ items: [], selection: state }), write: () => {},
    };

    void state;
    new SelectionService(options).clear(1);
  `);
  run(join(process.cwd(), 'node_modules/.bin/tsc'), [
    '--noEmit',
    '--strict',
    '--skipLibCheck',
    '--target',
    'ES2022',
    '--module',
    'NodeNext',
    '--moduleResolution',
    'NodeNext',
    'check.ts',
  ]);
  const dist = join(directory, 'node_modules/@lupupa/kit/dist');

  for (const file of readdirSync(dist, { recursive: true }).filter(name => /\.(js|ts)$/.test(name))) {
    const text = readFileSync(join(dist, file), 'utf8');

    if (text.includes('/Users/') || text.includes('/src/')) throw Error(`Source path in ${file}`);
  }

  const metadata = JSON.parse(readFileSync(join(directory, 'node_modules/@lupupa/kit/package.json'), 'utf8'));

  if (metadata.dependencies && Object.keys(metadata.dependencies).length) throw Error('Runtime dependencies');
  if (readdirSync(dist).includes('operators')) throw Error('Stale operators in package');
  console.log('Tarball consumer passed');
} finally {
  rmSync(directory, { recursive: true, force: true });
}
