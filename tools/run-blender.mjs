// Запуск запекания в Blender в фоне. Параметры: SAMPLES_DAY, SAMPLES_EVE.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const candidates = [process.env.BLENDER, '/Applications/Blender.app/Contents/MacOS/Blender', 'blender'].filter(Boolean);
const bin = candidates.find(c => c === 'blender' || fs.existsSync(c));
const r = spawnSync(bin, ['-b', '--factory-startup', '-P', path.join(ROOT, 'bake/bake.py'), '--',
  '--samples-day', process.env.SAMPLES_DAY || '256', '--samples-eve', process.env.SAMPLES_EVE || '512'], { stdio: 'inherit' });
process.exit(r.status ?? 1);
