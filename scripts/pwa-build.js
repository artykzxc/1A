import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, relative } from 'node:path';
export function pwaBuild() {
  let config;
  return { name: '1a-pwa', apply: 'build', configResolved(c) { config = c; }, closeBundle() {
    const dir = resolve(config.root, config.build.outDir);
    const files = readdirSync(dir, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => relative(dir, resolve(f.parentPath ?? f.path, f.name)).replaceAll('\\', '/')).filter(f => f !== 'sw.js' && f !== '.nojekyll').sort();
    const hash = createHash('sha256');
    for (const f of files) hash.update(f).update(readFileSync(resolve(dir, f)));
    const template = readFileSync(resolve(config.root, 'src/core/sw-template.js'), 'utf8');
    hash.update(template);
    writeFileSync(resolve(dir, 'sw.js'), template.replace('__CACHE_VERSION__', hash.digest('hex').slice(0, 16)).replace('__PRECACHE__', JSON.stringify(files)));
  }};
}
