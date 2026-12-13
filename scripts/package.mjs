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
  run('npm', ['install', '--ignore-scripts', '--offline', tar]);
  writeFileSync(join(directory, 'check.mjs'), `
    import { createItems, createSelection, createList } from '@lupupa/kit';

    if (createItems().length || createSelection().mode !== 'single' || typeof createList !== 'function') {
      throw Error('exports');
    }
  `);
  run('node', ['check.mjs']);
  writeFileSync(join(directory, 'check.ts'), `
    import { createList, type ReadTable, type SelectionState } from '@lupupa/kit';

    const state: SelectionState = { mode: 'single', selected: [] };
    let table: ReadTable<'id', string[]> | undefined;

    void state;
    void createList;
    void table;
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

  const operatorSource = readFileSync(join(dist, 'operators/list.js'), 'utf8');

  if (!operatorSource.includes('from \'rxjs\'')) throw Error('RxJS must remain external');
  console.log('Tarball consumer passed');
} finally {
  rmSync(directory, { recursive: true, force: true });
}
