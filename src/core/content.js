// Разбор текста записки и адаптивный подбор дел.
// Файл работает и в Node (main-процесс, тесты), и в окне занятия (браузер).
(function (root) {
  'use strict';

  // Разметка ошибки: {неправильно|правильно:правило:проверка}
  const ERROR_RE = /\{([^|}]+)\|([^:}]+):(\w+)(?::([^}]+))?\}/g;
  const WORD_RE = /([А-Яа-яЁё-]+)/;

  function parse(text) {
    const out = [];
    const plain = (s) => {
      s.split(WORD_RE).forEach((p, i) => {
        if (!p) return;
        out.push(i % 2 ? { t: 'w', text: p } : { t: 'p', text: p });
      });
    };
    let last = 0;
    let m;
    ERROR_RE.lastIndex = 0;
    while ((m = ERROR_RE.exec(text))) {
      plain(text.slice(last, m.index));
      out.push({ t: 'e', text: m[1], right: m[2], rule: m[3], check: m[4] || '' });
      last = ERROR_RE.lastIndex;
    }
    plain(text.slice(last));
    return out;
  }

  // Сравнение ответа: пробелы схлопываются, ё = е, регистр важен (правило о большой букве).
  function norm(s) {
    return String(s).trim().replace(/\s+/g, ' ').replace(/ё/g, 'е').replace(/Ё/g, 'Е');
  }

  function errorsOf(text) {
    return parse(text).filter((t) => t.t === 'e');
  }

  // Проверка банка заданий: каждое правило в разметке должно существовать.
  function validate(content) {
    const problems = [];
    if (!content || typeof content !== 'object') return ['нет содержимого'];
    const rules = content.rules || {};
    const check = (where, text) => {
      const errs = errorsOf(text);
      if (!errs.length) problems.push(`${where}: в тексте нет ни одной ошибки`);
      errs.forEach((e) => {
        if (!rules[e.rule]) problems.push(`${where}: неизвестное правило «${e.rule}»`);
        if (norm(e.text) === norm(e.right)) problems.push(`${where}: ошибка совпадает с ответом «${e.text}»`);
      });
    };
    (content.cases || []).forEach((c, i) => check(`дело ${i + 1} «${c.title}»`, c.text));
    Object.keys(content.drills || {}).forEach((r) => {
      if (!rules[r]) problems.push(`тренировки: неизвестное правило «${r}»`);
      (content.drills[r] || []).forEach((t, i) => check(`тренировка ${r} №${i + 1}`, t));
    });
    Object.keys(rules).forEach((r) => {
      const q = rules[r].quiz;
      if (!q || !Array.isArray(q.opts) || q.a == null || !q.opts[q.a]) problems.push(`правило ${r}: плохой вопрос`);
    });
    if (!(content.cases || []).length) problems.push('нет ни одного дела');
    return problems;
  }

  // Вес правила: чем чаще ошибается, тем чаще правило попадается.
  function ruleWeight(stats, rule) {
    const st = (stats && stats[rule]) || { ok: 0, miss: 0 };
    const recent = st.recent || [];
    const total = st.ok + st.miss;
    const prior = (st.miss + 1) / (total + 5);
    const risk = (recent.reduce((n, x) => n + x, 0) + prior * 4) / (recent.length + 4);
    return 1 + 10 * risk * risk;
  }

  // Первое дело занятия. Дела не повторяются, пока не пройдены все (кроме трёх последних
  // запасных); среди непройденных чаще выпадают дела со «слабыми» правилами.
  function keys(text){
    return parse(text).map(x=>x.right||x.text).join('').split(/[.!?…\n]+/)
      .map(t=>t.toLowerCase().replace(/ё/g,'е').replace(/[^а-яa-z0-9]+/g,' ').trim()).filter(Boolean);
  }
  function fresh(profile,text){
    return !keys(text).some(k=>Object.hasOwn(profile?.ruSeen||{},k));
  }
  function mark(profile,text){
    for(const k of keys(text))(profile.ruSeen||={})[k]=1;
  }
  function migrate(profile,content){
    if(profile.ruSeen)return;
    profile.ruSeen={};
    for(const x of profile.practice?.history||[])if(x.mode!=='edit')mark(profile,x.text);
    for(const c of content.cases)if(profile.seenCases?.includes(c.title))mark(profile,c.text);
    for(const [rule,list] of Object.entries(content.drills||{}))
      for(const text of list.slice(0,profile.drillIndex?.[rule]||0))mark(profile,text);
  }
  function pickCase(content, profile, rnd) {
    const random = rnd || Math.random;
    const cases = profile?.ruSeen?content.cases.filter(c=>fresh(profile,c.text)):content.cases;
    if(!cases.length)return null;
    const stats = profile && profile.stats;
    const last = profile && profile.lastCase;
    const seen = (profile && profile.seenCases) || [];
    const keep = Math.min(seen.length, Math.max(0, cases.length - 3));
    const recent = new Set(keep ? seen.slice(-keep) : []);
    if (last && cases.length > 1) recent.add(last);
    let pool = cases.filter((c) => !recent.has(c.title));
    if (!pool.length) pool = cases.filter((c) => c.title !== last);
    if (!pool.length) pool = cases;
    const focus=profile?.ruFocus;
    const preferred=focus&&pool.filter(c=>errorsOf(c.text).some(e=>e.rule===focus));
    if(preferred?.length)pool=preferred;
    const w = pool.map((c) => errorsOf(c.text).reduce((s, e) => s + ruleWeight(stats, e.rule), 0));
    let r = random() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < pool.length; i++) {
      r -= w[i];
      if (r < 0) return pool[i];
    }
    return pool[pool.length - 1];
  }

  // Учёт пройденных дел: последние не больше 200 названий.
  function rememberCase(seen, title) {
    return (seen || []).filter((t) => t !== title).concat([title]).slice(-200);
  }

  // Короткое дело на одно правило, по кругу.
  function pickDrill(content, profile, rule) {
    const list = (content.drills && content.drills[rule]) || [];
    if (!list.length) return null;
    const used = (profile && profile.drillIndex && profile.drillIndex[rule]) || 0;
    if(profile?.ruSeen){
      const index=list.findIndex(text=>fresh(profile,text));
      return index<0?null:{rule,text:list[index],index};
    }
    return { rule, text: list[used % list.length], index: used % list.length };
  }

  // Правило для короткого дела: чаще «слабые» правила. exclude — правила, которых сейчас не хотим.
  function pickDrillRule(content, profile, rnd, exclude) {
    const random = rnd || Math.random;
    const stats = profile && profile.stats;
    let rules = Object.keys(content.drills || {}).filter((r) => pickDrill(content,profile,r));
    const left = rules.filter((r) => !(exclude || []).includes(r));
    if (left.length) rules = left;
    if (!rules.length) return null;
    if(rules.includes(profile?.ruFocus))return profile.ruFocus;
    const w = rules.map((r) => ruleWeight(stats, r));
    let x = random() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < rules.length; i++) {
      x -= w[i];
      if (x < 0) return rules[i];
    }
    return rules[rules.length - 1];
  }

  // Записка для адаптивного занятия. kind: 'drill' | 'case' | 'case+drill' | 'drill+drill+drill' и т. п.
  // avoid — правила коротких дел, которые уже были в этом занятии (чтобы не крутить одно правило).
  // Возвращает { title, intro, text, caseTitles, drillRules }.
  function buildTask(content, profile, kind, rnd, avoid) {
    const random = rnd || Math.random;
    const parts = String(kind || 'case').split('+');
    const p = Object.assign({}, profile, { seenCases: ((profile && profile.seenCases) || []).slice(), drillIndex: Object.assign({}, profile && profile.drillIndex) });
    if(p.ruSeen)p.ruSeen={...p.ruSeen};
    const out = { title: '', intro: '', texts: [], caseTitles: [], drillRules: [] };
    parts.forEach((part) => {
      if (part === 'drill') {
        const rule = pickDrillRule(content, p, random, (avoid || []).concat(errorsOf(out.texts.join(' ')).map((e) => e.rule)));
        const d = rule && pickDrill(content, p, rule);
        if (!d) return;
        p.drillIndex[rule] = (p.drillIndex[rule] || 0) + 1;
        if(p.ruSeen)mark(p,d.text);
        out.texts.push(d.text);
        out.drillRules.push(rule);
        if (!out.title) { out.title = 'Короткое дело'; out.intro = 'Безграмотный черкнул пару строк.'; }
      } else {
        const c = pickCase(content, p, random);
        if(!c)return;
        if(p.ruSeen)mark(p,c.text);
        p.lastCase = c.title;
        p.seenCases = rememberCase(p.seenCases, c.title);
        out.texts.push(c.text);
        out.caseTitles.push(c.title);
        if (!out.title) { out.title = c.title; out.intro = c.intro; }
        else out.title += ' и ' + c.title.charAt(0).toLowerCase() + c.title.slice(1);
      }
    });
    if (!out.texts.length) {
      const c = pickCase(content, p, random);
      if(!c){
        const rule=pickDrillRule(content,p,random,[]);
        return rule?buildTask(content,p,'drill',random,[]):null;
      }
      return { title: c.title, intro: c.intro, text: c.text, caseTitles: [c.title], drillRules: [] };
    }
    // Несколько коротких строк подряд — это уже не одна записка, а её обрывки.
    if (!out.caseTitles.length && out.drillRules.length > 1) {
      out.title = 'Обрывки записок';
      out.intro = 'Безграмотный черкнул несколько строк.';
    }
    return { title: out.title, intro: out.intro, text: out.texts.join(out.caseTitles.length > 1 ? '\n\n' : ' '), caseTitles: out.caseTitles, drillRules: out.drillRules };
  }

  // Звание по сумме заработанных коинов.
  // Звания: коины за всё время, а для двух высших ещё и уверенно пойманные правила.
  const RANKS = [
    { n: 'Стажёр', at: 0 },
    { n: 'Сыщик', at: 300 },
    { n: 'Инспектор', at: 800 },
    { n: 'Старший детектив', at: 1500 },
    { n: 'Инспектор угрозыска', at: 3000 },
    { n: 'Майор сыска', at: 5000 },
    { n: 'Полковник сыска', at: 8000 },
    { n: 'Комиссар', at: 12000, rules: 7 },
    { n: 'Легенда сыска', at: 18000, rules: 10 },
  ];
  // Правило поймано уверенно: без ошибки не меньше 5 раз и ошибок меньше, чем верных.
  function masteredRules(stats) {
    return Object.keys(stats || {}).filter((r) => stats[r].ok >= 5 && stats[r].miss < stats[r].ok).length;
  }
  function rankOf(total, stats) {
    const m = masteredRules(stats);
    const ok = (x) => total >= x.at && m >= (x.rules || 0);
    let i = 0;
    RANKS.forEach((x, k) => { if (ok(x) && k === i + 1) i = k; });
    const next = RANKS[i + 1] || null;
    const need = next ? { coins: Math.max(0, next.at - total), rules: Math.max(0, (next.rules || 0) - m) } : null;
    return { rank: RANKS[i], next, need, mastered: m };
  }
  // Что осталось до следующего звания, по-человечески.
  function needText(r) {
    if (!r.next) return 'Высшее звание получено';
    const parts = [];
    if (r.need.coins) parts.push(`${r.need.coins} коинов`);
    if (r.need.rules) parts.push(`уверенно поймать ещё ${r.need.rules} ${r.need.rules === 1 ? 'правило' : r.need.rules < 5 ? 'правила' : 'правил'}`);
    return `До звания «${r.next.n}»: ${parts.join(' и ')}`;
  }

  // Подсчёт итогов одного дела. tokens — результат parse() со статусами ошибок.
  // Статус ошибки: 'ok' — найдена и исправлена, 'half' — найдена, исправлена неверно, иначе — пропущена.
  function scoreTask(task) {
    const errs = task.tokens.filter((t) => t.t === 'e');
    const missed = errs.filter((e) => e.state !== 'ok');
    const clean = !missed.length && !task.falseHits && !task.hint && errs.every((e) => !e.tries);
    let coins = 0;
    errs.forEach((e) => {
      if (e.state === 'ok') coins += 15; // найдена (+10) и исправлена (+5)
      else if (e.state === 'half') coins += 10;
    });
    coins -= 3 * (task.falseHits || 0);
    if (task.hint) coins -= 5;
    coins = Math.max(0, coins);
    if (clean) coins += 20;
    const reviewRules = [];
    errs.forEach((e) => {
      if ((e.state !== 'ok' || e.tries) && !reviewRules.includes(e.rule)) reviewRules.push(e.rule);
    });
    return { coins, clean, found: errs.length - missed.length, total: errs.length, missed, reviewRules };
  }

  // Обновление статистики правил после дела.
  function applyStats(stats, tokens) {
    const s = Object.assign({}, stats);
    tokens.filter((t) => t.t === 'e').forEach((e) => {
      const st = Object.assign({ ok: 0, miss: 0 }, s[e.rule]);
      st.recent = (st.recent || []).concat(Number(e.state !== 'ok' || !!e.tries || !!e.hinted)).slice(-20);
      if (e.state === 'ok' && !e.tries) st.ok++;
      else st.miss++;
      s[e.rule] = st;
    });
    return s;
  }

  const api = { keys,fresh,mark,migrate,parse, norm, errorsOf, validate, ruleWeight, pickCase, rememberCase, pickDrill, pickDrillRule, buildTask, rankOf, needText, masteredRules, scoreTask, applyStats, RANKS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.OshibkinCore = api;
})(typeof self !== 'undefined' ? self : this);
