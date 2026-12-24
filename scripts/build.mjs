// Builds dist/: ESM bundles for the core, the custom element and the framework bindings, declarations from tsc, and
// the stylesheet. The bindings import the core from ./index.js and their framework from the app.

import { execFileSync } from 'node:child_process';
import { copyFileSync, rmSync } from 'node:fs';
import { build } from 'esbuild';

rmSync('dist', { recursive: true, force: true });
const shared = { bundle: true, format: 'esm', target: 'es2022', platform: 'neutral', sourcemap: true, outdir: 'dist' };
await build({ ...shared, entryPoints: ['src/index.ts'] });
await build({
  ...shared,
  entryPoints: ['src/react.ts', 'src/vue.ts', 'src/element.ts'],
  external: ['react', 'react-dom', 'vue'],
  plugins: [
    {
      name: 'core-external',
      setup(builder) {
        builder.onResolve({ filter: /^\.\/index\.js$/ }, () => ({ path: './index.js', external: true }));
      },
    },
  ],
});
execFileSync(process.execPath, ['node_modules/typescript/bin/tsc', '-p', 'tsconfig.build.json'], { stdio: 'inherit' });
copyFileSync('src/sheet.css', 'dist/sheet.css');
