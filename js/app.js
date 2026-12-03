/* 케어툴박스 — 프론트엔드
 * 탭 · 카테고리 필터 · 쿠팡 최저가 검색 · 내 공구함(localStorage) · 오더 폼
 */
(function () {
  'use strict';

  var CATALOG = window.CARE_CATALOG;
  if (!CATALOG) return;

  var TAG = 'AF6171758';
  var SUBID = 'cleantoolbox';
  var STORE_KEY = 'ct_toolbox_v1';

  /* 오더 접수 엔드포인트 (구글 시트 웹앱 / Supabase Edge Function 주소를 넣으면 즉시 작동)
   * 비워 두면 '오픈 준비 중' 안내로 동작하고, 입력값은 어디에도 전송하지 않는다. */
  var ORDER_API_URL = '';

  var catMap = {};
  CATALOG.cats.forEach(function (c) { catMap[c.key] = c; });

  var toolMap = {};
  CATALOG.tools.forEach(function (t) { toolMap[t.id] = t; });

  /* ── 유틸 ─────────────────────────────────────── */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function won(n) {
    var v = Number(n) || 0;
    return v.toLocaleString('ko-KR');
  }

  function safeUrl(raw) {
    var u = String(raw || '');
    return /^https?:\/\//i.test(u) ? u : '';
  }

  /* 속성값용: 줄바꿈까지 보존한다. */
  function escAttr(value) {
    return esc(value).replace(/\n/g, '&#10;');
  }

  function coupangUrl(keyword) {
    return 'https://www.coupang.com/np/search?q=' + encodeURIComponent(keyword) +
      '&lptag=' + TAG + '&subId=' + SUBID;
  }

  /* API가 돌려준 링크에 파트너스 태그·서브ID가 없으면 붙인다. */
  function tagUrl(raw) {
    var u = safeUrl(raw);
    if (!u) return '';
    var out = u;
    if (!/[?&]lptag=/.test(out)) {
      out += (out.indexOf('?') > -1 ? '&' : '?') + 'lptag=' + TAG;
    }
    if (!/[?&]subId=/.test(out)) {
      out += '&subId=' + SUBID;
    }
    return out;
  }

  var toastEl = $('#toast');
  var toastTimer = null;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-on'); }, 2200);
  }

  /* ── 모달 ─────────────────────────────────────── */
  var modalEl = $('#modal');
  var modalBody = $('#modalBody');
  var modalSheet = modalEl ? modalEl.querySelector('.modal__sheet') : null;
  var lastFocus = null;
  var modalToken = 0;

  function openModal(html) {
    if (!modalEl) return;
    modalToken += 1;
    lastFocus = document.activeElement;
    modalBody.innerHTML = html;
    modalEl.hidden = false;
    document.body.style.overflow = 'hidden';
    if (modalSheet) {
      modalSheet.scrollTop = 0;
      modalSheet.focus({ preventScroll: true });
    }
  }

  function closeModal() {
    if (!modalEl || modalEl.hidden) return;
    modalToken += 1;
    modalEl.hidden = true;
    modalBody.innerHTML = '';
    document.body.style.overflow = '';
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }

  function isModalOpen() { return modalEl && !modalEl.hidden; }

  /* 전국 오더 모듈(js/order.js)이 같은 모달·토스트를 쓴다 */
  window.CTModal = openModal;
  window.CTToast = toast;

  if (modalEl) {
    modalEl.addEventListener('click', function (e) {
      var closer = e.target.closest('[data-close]');
      if (closer) { closeModal(); return; }

      var copier = e.target.closest('[data-copy]');
      if (copier) {
        var text = copier.getAttribute('data-copy-text') || '';
        copyText(text).then(function (ok) {
          if (ok) {
            toast('복사했어요. 카톡·DM에 붙여넣으세요.');
            var label = copier.querySelector('span');
            if (label) {
              var prev = label.textContent;
              label.textContent = '복사 완료 ✓';
              setTimeout(function () { label.textContent = prev; }, 1800);
            }
          } else {
            toast('복사가 막혔어요. 길게 눌러 직접 복사해 주세요.');
          }
        });
        return;
      }

      var priceBtn = e.target.closest('[data-price-id]');
      if (priceBtn) {
        var tool = toolMap[priceBtn.getAttribute('data-price-id')];
        if (tool) openPrice(tool);
      }
    });

    document.addEventListener('keydown', function (e) {
      if (!isModalOpen()) return;
      if (e.key === 'Escape') { e.preventDefault(); closeModal(); }
      if (e.key === 'Tab' && modalSheet) {
        var f = $$('a[href], button:not([disabled]), input, select, textarea', modalSheet)
          .filter(function (el) { return el.offsetParent !== null; });
        if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
  }

  /* ── 복사 ─────────────────────────────────────── */
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; })
        .catch(function () { return legacyCopy(text); });
    }
    return Promise.resolve(legacyCopy(text));
  }

  function legacyCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '0';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (err) {
      return false;
    }
  }

  /* ── 탭 ───────────────────────────────────────── */
  var tabs = $$('.tab');
  var panels = {
    tools: $('#panel-tools'),
    search: $('#panel-search'),
    order: $('#panel-order')
  };

  function switchTab(name, opts) {
    if (!panels[name]) return;
    opts = opts || {};
    tabs.forEach(function (t) {
      var on = t.getAttribute('data-tab') === name;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    Object.keys(panels).forEach(function (key) {
      var p = panels[key];
      var on = key === name;
      p.classList.toggle('is-active', on);
      p.hidden = !on;
    });
    if (name === 'order' && window.CTOrder) window.CTOrder.activate();
    if (opts.hash !== false && history.replaceState) {
      history.replaceState(null, '', name === 'tools' ? location.pathname + location.search : '#' + name);
    }
    if (opts.scroll !== false) window.scrollTo({ top: 0, behavior: 'auto' });
  }

  tabs.forEach(function (t) {
    t.addEventListener('click', function () {
      switchTab(t.getAttribute('data-tab'));
    });
  });

  /* ── 카테고리 필터 ─────────────────────────────── */
  var cardsWrap = $('#cards');
  var cardsTitle = $('#cardsTitle');
  var cardsCount = $('#cardsCount');
  var allCards = $$('.card', cardsWrap);

  function applyFilter(key) {
    var shown = 0;
    allCards.forEach(function (card) {
      var ok = key === 'all' || (key === 'pick' ? card.getAttribute('data-pick') === '1' : card.getAttribute('data-cat') === key);
      card.hidden = !ok;
      if (ok) shown += 1;
    });
    var label = key === 'all' ? '전체 공구' : (key === 'pick' ? '입문자 추천' : (catMap[key] ? catMap[key].label : '공구'));
    if (cardsTitle) cardsTitle.textContent = label;
    if (cardsCount) cardsCount.textContent = shown + '종';
    $$('.chip', $('#catChips')).forEach(function (chip) {
      var on = chip.getAttribute('data-cat') === key;
      chip.classList.toggle('is-active', on);
      chip.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  $$('.chip', $('#catChips')).forEach(function (chip) {
    chip.addEventListener('click', function () {
      applyFilter(chip.getAttribute('data-cat'));
    });
  });

  /* ── 공구함 저장 ───────────────────────────────── */
  function loadBox() {
    var raw = null;
    try { raw = localStorage.getItem(STORE_KEY); } catch (e) { raw = null; }
    if (!raw) return [];
    var parsed;
    try { parsed = JSON.parse(raw); } catch (e) { return []; }
    if (!Array.isArray(parsed)) return [];
    var out = [];
    parsed.forEach(function (item) {
      if (typeof item === 'string') {
        if (toolMap[item]) out.push({ id: item, done: false });
      } else if (item && toolMap[item.id]) {
        out.push({ id: item.id, done: item.done === true });
      }
    });
    return out;
  }

  var box = loadBox();

  function saveBox() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(box)); } catch (e) { /* 저장 불가(사생활 모드) */ }
  }

  function inBox(id) {
    return box.some(function (it) { return it.id === id; });
  }

  function toggleBox(id) {
    var idx = -1;
    for (var i = 0; i < box.length; i += 1) { if (box[i].id === id) { idx = i; break; } }
    var added;
    if (idx > -1) { box.splice(idx, 1); added = false; }
    else { box.push({ id: id, done: false }); added = true; }
    saveBox();
    syncBoxUI();
    var tool = toolMap[id];
    toast((added ? '🧰 공구함에 담았어요 · ' : '공구함에서 뺐어요 · ') + (tool ? tool.name : ''));
    return added;
  }

  function syncBoxUI() {
    $$('.card .btn--add').forEach(function (btn) {
      var id = btn.closest('.card').getAttribute('data-id');
      var on = inBox(id);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.innerHTML = on ? '✓ 공구함에 담김' : '🧰 공구함에 담기';
    });

    var mini = $('#miniToolbox');
    var miniCount = $('#miniCount');
    if (miniCount) miniCount.textContent = String(box.length);
    if (mini) mini.classList.toggle('is-on', box.length > 0);

    renderBoxList();
  }

  var tbList = $('#tbList');
  var tbCount = $('#tbCount');
  var tbBar = $('#tbBar');
  var tbProgressText = $('#tbProgressText');
  var tbCopy = $('#tbCopy');
  var tbCopyLinks = $('#tbCopyLinks');
  var tbClear = $('#tbClear');

  function renderBoxList() {
    if (!tbList) return;
    var done = box.filter(function (it) { return it.done; }).length;

    if (tbCount) tbCount.textContent = box.length + '개';
    if (tbBar) tbBar.style.width = box.length ? Math.round((done / box.length) * 100) + '%' : '0%';
    if (tbProgressText) {
      if (!box.length) tbProgressText.textContent = '아직 담은 공구가 없어요. 공구함 탭에서 필요한 공구를 담아 보세요.';
      else if (done === box.length) tbProgressText.textContent = box.length + '개 모두 준비 완료! 출동 준비 끝났습니다.';
      else tbProgressText.textContent = box.length + '개 중 ' + done + '개 준비 완료';
    }

    if (!box.length) {
      tbList.innerHTML = '<li class="tb-empty">담은 공구가 여기에 모입니다. 전동·기본공구부터 하나씩 담아 보세요.</li>';
    } else {
      tbList.innerHTML = box.map(function (it) {
        var t = toolMap[it.id];
        var cat = catMap[t.cat];
        return '<li class="tb-item' + (it.done ? ' is-done' : '') + '" data-id="' + esc(t.id) + '">' +
          '<label>' +
            '<input type="checkbox" data-tb-check="' + esc(t.id) + '"' + (it.done ? ' checked' : '') + '>' +
            '<span class="tb-item__name">' + esc(t.name) + '</span>' +
            '<span class="tb-item__cat">' + esc(cat ? cat.short : '') + '</span>' +
          '</label>' +
          '<button type="button" class="tb-item__del" data-tb-del="' + esc(t.id) + '" aria-label="' + esc(t.name) + ' 빼기">✕</button>' +
        '</li>';
      }).join('');
    }

    var empty = box.length === 0;
    [tbCopy, tbCopyLinks, tbClear].forEach(function (b) { if (b) b.disabled = empty; });
  }

  if (tbList) {
    tbList.addEventListener('change', function (e) {
      var cb = e.target.closest('[data-tb-check]');
      if (!cb) return;
      var id = cb.getAttribute('data-tb-check');
      box.forEach(function (it) { if (it.id === id) it.done = cb.checked; });
      saveBox();
      renderBoxList();
    });

    tbList.addEventListener('click', function (e) {
      var del = e.target.closest('[data-tb-del]');
      if (!del) return;
      var id = del.getAttribute('data-tb-del');
      box = box.filter(function (it) { return it.id !== id; });
      saveBox();
      syncBoxUI();
    });
  }

  function boxText(withLinks) {
    var d = new Date();
    var stamp = d.getFullYear() + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + String(d.getDate()).padStart(2, '0');
    var lines = ['🧰 케어툴박스 · 현장 공구함 (' + stamp + ')', ''];
    box.forEach(function (it) {
      var t = toolMap[it.id];
      lines.push((it.done ? '✅ ' : '☐ ') + t.name);
      if (withLinks) lines.push('   ' + coupangUrl(t.kw));
    });
    var done = box.filter(function (it) { return it.done; }).length;
    lines.push('');
    lines.push('총 ' + box.length + '개 · 준비 ' + done + '개');
    return lines.join('\n');
  }

  function onCopyBox(withLinks) {
    if (!box.length) { toast('담은 공구가 없어요.'); return; }
    copyText(boxText(withLinks)).then(function (ok) {
      toast(ok ? '복사했어요. 카톡·메모장에 붙여넣으세요.' : '복사가 막혔어요. 길게 눌러 직접 복사해 주세요.');
    });
  }

  if (tbCopy) tbCopy.addEventListener('click', function () { onCopyBox(false); });
  if (tbCopyLinks) tbCopyLinks.addEventListener('click', function () { onCopyBox(true); });
  if (tbClear) {
    tbClear.addEventListener('click', function () {
      if (!box.length) return;
      openModal(
        '<h2 id="modalTitle">공구함을 비울까요?</h2>' +
        '<p class="modal__sub">담아 둔 ' + box.length + '개 목록이 이 브라우저에서 사라집니다. 체크한 준비 상태도 함께 지워져요.</p>' +
        '<button type="button" class="btn-primary" data-clear-confirm="1">비우기</button>' +
        '<button type="button" class="btn-secondary" data-close="1">그대로 두기</button>'
      );
    });
  }

  if (modalEl) {
    modalEl.addEventListener('click', function (e) {
      if (!e.target.closest('[data-clear-confirm]')) return;
      box = [];
      saveBox();
      syncBoxUI();
      closeModal();
      toast('공구함을 비웠어요.');
    });
  }

  /* ── 쿠팡 최저가 ───────────────────────────────── */
  var apiCache = {};
  var activeSearch = null;

  function fetchProducts(keyword) {
    if (apiCache[keyword]) return Promise.resolve(apiCache[keyword]);

    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, 9000);
    var url = '/api/search?keyword=' + encodeURIComponent(keyword) + '&limit=10&subId=' + SUBID;

    return fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (json) {
        clearTimeout(timer);
        if (json && json.ok && Array.isArray(json.products) && json.products.length) {
          var live = { mode: 'live', products: json.products };
          apiCache[keyword] = live;
          return live;
        }
        if (json && json.mode === 'error' && json.message) {
          return { mode: 'error', message: String(json.message) };
        }
        return { mode: 'demo' };
      })
      .catch(function (err) {
        clearTimeout(timer);
        if (err && err.name === 'AbortError') return { mode: 'timeout' };
        return { mode: 'demo' };
      });
  }

  function productRows(products) {
    var minPrice = Infinity;
    products.forEach(function (p) {
      if (p.price > 0 && p.price < minPrice) minPrice = p.price;
    });

    return products.map(function (p) {
      var link = tagUrl(p.url) || coupangUrl(p.name);
      var thumb = safeUrl(p.image);
      var badges = '';
      if (p.price === minPrice && products.length > 1) badges += '<span class="badge badge--lowest">최저가</span>';
      if (p.isRocket) badges += '<span class="badge badge--rocket">로켓배송</span>';
      else if (p.isFreeShipping) badges += '<span class="badge badge--free">무료배송</span>';

      return '<a class="result" href="' + esc(link) + '" target="_blank" rel="noopener noreferrer nofollow sponsored">' +
        (thumb
          ? '<img class="result__thumb" src="' + esc(thumb) + '" alt="" loading="lazy" referrerpolicy="no-referrer">'
          : '<span class="result__thumb" aria-hidden="true" style="display:grid;place-items:center;font-size:22px">🧰</span>') +
        '<div class="result__body">' +
          '<p class="result__name">' + esc(p.name) + '</p>' +
          '<div class="result__bottom">' +
            '<span class="result__price">' + won(p.price) + '<small>원</small></span>' +
            badges +
            '<span class="result__link">보기 ↗</span>' +
          '</div>' +
        '</div>' +
      '</a>';
    }).join('');
  }

  function relatedTools(tool, n) {
    return CATALOG.tools.filter(function (t) { return t.cat === tool.cat && t.id !== tool.id; }).slice(0, n || 3);
  }

  function openPrice(tool) {
    var kw = tool.kw;
    openModal(
      '<h2 id="modalTitle">' + esc(tool.name) + '</h2>' +
      '<p class="modal__sub"><b>' + esc(kw) + '</b> 검색 결과를 쿠팡 최저가순으로 최대 10건 보여드립니다. 가격·재고는 실시간으로 바뀝니다.</p>' +
      '<div class="results" id="modalResults"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div>' +
      '<p class="modal__foot">이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.</p>'
    );

    var token = modalToken;

    fetchProducts(kw).then(function (res) {
      if (token !== modalToken) return;
      var slot = $('#modalResults');
      if (!slot) return;

      if (res.mode === 'live') {
        var list = res.products.slice().sort(function (a, b) { return a.price - b.price; });
        slot.innerHTML = productRows(list);
        return;
      }

      if (res.mode === 'timeout') {
        slot.innerHTML = demoBlock(tool, '응답이 늦어지고 있어요. 잠시 뒤 다시 시도하거나 쿠팡에서 바로 확인해 주세요.');
        return;
      }

      if (res.mode === 'error') {
        slot.innerHTML = demoBlock(tool, esc(res.message || '쿠팡 연결에 문제가 생겼어요.'));
        return;
      }

      slot.innerHTML = demoBlock(tool, '실시간 가격 연동을 준비 중이에요. 지금은 쿠팡 검색에서 최저가를 바로 확인하실 수 있습니다.');
    });
  }

  function demoBlock(tool, reason) {
    var related = relatedTools(tool, 3).map(function (t) {
      return '<button type="button" data-price-id="' + esc(t.id) + '">' + esc(t.name) + '</button>';
    }).join('');

    return '<div class="empty empty--plain">' +
        '<span class="empty__icon" aria-hidden="true">🛒</span>' +
        '<p class="empty__title">' + esc(tool.name) + ' 최저가 확인</p>' +
        '<p class="empty__text">' + reason + '</p>' +
        '<a class="btn-coupang" href="' + esc(coupangUrl(tool.kw)) + '" target="_blank" rel="noopener noreferrer nofollow sponsored">쿠팡에서 ‘' + esc(tool.kw) + '’ 보기 ↗</a>' +
      '</div>' +
      (related ? '<div class="modal__related"><p>같은 카테고리 공구</p><div class="related-chips">' + related + '</div></div>' : '') +
      '<p class="modal__foot">쿠팡 파트너스 API 키를 연결하면 이 창에서 최저가 10건이 바로 표시됩니다.</p>';
  }

  /* ── 공구함 탭 카드 액션 ───────────────────────── */
  if (cardsWrap) {
    cardsWrap.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-act]');
      if (!btn) return;
      var card = btn.closest('.card');
      if (!card) return;
      var id = card.getAttribute('data-id');
      var tool = toolMap[id];
      if (!tool) return;
      if (btn.getAttribute('data-act') === 'add') toggleBox(id);
      else openPrice(tool);
    });
  }

  /* ── 검색 탭 ──────────────────────────────────── */
  var searchForm = $('#searchForm');
  var qInput = $('#q');
  var resultsEl = $('#results');
  var resultMeta = $('#resultMeta');
  var filtersEl = $('#filters');
  var rocketOnly = $('#rocketOnly');
  var sortBy = $('#sortBy');
  var suggestions = $('#suggestions');
  var searchState = { keyword: '', mode: 'idle', products: [] };

  function currentList() {
    var list = searchState.products.slice();
    if (rocketOnly && rocketOnly.checked) list = list.filter(function (p) { return p.isRocket; });
    var mode = sortBy ? sortBy.value : 'price-asc';
    if (mode === 'price-desc') list.sort(function (a, b) { return b.price - a.price; });
    else if (mode === 'rocket-first') list.sort(function (a, b) { return (b.isRocket ? 1 : 0) - (a.isRocket ? 1 : 0) || a.price - b.price; });
    else list.sort(function (a, b) { return a.price - b.price; });
    return list;
  }

  function paintResults() {
    if (!resultsEl) return;
    if (searchState.mode !== 'live') return;

    var list = currentList();
    if (!list.length) {
      resultsEl.innerHTML = '<div class="empty"><span class="empty__icon" aria-hidden="true">🧴</span>' +
        '<p class="empty__title">조건에 맞는 상품이 없어요</p>' +
        '<p class="empty__text">‘로켓배송만’을 끄거나 다른 검색어로 찾아보세요.</p></div>';
      if (resultMeta) resultMeta.innerHTML = '<b>' + esc(searchState.keyword) + '</b><span class="dot">·</span>0건';
      return;
    }

    resultsEl.innerHTML = productRows(list) +
      '<p class="result-note">표시 가격은 쿠팡 기준이며 실시간으로 변동됩니다. 이 페이지는 쿠팡 파트너스 활동의 일환으로 수수료를 받을 수 있습니다.</p>';

    if (resultMeta) {
      resultMeta.innerHTML = '<b>' + esc(searchState.keyword) + '</b>' +
        '<span class="dot">·</span>' + list.length + '건' +
        '<span class="dot">·</span>' + (sortBy ? sortBy.options[sortBy.selectedIndex].textContent : '최저가순') +
        '<span class="badge badge--rocket">실시간</span>';
    }
  }

  function runSearch(keyword) {
    var kw = String(keyword || '').trim();
    if (!kw) { if (qInput) qInput.focus(); return; }
    if (qInput) qInput.value = kw;
    if (suggestions) { suggestions.hidden = true; suggestions.innerHTML = ''; }
    if (filtersEl) filtersEl.hidden = false;

    searchState = { keyword: kw, mode: 'loading', products: [] };

    if (resultMeta) {
      resultMeta.hidden = false;
      resultMeta.innerHTML = '<b>' + esc(kw) + '</b><span class="dot">·</span>최저가를 찾는 중…';
    }
    if (resultsEl) {
      resultsEl.innerHTML = '<div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div>';
    }

    if (resultMeta && resultMeta.scrollIntoView) {
      try { resultMeta.scrollIntoView({ block: 'start' }); } catch (e) { resultMeta.scrollIntoView(); }
    }

    var reqId = (activeSearch = (activeSearch || 0) + 1);

    fetchProducts(kw).then(function (res) {
      if (reqId !== activeSearch) return;
      searchState.mode = res.mode;
      searchState.products = res.products || [];

      if (res.mode === 'live') { paintResults(); return; }

      var reason = res.mode === 'timeout'
        ? '응답이 늦어지고 있어요. 잠시 뒤 다시 검색하거나 쿠팡에서 바로 확인해 주세요.'
        : (res.mode === 'error'
          ? esc(res.message || '쿠팡 연결에 문제가 생겼어요.')
          : '실시간 가격 연동을 준비 중이에요. 지금은 쿠팡 검색에서 최저가를 바로 확인하실 수 있습니다.');

      if (resultMeta) resultMeta.innerHTML = '<b>' + esc(kw) + '</b><span class="dot">·</span>쿠팡에서 확인';
      if (resultsEl) {
        resultsEl.innerHTML = '<div class="empty">' +
          '<span class="empty__icon" aria-hidden="true">🛒</span>' +
          '<p class="empty__title">‘' + esc(kw) + '’ 최저가를 바로 확인하세요</p>' +
          '<p class="empty__text">' + reason + '</p>' +
          '<a class="btn-coupang" href="' + esc(coupangUrl(kw)) + '" target="_blank" rel="noopener noreferrer nofollow sponsored">쿠팡에서 ‘' + esc(kw) + '’ 보기 ↗</a>' +
        '</div>';
      }
    });
  }

  if (searchForm) {
    searchForm.addEventListener('submit', function (e) {
      e.preventDefault();
      runSearch(qInput ? qInput.value : '');
    });
  }

  $$('#quickChips button').forEach(function (b) {
    b.addEventListener('click', function () { runSearch(b.getAttribute('data-q')); });
  });

  if (qInput && suggestions) {
    qInput.addEventListener('input', function () {
      var v = qInput.value.trim().toLowerCase().replace(/\s+/g, '');
      if (v.length < 1) { suggestions.hidden = true; suggestions.innerHTML = ''; return; }
      var hits = CATALOG.tools.filter(function (t) {
        var hay = (t.name + ' ' + t.kw + ' ' + catMap[t.cat].label).toLowerCase().replace(/\s+/g, '');
        return hay.indexOf(v) > -1;
      }).slice(0, 4);
      if (!hits.length) { suggestions.hidden = true; suggestions.innerHTML = ''; return; }
      suggestions.innerHTML = hits.map(function (t) {
        return '<button type="button" data-suggest="' + esc(t.id) + '">📌 ' + esc(t.name) + '</button>';
      }).join('');
      suggestions.hidden = false;
    });

    suggestions.addEventListener('click', function (e) {
      var b = e.target.closest('[data-suggest]');
      if (!b) return;
      var t = toolMap[b.getAttribute('data-suggest')];
      if (t) runSearch(t.kw);
    });
  }

  if (rocketOnly) rocketOnly.addEventListener('change', paintResults);
  if (sortBy) sortBy.addEventListener('change', paintResults);

  /* ── 내 공구함 바로가기 ────────────────────────── */
  var mini = $('#miniToolbox');
  if (mini) {
    mini.addEventListener('click', function () {
      switchTab('search');
      var target = $('#myToolbox');
      if (target) {
        setTimeout(function () {
          try { target.scrollIntoView({ block: 'start' }); } catch (e) { target.scrollIntoView(); }
        }, 60);
      }
    });
  }

  /* ── 초기화 ───────────────────────────────────── */
  if (cardsCount) cardsCount.textContent = allCards.length + '종';
  if (suggestions) suggestions.hidden = true;
  syncBoxUI();

  if (location.hash === '#search') switchTab('search', { hash: false });
  else if (location.hash === '#order') switchTab('order', { hash: false });

  window.addEventListener('hashchange', function () {
    if (location.hash === '#search') switchTab('search', { hash: false });
    else if (location.hash === '#order') switchTab('order', { hash: false });
    else if (location.hash === '' || location.hash === '#tools') switchTab('tools', { hash: false });
  });
})();
