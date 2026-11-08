const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const { test } = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

const source = readFileSync(require.resolve('../src/routes/patients.ts'), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021 },
}).outputText;

async function suggest(type, rows) {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE patients (id TEXT PRIMARY KEY, type TEXT, timestamp INTEGER)');
  for (const row of rows) db.prepare('INSERT INTO patients VALUES (?, ?, ?)').run(...row);
  const exports = {};
  vm.runInNewContext(compiled, {
    exports,
    require: (name) => name === '../db/conn' ? {
      getLibsqlClient: () => ({
        execute: async ({ sql, args }) => ({ rows: db.prepare(sql).all(...args) }),
      }),
    } : {},
  });
  let result;
  try {
    await exports.getAutoId({ env: {}, query: { type }, res: { setData: (data) => { result = data.id; } } });
    return result;
  } finally {
    db.close();
  }
}

const year = new Date().getFullYear().toString().slice(-2);
test('uses sequence before hyphenated annotations, regardless of creation order', async () => {
  assert.equal(await suggest('cyto', [
    [`C-${year}-1122(Alif-176-07.11)`, 'cyto', 1],
    [`C-${year}-08`, 'cyto', 3],
    [`C-${year}-1119 (Parkview)`, 'cyto', 2],
  ]), `C-${year}-1123`);
});

test('limits the sequence to the current year, type, and matching prefix', async () => {
  assert.equal(await suggest('histo', [
    [`H-${year}-09`, 'histo', 1],
    [`H-${Number(year) - 1}-9999`, 'histo', 4],
    [`C-${year}-9999`, 'cyto', 5],
    [`C-${year}-8888`, 'histo', 6],
    [`H-${year}-7777`, 'cyto', 7],
    [`H-${year}-invalid`, 'histo', 8],
  ]), `H-${year}-10`);
});

test('starts at 01 when there are no matching IDs', async () => {
  assert.equal(await suggest('cyto', []), `C-${year}-01`);
  assert.equal(await suggest('histo', [[`H-${Number(year) - 1}-500`, 'histo', 1]]), `H-${year}-01`);
});
