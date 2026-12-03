/**
 * 케어툴박스 정적 마크업 빌드
 *
 * js/catalog.js 를 단일 소스로 index.html 의 카테고리 칩과 공구 카드를 다시 만든다.
 *   node tools/build.mjs
 *
 * 카드를 JS로 그리지 않고 HTML에 넣어 두는 이유: 네이버·구글 크롤러가
 * 자바스크립트 없이도 44종 공구 정보를 읽을 수 있어야 하기 때문.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CATALOG_PATH = path.join(ROOT, 'js', 'catalog.js');
const HTML_PATH = path.join(ROOT, 'index.html');

const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(CATALOG_PATH, 'utf8'), sandbox, { filename: 'catalog.js' });

const { cats, tools } = sandbox.CARE_CATALOG;
if (!cats || !tools) throw new Error('CARE_CATALOG를 읽지 못했습니다.');

const catMap = Object.fromEntries(cats.map((c) => [c.key, c]));
const pickCount = tools.filter((t) => t.pick).length;

/* 검증: 카테고리 키·중복 id·필수 필드 */
const seen = new Set();
for (const t of tools) {
  if (seen.has(t.id)) throw new Error(`중복 id: ${t.id}`);
  seen.add(t.id);
  if (!catMap[t.cat]) throw new Error(`알 수 없는 카테고리: ${t.id} → ${t.cat}`);
  for (const k of ['name', 'kw', 'tip']) {
    if (!t[k]) throw new Error(`${t.id} 에 ${k} 가 없습니다.`);
  }
}

const esc = (s) => String(s)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

/* ── 칩: 브리프 순서(전체 · 에어컨 · 세탁기 · 전동 · 약품 · 보양 · 입문) ── */
const chipOrder = ['ac', 'washer', 'power', 'chem', 'safety'];
const chips = [];

chips.push(
  `<button type="button" class="chip is-active" data-cat="all" aria-pressed="true">전체 <i>${tools.length}</i></button>`
);

for (const key of chipOrder) {
  const cat = catMap[key];
  const n = tools.filter((t) => t.cat === key).length;
  chips.push(
    `<button type="button" class="chip" data-cat="${key}" aria-pressed="false">${esc(cat.label)} <i>${n}</i></button>`
  );
}

chips.push(
  `<button type="button" class="chip chip--pick" data-cat="pick" aria-pressed="false">입문자 추천 <i>${pickCount}</i></button>`
);

/* ── 카드 ── */
const cards = tools.map((t) => {
  const cat = catMap[t.cat];
  return [
    `<article class="card" data-id="${t.id}" data-cat="${t.cat}" data-pick="${t.pick ? '1' : '0'}">`,
    '  <div class="card__top">',
    `    <span class="card__icon" aria-hidden="true">${t.icon || '🧰'}</span>`,
    '    <div class="card__head">',
    `      <h3 class="card__name">${esc(t.name)}</h3>`,
    `      <span class="tag tag--${t.cat}">${esc(cat.label)}</span>`,
    '    </div>',
    '  </div>',
    `  <p class="card__tip">${esc(t.tip)}</p>`,
    '  <div class="card__actions">',
    '    <button type="button" class="btn btn--price" data-act="search">🔍 실시간 최저가</button>',
    '    <button type="button" class="btn btn--add" data-act="add" aria-pressed="false">🧰 공구함에 담기</button>',
    '  </div>',
    '</article>'
  ].join('\n');
});

function inject(html, startMark, endMark, body) {
  const s = html.indexOf(startMark);
  const e = html.indexOf(endMark);
  if (s < 0 || e < 0 || e < s) throw new Error(`마커를 찾지 못했습니다: ${startMark}`);
  return html.slice(0, s + startMark.length) + '\n' + body + '\n' + html.slice(e);
}

let html = fs.readFileSync(HTML_PATH, 'utf8');
html = inject(html, '<!--CHIPS:START-->', '<!--CHIPS:END-->', chips.join('\n'));
html = inject(html, '<!--CARDS:START-->', '<!--CARDS:END-->', cards.map((c) => '      ' + c).join('\n'));

html = html.replace(/(<span id="heroCount">)\d+(<\/span>)/, `$1${tools.length}$2`);
html = html.replace(/(<strong id="statTools">)\d+(<\/strong>)/, `$1${tools.length}$2`);
html = html.replace(/(<strong id="statPicks">)\d+(<\/strong>)/, `$1${pickCount}$2`);
html = html.replace(/(id="cardsCount">)\d+(종<\/span>)/, `$1${tools.length}$2`);

/* 메타·타이틀의 "공구 44종" 표기 자동 정합 */
html = html.replace(/공구 (\d+)종/g, `공구 ${tools.length}종`);

fs.writeFileSync(HTML_PATH, html);

console.log(`✓ 카드 ${tools.length}종 · 입문 추천 ${pickCount}종 · 칩 ${chips.length}개`);
for (const key of chipOrder) {
  console.log(`  - ${catMap[key].label}: ${tools.filter((t) => t.cat === key).length}종`);
}
