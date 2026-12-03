'use strict';
// Мост окно ↔ main: preload.js пускает только каналы из своих списков.
// Если окно зовёт канал, которого нет в списке, вызов сразу отклоняется
// («нет такого действия») — и обработчик в окне обрывается. Именно так в 0.3.0
// зависало занятие: «Дело закрыто» ждало adapt:report, а preload его не пускал.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

function listFrom(src, name) {
  const m = src.match(new RegExp(`const ${name} = \\[([\\s\\S]*?)\\];`));
  assert.ok(m, `в preload.js не найден список ${name}`);
  return [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
}

const preload = read('src/main/preload.js');
const ALLOWED = {
  invoke: listFrom(preload, 'INVOKE'),
  send: listFrom(preload, 'SEND'),
  on: listFrom(preload, 'ON'),
};

// Какие каналы реально зовут окна из src/renderer/*.js.
function usedChannels(kind) {
  const dir = path.join(ROOT, 'src', 'renderer');
  const used = new Map();
  const re = new RegExp(`api\\.${kind}\\('([^']+)'`, 'g');
  fs.readdirSync(dir).filter((f) => f.endsWith('.js')).forEach((f) => {
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    let m;
    while ((m = re.exec(src))) {
      if (!used.has(m[1])) used.set(m[1], f);
    }
  });
  return used;
}

test('каждый канал, который зовут окна, открыт в preload.js', () => {
  ['invoke', 'send', 'on'].forEach((kind) => {
    usedChannels(kind).forEach((file, ch) => {
      assert.ok(
        ALLOWED[kind].includes(ch),
        `окно ${file} зовёт api.${kind}('${ch}'), но канала нет в списке ${kind.toUpperCase()} в preload.js — вызов отклонится`,
      );
    });
  });
});

test('каждый ipcMain.handle в main.js открыт в preload.js', () => {
  const main = read('src/main/main.js');
  const re = /ipcMain\.handle\('([^']+)'/g;
  let m;
  const handled = [];
  while ((m = re.exec(main))) handled.push(m[1]);
  assert.ok(handled.length, 'в main.js не найдено ни одного ipcMain.handle');
  handled.forEach((ch) => {
    assert.ok(ALLOWED.invoke.includes(ch), `main.js обрабатывает '${ch}', но его нет в INVOKE в preload.js`);
  });
});
