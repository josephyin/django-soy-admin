import { build } from 'esbuild';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const out = '../soy_admin/static/soy_admin';
const result = await build({
  entryPoints: ['main.js'],
  outfile: out + '/naive-controls.js',
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2022',
  mainFields: ['module', 'browser', 'main'],
  define: {
    'process.env.NODE_ENV': '"production"',
    __VUE_OPTIONS_API__: 'true',
    __VUE_PROD_DEVTOOLS__: 'false',
    __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false'
  },
  metafile: true,
  legalComments: 'eof'
});

// Ship the licenses for the modules actually included in the distributable.
const licenses = new Map();
// These npm tarballs declare MIT but omit the license file. css-render and
// its plugins share the upstream repository license. vdirs credits 07akioni.
const supplemental = new Map([
  ['css-render', 'css-render-MIT.txt'],
  ['@css-render/plugin-bem', 'css-render-MIT.txt'],
  ['@css-render/vue3-ssr', 'css-render-MIT.txt'],
  ['vdirs', 'vdirs-MIT.txt'],
]);
const checked = new Set();
for (const file of Object.keys(result.metafile.inputs)) {
  if (!file.includes('node_modules/')) continue;
  let folder = dirname(resolve(file));
  while (!checked.has(folder) && folder !== dirname(folder)) {
    checked.add(folder);
    const files = await readdir(folder);
    const license = files.find(name => /^(licen[cs]e|copying)(\.(md|txt))?$/i.test(name));
    if (files.includes('package.json')) {
      const pkg = JSON.parse(await readFile(resolve(folder, 'package.json'), 'utf8'));
      if (pkg.name && pkg.version) {
        const fallback = supplemental.get(pkg.name);
        if (!license && (!fallback || pkg.license !== 'MIT')) {
          throw new Error('Missing license text for ' + pkg.name + ' ' + pkg.version);
        }
        const notice = await readFile(license ? resolve(folder, license) : resolve('licenses', fallback), 'utf8');
        licenses.set(pkg.name + ' ' + pkg.version, notice);
        break;
      }
    }
    folder = dirname(folder);
  }
}
await writeFile(out + '/third-party-licenses.txt', [...licenses].sort(([a], [b]) => a.localeCompare(b, 'en'))
  .map(([name, license]) => name + '\n' + license.trim()).join('\n\n') + '\n');
