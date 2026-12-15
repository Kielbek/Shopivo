/**
 * `npm run template:check [-- --stage=N] [-- --write]`: the template contract report for every package in templates/.
 * Exits with 1 when a template lacks a part required at the stage; --write also saves docs/TEMPLATE_REPORT.md.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CONTRACT_STAGE, checkContract, formatContract, formatReport } from './contract';
import { loadAll, templatesDir } from './template-package';

const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}`));
const stage = Number(arg('stage')?.split('=')[1] ?? CONTRACT_STAGE);
const root = templatesDir();
if (!root) {
  console.error('Nie znaleziono katalogu templates/.');
  process.exit(2);
}
const reports = [...loadAll(root).values()].sort((a, b) => a.code.localeCompare(b.code)).map((p) => checkContract(p, stage));
const md = formatReport(reports, stage);
console.log(md);
if (arg('write')) {
  writeFileSync(join(root, '..', 'docs', 'TEMPLATE_REPORT.md'), md + '\n');
  writeFileSync(join(root, '..', 'docs', 'TEMPLATE_CONTRACT.md'), formatContract() + '\n');
}
const missing = reports.flatMap((r) => r.missing.map((m) => `${r.code}: ${m.part.name}`));
if (missing.length) {
  console.error(`\nBraki wymagane na etapie ${stage}:\n- ` + missing.join('\n- '));
  process.exit(1);
}
