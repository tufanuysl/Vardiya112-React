'use strict';

const fs = require('node:fs');
const path = require('node:path');

const KEEP_LOCALES = new Set(['tr.pak', 'en-US.pak']);
const REMOVABLE_ROOT_FILES = [
  'LICENSES.chromium.html',
  'LICENSE.electron.txt',
  'dxcompiler.dll', // WebGPU shader compiler (~26 MB) — unused by 2D admin workspace
  'dxil.dll',
];

function safeUnlink(targetPath) {
  try {
    if (fs.existsSync(targetPath)) {
      fs.rmSync(targetPath, { force: true });
    }
  } catch {
    // Ignore non-fatal cleanup errors
  }
}

exports.default = async function afterPack(context) {
  const appOutDir = context && context.appOutDir;
  if (!appOutDir || !fs.existsSync(appOutDir)) return;

  // 1. Strip unused Chromium locales (keep only Turkish and English US)
  const localesDir = path.join(appOutDir, 'locales');
  if (fs.existsSync(localesDir)) {
    const entries = fs.readdirSync(localesDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      if (!KEEP_LOCALES.has(entry.name)) {
        safeUnlink(path.join(localesDir, entry.name));
      }
    }
  }

  // 2. Remove bulky unused Chromium build artifacts
  for (const filename of REMOVABLE_ROOT_FILES) {
    safeUnlink(path.join(appOutDir, filename));
  }
};
