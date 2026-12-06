import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(rootDir, 'dist');

fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(distDir, { recursive: true });

for (const file of ['index.html', 'styles.css', 'favicon.ico']) {
  fs.copyFileSync(path.join(rootDir, file), path.join(distDir, file));
}

fs.cpSync(path.join(rootDir, 'src'), path.join(distDir, 'src'), { recursive: true });
console.log(`Built static production bundle in ${distDir}`);
