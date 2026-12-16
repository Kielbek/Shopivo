/**
 * `npm run template:check [-- --stage=N] [-- --write]`: the template contract report for every package in templates/.
 * Exits with 1 when a template lacks a part required at the stage; --write also saves docs/TEMPLATE_REPORT.md.
 */
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CONTRACT_STAGE, REQUIRED_TEMPLATE_CODES, checkContract, formatContract, formatReport } from './contract';
import { loadAll, templatesDir } from './template-package';

const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}`));
const stage = Number(arg('stage')?.split('=')[1] ?? CONTRACT_STAGE);
if (!Number.isInteger(stage) || stage < 1 || stage > 6) {
  console.error('Nieprawidłowy etap kontraktu (1–6).');
  process.exit(2);
}
const root = templatesDir();
if (!root) {
  console.error('Nie znaleziono katalogu templates/.');
  process.exit(2);
}
const packages = loadAll(root);
const dirs = readdirSync(root, { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(join(root, d.name, 'template.json')));
const missingPackages = REQUIRED_TEMPLATE_CODES.filter((code) => !packages.has(code));
if (!packages.size || packages.size !== dirs.length || missingPackages.length) {
  console.error('Nie wczytano kompletu pakietów szablonów (brak, uszkodzony pakiet lub powtórzony kod).', missingPackages.join(', '));
  process.exit(2);
}
const reports = [...packages.values()].sort((a, b) => a.code.localeCompare(b.code)).map((p) => checkContract(p, stage));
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
