// The code to copy: TypeScript that mounts the sheet with the chosen options, HTML for the custom element, and the
// stylesheet import plus any custom CSS.

import type { Config } from './config.js';
import { optionsOf } from './options.js';

const PACKAGE = '@soheab-com/liquid-glass-sheet';

/** A JavaScript object literal: keys unquoted where they can be, strings in single quotes. */
function literal(value: unknown, indent = ''): string {
  if (typeof value === 'string') return `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  if (typeof value !== 'object' || value === null) return String(value);
  const inner = `${indent}  `;
  if (Array.isArray(value)) {
    const items = value.map((item) => literal(item, inner));
    return items.join(', ').length < 60
      ? `[${items.join(', ')}]`
      : `[\n${items.map((i) => inner + i).join(',\n')},\n${indent}]`;
  }
  const entries = Object.entries(value).map(
    ([key, item]) => `${inner}${/^[a-z_$][\w$]*$/i.test(key) ? key : `'${key}'`}: ${literal(item, inner)}`,
  );
  return `{\n${entries.join(',\n')},\n${indent}}`;
}

export function typescript(config: Config): string {
  const options = optionsOf(config);
  const { label, ...rest } = options;
  const lines = [
    `import { mountLiquidGlassSheet } from '${PACKAGE}';`,
    `import '${PACKAGE}/sheet.css';`,
    '',
    'const sheet = mountLiquidGlassSheet({',
    `  label: ${literal(label)},`,
    `  content: document.querySelector('#sheet-content')!,`,
  ];
  for (const [key, value] of Object.entries(rest)) lines.push(`  ${key}: ${literal(value, '  ')},`);
  if (config.peeks) {
    lines.push(
      '  peeks: {',
      ...(config.nudge ? ['    nudge: true,'] : []),
      '    source: {',
      '      current: () => shown,',
      '      neighbour: (side) => items[shown + side] ? shown + side : undefined,',
      '      head: (id) => itemHead(items[Number(id)]),',
      '      go: (id) => {',
      '        shown = Number(id);',
      '        renderItem(items[shown]);',
      '        sheet.update();',
      '      },',
      '    },',
      '  },',
    );
  }
  lines.push('});');
  return lines.join('\n');
}

export function html(config: Config): string {
  const options = optionsOf(config);
  const attributes: string[] = [`label="${options.label}"`];
  if (options.placement) attributes.push(`placement="${options.placement}"`);
  if (options.size) attributes.push(`size="${options.size}"`);
  if (options.movable) attributes.push('movable');
  if (options.detents) attributes.push(`detents="${options.detents.join(' ')}"`);
  if (options.stops) attributes.push(`stops="${options.stops}"`);
  if (options.flick) attributes.push(`flick="${options.flick}"`);
  if (options.float) attributes.push('float');
  if (options.initial) attributes.push(`initial="${options.initial}"`);
  if (options.dismissible === false) attributes.push('dismissible="false"');
  if (options.modal === false) attributes.push('modal="false"');
  if (options.modalFrom) attributes.push(`modal-from="${options.modalFrom}"`);
  if (options.stepBack === false) attributes.push('step-back="false"');
  if (options.grabber === false) attributes.push('grabber="false"');
  const glass = options.glass ?? {};
  if (glass.theme) attributes.push(`theme="${glass.theme}"`);
  if (glass.transparency !== undefined) attributes.push(`transparency="${glass.transparency}"`);
  if (glass.blur !== undefined) attributes.push(`blur="${glass.blur}"`);
  if (glass.radius) attributes.push(`radius="${glass.radius}"`);
  if (glass.refraction) attributes.push('refraction');
  if (options.bar) {
    attributes.push(`bar-title="${options.bar.title}"`);
    if (options.bar.close) attributes.push('bar-close');
  }
  if (options.wide?.layout) attributes.push(`wide-layout="${options.wide.layout}"`);
  if (options.wide?.from) attributes.push(`wide-from="${options.wide.from}"`);
  if (options.wide?.gestures) attributes.push('wide-gestures');
  const extra: string[] = [];
  if (
    options.backdrop ||
    options.springs ||
    options.rubberBand !== undefined ||
    glass.background ||
    glass.colors ||
    typeof options.stepBack === 'object'
  ) {
    extra.push(
      '',
      '<!-- Settings without an attribute go on the options property: -->',
      '<script type="module">',
      `  document.querySelector('glass-sheet').options = ${literal(
        Object.fromEntries(
          Object.entries({
            backdrop: options.backdrop,
            stepBack: typeof options.stepBack === 'object' ? options.stepBack : undefined,
            springs: options.springs,
            rubberBand: options.rubberBand,
            glass:
              glass.background || glass.colors ? { background: glass.background, colors: glass.colors } : undefined,
          }).filter(([, v]) => v !== undefined),
        ),
        '  ',
      )};`,
      '</script>',
    );
  }
  return [
    `<link rel="stylesheet" href="/node_modules/${PACKAGE}/dist/sheet.css">`,
    `<script type="module" src="/node_modules/${PACKAGE}/dist/element.js"></script>`,
    '',
    `<glass-sheet\n  ${attributes.join('\n  ')}\n>`,
    '  <p>Your content goes here.</p>',
    '</glass-sheet>',
    '',
    '<button onclick="document.querySelector(\'glass-sheet\').show()">Open</button>',
    ...extra,
  ].join('\n');
}

export function css(config: Config, cleaned: string): string {
  const lines = [`@import '${PACKAGE}/sheet.css';`];
  if (cleaned) lines.push('', cleaned);
  else
    lines.push(
      '',
      '/* Any --lg-sheet-* custom property can go on .lg-sheet, for example: */',
      '.lg-sheet {',
      `  --lg-sheet-radius: ${config.radius}px;`,
      '}',
    );
  return lines.join('\n');
}
