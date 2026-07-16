import { mkdir, writeFile } from 'node:fs/promises';
import { missionDataset } from '../server.mjs';

const output = new URL('../artifacts/mission-data.json', import.meta.url);
await mkdir(new URL('../artifacts/', import.meta.url), { recursive: true });
const dataset = await missionDataset();
await writeFile(output, `${JSON.stringify(dataset, null, 2)}\n`);
console.log(`Wrote ${dataset.targets.length} targets to ${output.pathname}`);
