#!/usr/bin/env node
/**
 * Generates NutriScan AI master SVG logo + Android adaptive vector launcher icons
 * directly inside android/app/src/main/res/ (works with zero native image dependencies!).
 *
 * Usage:
 *   node scripts/generate-icons.mjs --style=scan_ring --accent=emerald --bg=obsidian_mesh --monogram=NS
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = join(__dirname, '..');

const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const clean = arg.replace(/^--/, '');
    const eq = clean.indexOf('=');
    if (eq === -1) return [clean, 'true'];
    return [clean.slice(0, eq), clean.slice(eq + 1).replace(/^"|"$/g, '')];
  })
);

const ACCENTS = {
  emerald: { primary: '#10b981', secondary: '#34d399' },
  volt_cyan: { primary: '#06b6d4', secondary: '#67e8f9' },
  amber: { primary: '#f59e0b', secondary: '#fcd34d' },
  solar_orange: { primary: '#f97316', secondary: '#fdba74' },
  violet: { primary: '#8b5cf6', secondary: '#c4b5fd' },
};

const BACKGROUNDS = {
  obsidian_mesh: '#07090d',
  carbon_grid: '#0b0c10',
  pure_dark: '#09090b',
};

const style = ['scan_ring', 'pulse_bolt', 'macro_hex', 'minimal_n'].includes(args.style)
  ? args.style
  : 'scan_ring';
const accentKey = ACCENTS[args.accent] ? args.accent : 'emerald';
const bgKey = BACKGROUNDS[args.bg] ? args.bg : 'obsidian_mesh';
const monogram = String(args.monogram ?? 'NS').slice(0, 3).toUpperCase();

const accent = ACCENTS[accentKey];
const bgHex = BACKGROUNDS[bgKey];

function buildVectorPaths(markStyle) {
  switch (markStyle) {
    case 'pulse_bolt':
      return `
    <path android:pathData="M54,28 A26,26 0 1,1 53.99,28" android:fillColor="#00000000" android:strokeColor="${accent.primary}" android:strokeAlpha="0.32" android:strokeWidth="3" />
    <path android:pathData="M58,28 L39,55 L52,55 L48,79 L69,50 L56,50 Z" android:fillColor="${accent.primary}" android:strokeColor="${accent.secondary}" android:strokeWidth="1.2" android:strokeLineJoin="round" />`;
    case 'macro_hex':
      return `
    <path android:pathData="M54,27 L77,40 L77,67 L54,80 L31,67 L31,40 Z" android:fillColor="#00000000" android:strokeColor="${accent.primary}" android:strokeWidth="3.8" android:strokeLineJoin="round" />
    <path android:pathData="M54,32 L72,42" android:strokeColor="${accent.secondary}" android:strokeWidth="3.8" android:strokeLineCap="round" />
    <path android:pathData="M36,64 L36,44" android:strokeColor="#38bdf8" android:strokeWidth="3.8" android:strokeLineCap="round" />
    <path android:pathData="M54,46 A8,8 0 1,1 53.99,46" android:fillColor="${accent.secondary}" />`;
    case 'minimal_n':
      return `
    <path android:pathData="M35,38 V32 H41 M73,38 V32 H67 M35,70 V76 H41 M73,70 V76 H67" android:fillColor="#00000000" android:strokeColor="${accent.secondary}" android:strokeWidth="3" android:strokeLineCap="round" />
    <path android:pathData="M42,68 V40 L66,68 V40" android:fillColor="#00000000" android:strokeColor="${accent.primary}" android:strokeWidth="6.5" android:strokeLineCap="round" android:strokeLineJoin="round" />`;
    case 'scan_ring':
    default:
      return `
    <path android:pathData="M32,42 V35 C32,33 33.5,31.5 35.5,31.5 H42.5 M65.5,31.5 H72.5 C74.5,31.5 76,33 76,35 V42 M76,66 V73 C76,75 74.5,76.5 72.5,76.5 H65.5 M42.5,76.5 H35.5 C33.5,76.5 32,75 32,73 V66" android:fillColor="#00000000" android:strokeColor="${accent.secondary}" android:strokeWidth="3.2" android:strokeLineCap="round" />
    <path android:pathData="M54,39 A15,15 0 1,1 53.99,39" android:fillColor="#00000000" android:strokeColor="${accent.primary}" android:strokeAlpha="0.25" android:strokeWidth="4.8" />
    <path android:pathData="M54,39 A15,15 0 1,1 41,61.5" android:fillColor="#00000000" android:strokeColor="${accent.primary}" android:strokeWidth="4.8" android:strokeLineCap="round" />
    <path android:pathData="M54,49.5 A4.5,4.5 0 1,1 53.99,49.5" android:fillColor="${accent.secondary}" />`;
  }
}

const masterSvg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 100 100">
  <rect width="100" height="100" rx="22" fill="${bgHex}" />
  <circle cx="30" cy="24" r="44" fill="${accent.primary}" opacity="0.2" />
  <text x="50" y="90" text-anchor="middle" fill="#fafafa" font-family="system-ui, sans-serif" font-size="9" font-weight="800">${monogram}</text>
  <circle cx="50" cy="48" r="21" fill="none" stroke="${accent.primary}" stroke-width="6" />
  <circle cx="50" cy="48" r="6" fill="${accent.secondary}" />
</svg>
`;

const drawableDir = join(rootDir, 'android/app/src/main/res/drawable');
const anydpiDir = join(rootDir, 'android/app/src/main/res/mipmap-anydpi-v26');
const assetsOutDir = join(rootDir, 'assets');

mkdirSync(drawableDir, { recursive: true });
mkdirSync(anydpiDir, { recursive: true });
mkdirSync(assetsOutDir, { recursive: true });

writeFileSync(join(assetsOutDir, 'nutriscan-icon-master.svg'), masterSvg, 'utf8');

const bgVector = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path android:fillColor="${bgHex}" android:pathData="M0,0h108v108h-108z" />
    <path android:fillColor="${accent.primary}" android:fillAlpha="0.16" android:pathData="M34,26 A42,42 0 1,1 33.99,26" />
</vector>
`;

const fgVector = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">${buildVectorPaths(style)}
</vector>
`;

const adaptiveXml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/ic_launcher_background" />
    <foreground android:drawable="@drawable/ic_launcher_foreground" />
</adaptive-icon>
`;

writeFileSync(join(drawableDir, 'ic_launcher_background.xml'), bgVector, 'utf8');
writeFileSync(join(drawableDir, 'ic_launcher_foreground.xml'), fgVector, 'utf8');
writeFileSync(join(anydpiDir, 'ic_launcher.xml'), adaptiveXml, 'utf8');
writeFileSync(join(anydpiDir, 'ic_launcher_round.xml'), adaptiveXml, 'utf8');

console.log(`✅ Generated NutriScan AI adaptive icons (${style}, ${accentKey}, ${bgKey}, "${monogram}")`);
console.log('   - assets/nutriscan-icon-master.svg');
console.log('   - android/app/src/main/res/drawable/ic_launcher_background.xml');
console.log('   - android/app/src/main/res/drawable/ic_launcher_foreground.xml');
console.log('   - android/app/src/main/res/mipmap-anydpi-v26/ic_launcher{,_round}.xml');
