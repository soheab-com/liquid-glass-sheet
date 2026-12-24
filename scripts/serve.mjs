// Serves the examples and test pages with esbuild, bundling the TypeScript entries on request.
import { context } from 'esbuild';

const port = Number(process.env.PORT ?? 4173);
const ctx = await context({
  entryPoints: ['examples/demo.ts', 'tests/wrappers.ts'],
  bundle: true,
  format: 'esm',
  outdir: '.',
  outbase: '.',
  write: false,
  loader: { '.css': 'text' },
  define: {
    'process.env.NODE_ENV': '"development"',
    __VUE_OPTIONS_API__: 'true',
    __VUE_PROD_DEVTOOLS__: 'false',
    __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false',
  },
});
const { port: actual } = await ctx.serve({ servedir: '.', host: '127.0.0.1', port });
console.log(`Serving http://127.0.0.1:${actual}/`);
