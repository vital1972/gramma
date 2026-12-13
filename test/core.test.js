'use strict';
const test = require('node:test');
const assert = require('node:assert');
const core = require('../src/core/content');
const content = require('../content/content.json');

test('банк заданий без ошибок разметки', () => {
  assert.deepStrictEqual(core.validate(content), []);
});

test('в каждом деле и тренировке есть ошибка, правило известно', () => {
  content.cases.forEach((c) => assert.ok(core.errorsOf(c.text).length >= 2, c.title));
  Object.keys(content.rules).forEach((r) => assert.ok((content.drills[r] || []).length >= 1, `нет тренировок для ${r}`));
});

test('parse делит текст на слова, знаки и ошибки', () => {
  const t = core.parse('Принеси {лошку|ложку:parn:ложечка}, фонарик.');
  assert.deepStrictEqual(t.map((x) => x.t), ['w', 'p', 'e', 'p', 'w', 'p']);
  const e = t[2];
  assert.strictEqual(e.text, 'лошку');
  assert.strictEqual(e.right, 'ложку');
  assert.strictEqual(e.rule, 'parn');
  assert.strictEqual(e.check, 'ложечка');
});

test('ошибка из двух слов остаётся одной уликой', () => {
  const t = core.parse('Он {под бежал|подбежал:prist} к реке.');
  const errs = t.filter((x) => x.t === 'e');
  assert.strictEqual(errs.length, 1);
  assert.strictEqual(errs[0].text, 'под бежал');
});

test('norm: ё = е, лишние пробелы не важны, регистр важен', () => {
  assert.strictEqual(core.norm(' звёздное '), core.norm('звездное'));
  assert.strictEqual(core.norm('в  магазин'), 'в магазин');
  assert.notStrictEqual(core.norm('москвы'), core.norm('Москвы'));
});

test('validate находит неизвестное правило и пустой текст', () => {
  const bad = { rules: { a: { quiz: { opts: ['x'], a: 0 } } }, cases: [{ title: 'т', text: '{x|y:zzz}' }, { title: 'пусто', text: 'нет ошибок' }], drills: {} };
  const p = core.validate(bad);
  assert.ok(p.some((s) => s.includes('zzz')));
  assert.ok(p.some((s) => s.includes('нет ни одной ошибки')));
});

test('pickCase не повторяет дела, пока не пройдены почти все', () => {
  let profile = { stats: {}, lastCase: null, seenCases: [] };
  const titles = [];
  for (let i = 0; i < content.cases.length - 3; i++) {
    const c = core.pickCase(content, profile);
    titles.push(c.title);
    profile = Object.assign({}, profile, { lastCase: c.title, seenCases: core.rememberCase(profile.seenCases, c.title) });
  }
  assert.strictEqual(new Set(titles).size, titles.length, 'дело повторилось раньше времени');
  const next = core.pickCase(content, profile);
  assert.notStrictEqual(next.title, profile.lastCase);
});

test('pickCase чаще даёт дела со слабыми правилами', () => {
  const profile = { stats: { capital: { ok: 0, miss: 5 } }, seenCases: [] };
  const hasCap = (c) => core.errorsOf(c.text).some((e) => e.rule === 'capital');
  const share = content.cases.filter(hasCap).length / content.cases.length;
  let hits = 0;
  let seed = 1;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 2000; i++) if (hasCap(core.pickCase(content, profile, rnd))) hits++;
  assert.ok(hits / 2000 > share + 0.1, `доля ${hits / 2000} при базовой ${share}`);
});

test('pickDrill идёт по кругу', () => {
  const a = core.pickDrill(content, { drillIndex: { parn: 0 } }, 'parn');
  const b = core.pickDrill(content, { drillIndex: { parn: 1 } }, 'parn');
  const c = core.pickDrill(content, { drillIndex: { parn: content.drills.parn.length } }, 'parn');
  assert.notStrictEqual(a.text, b.text);
  assert.strictEqual(a.text, c.text);
  assert.strictEqual(core.pickDrill(content, {}, 'nope'), null);
});

test('scoreTask: чистое дело даёт бонус', () => {
  const tokens = core.parse(content.cases[0].text).map((t) => (t.t === 'e' ? Object.assign(t, { state: 'ok', tries: 0 }) : t));
  const r = core.scoreTask({ tokens, falseHits: 0, hint: false });
  assert.strictEqual(r.clean, true);
  assert.strictEqual(r.coins, 3 * 15 + 20);
  assert.deepStrictEqual(r.reviewRules, []);
});

test('scoreTask: пропуск и ложное обвинение', () => {
  const tokens = core.parse(content.cases[0].text);
  const errs = tokens.filter((t) => t.t === 'e');
  errs[0].state = 'ok'; errs[0].tries = 0;
  errs[1].state = 'half'; errs[1].tries = 1;
  const r = core.scoreTask({ tokens, falseHits: 2, hint: true });
  assert.strictEqual(r.clean, false);
  assert.strictEqual(r.found, 1);
  assert.strictEqual(r.coins, 15 + 10 - 6 - 5);
  assert.deepStrictEqual(r.reviewRules, [errs[1].rule, errs[2].rule]);
});

test('очки не уходят в минус', () => {
  const tokens = core.parse(content.cases[0].text);
  const r = core.scoreTask({ tokens, falseHits: 10, hint: true });
  assert.strictEqual(r.coins, 0);
});

test('applyStats считает пойманные и ушедшие', () => {
  const tokens = core.parse('{a|b:x} {c|d:x} {e|f:y}');
  const errs = tokens.filter((t) => t.t === 'e');
  errs[0].state = 'ok'; errs[0].tries = 0;
  errs[1].state = 'ok'; errs[1].tries = 1;
  const s = core.applyStats({ x: { ok: 1, miss: 0 } }, tokens);
  assert.deepStrictEqual(s, { x: { ok: 2, miss: 1, recent: [0, 1] }, y: { ok: 0, miss: 1, recent: [1] } });
});

test('rankOf', () => {
  assert.strictEqual(core.rankOf(0).rank.n, 'Стажёр');
  assert.strictEqual(core.rankOf(299).next.n, 'Сыщик');
  assert.strictEqual(core.rankOf(1500).rank.n, 'Старший детектив');
  assert.strictEqual(core.rankOf(3000).rank.n, 'Инспектор угрозыска');
  // Комиссар: мало коинов — нельзя, коины есть, но правил мало — тоже нельзя.
  assert.strictEqual(core.rankOf(12000, {}).rank.n, 'Полковник сыска');
  const strong = {};
  ['a', 'b', 'c', 'd', 'e', 'f', 'g'].forEach((r) => { strong[r] = { ok: 6, miss: 1 }; });
  assert.strictEqual(core.rankOf(12000, strong).rank.n, 'Комиссар');
  assert.strictEqual(core.rankOf(30000, strong).rank.n, 'Комиссар');
  assert.match(core.needText(core.rankOf(30000, strong)), /ещё 3 правила/);
  assert.strictEqual(core.rankOf(1500).need.coins, 1500);
});

test('банк: нет повторов, в деле 2–4 ошибки, на каждое правило хватает коротких дел', () => {
  const texts = content.cases.map((c) => c.text).concat(...Object.values(content.drills));
  assert.strictEqual(new Set(texts).size, texts.length, 'тексты повторяются');
  content.cases.forEach((c) => {
    const n = core.errorsOf(c.text).length;
    assert.ok(n >= 2 && n <= 4, `«${c.title}»: ошибок ${n}`);
    assert.ok(c.title && c.intro, 'нужны название и вступление');
  });
  Object.keys(content.rules).forEach((r) => {
    assert.ok((content.drills[r] || []).length >= 5, `мало коротких дел на «${r}»`);
    (content.drills[r] || []).forEach((t) => core.errorsOf(t).forEach((e) => assert.strictEqual(e.rule, r, t)));
  });
  texts.forEach((t) => core.parse(t).filter((x) => x.t !== 'e').forEach((x) => assert.ok(!/[{}|]/.test(x.text), `сломанная разметка: ${t}`)));
});
