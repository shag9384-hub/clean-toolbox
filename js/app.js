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

  /* ── 오더 폼 ──────────────────────────────────── */
  var REGIONS = {
    '서울특별시': ['종로구', '중구', '용산구', '성동구', '광진구', '동대문구', '중랑구', '성북구', '강북구', '도봉구', '노원구', '은평구', '서대문구', '마포구', '양천구', '강서구', '구로구', '금천구', '영등포구', '동작구', '관악구', '서초구', '강남구', '송파구', '강동구'],
    '부산광역시': ['중구', '서구', '동구', '영도구', '부산진구', '동래구', '남구', '북구', '해운대구', '사하구', '금정구', '강서구', '연제구', '수영구', '사상구', '기장군'],
    '대구광역시': ['중구', '동구', '서구', '남구', '북구', '수성구', '달서구', '달성군', '군위군'],
    '인천광역시': ['중구', '동구', '미추홀구', '연수구', '남동구', '부평구', '계양구', '서구', '강화군', '옹진군'],
    '광주광역시': ['동구', '서구', '남구', '북구', '광산구'],
    '대전광역시': ['동구', '중구', '서구', '유성구', '대덕구'],
    '울산광역시': ['중구', '남구', '동구', '북구', '울주군'],
    '세종특별자치시': ['세종시'],
    '경기도': ['수원시', '성남시', '고양시', '용인시', '부천시', '안산시', '안양시', '남양주시', '화성시', '평택시', '의정부시', '시흥시', '파주시', '광명시', '김포시', '군포시', '광주시', '이천시', '양주시', '오산시', '구리시', '안성시', '포천시', '의왕시', '하남시', '여주시', '양평군', '동두천시', '과천시', '가평군', '연천군'],
    '강원특별자치도': ['춘천시', '원주시', '강릉시', '동해시', '태백시', '속초시', '삼척시', '홍천군', '횡성군', '영월군', '평창군', '정선군', '철원군', '화천군', '양구군', '인제군', '고성군', '양양군'],
    '충청북도': ['청주시', '충주시', '제천시', '보은군', '옥천군', '영동군', '증평군', '진천군', '괴산군', '음성군', '단양군'],
    '충청남도': ['천안시', '공주시', '보령시', '아산시', '서산시', '논산시', '계룡시', '당진시', '금산군', '부여군', '서천군', '청양군', '홍성군', '예산군', '태안군'],
    '전북특별자치도': ['전주시', '군산시', '익산시', '정읍시', '남원시', '김제시', '완주군', '진안군', '무주군', '장수군', '임실군', '순창군', '고창군', '부안군'],
    '전라남도': ['목포시', '여수시', '순천시', '나주시', '광양시', '담양군', '곡성군', '구례군', '고흥군', '보성군', '화순군', '장흥군', '강진군', '해남군', '영암군', '무안군', '함평군', '영광군', '장성군', '완도군', '진도군', '신안군'],
    '경상북도': ['포항시', '경주시', '김천시', '안동시', '구미시', '영주시', '영천시', '상주시', '문경시', '경산시', '의성군', '청송군', '영양군', '영덕군', '청도군', '고령군', '성주군', '칠곡군', '예천군', '봉화군', '울진군', '울릉군'],
    '경상남도': ['창원시', '진주시', '통영시', '사천시', '김해시', '밀양시', '거제시', '양산시', '의령군', '함안군', '창녕군', '고성군', '남해군', '하동군', '산청군', '함양군', '거창군', '합천군'],
    '제주특별자치도': ['제주시', '서귀포시']
  };

  var sidoSel = $('#regionSido');
  var sigunguSel = $('#regionSigungu');
  var deviceSel = $('#device');
  var serviceSel = $('#service');
  var phoneInput = $('#phone');
  var memoInput = $('#memo');
  var memoCount = $('#memoCount');
  var agreeInput = $('#agree');
  var orderForm = $('#orderForm');
  var formFoot = $('#formFoot');

  if (sidoSel) {
    Object.keys(REGIONS).forEach(function (sido) {
      var opt = document.createElement('option');
      opt.value = sido;
      opt.textContent = sido;
      sidoSel.appendChild(opt);
    });

    sidoSel.addEventListener('change', function () {
      var list = REGIONS[sidoSel.value] || [];
      sigunguSel.innerHTML = '<option value="">' + (list.length ? '선택' : '시·도를 먼저 선택') + '</option>';
      list.forEach(function (g) {
        var opt = document.createElement('option');
        opt.value = g;
        opt.textContent = g;
        sigunguSel.appendChild(opt);
      });
      sigunguSel.disabled = !list.length;
      clearFieldError(sidoSel);
    });
  }

  if (memoInput && memoCount) {
    memoInput.addEventListener('input', function () {
      memoCount.textContent = String(memoInput.value.length);
    });
  }

  if (formFoot && ORDER_API_URL) {
    formFoot.textContent = '입력하신 정보는 오더 매칭 목적으로만 사용됩니다.';
    var notice = $('#formNotice');
    if (notice) notice.hidden = true;
  }

  function fieldOf(el) { return el ? el.closest('.field') : null; }
  function markError(el) { var f = fieldOf(el); if (f) f.classList.add('is-error'); }
  function clearFieldError(el) { var f = fieldOf(el); if (f) f.classList.remove('is-error'); }

  [sidoSel, sigunguSel, deviceSel, serviceSel, phoneInput].forEach(function (el) {
    if (!el) return;
    el.addEventListener('change', function () { clearFieldError(el); });
    el.addEventListener('input', function () { clearFieldError(el); });
  });

  function phoneOk(v) {
    var digits = String(v || '').replace(/[^0-9]/g, '');
    return /^0\d{8,10}$/.test(digits);
  }

  function orderPayload() {
    return {
      sido: sidoSel ? sidoSel.value : '',
      sigungu: sigunguSel ? sigunguSel.value : '',
      device: deviceSel ? deviceSel.value : '',
      service: serviceSel ? serviceSel.value : '',
      memo: memoInput ? memoInput.value.trim() : '',
      phone: phoneInput ? phoneInput.value.trim() : '',
      source: 'clean-toolbox',
      createdAt: new Date().toISOString()
    };
  }

  function orderText(payload) {
    return [
      '[케어툴박스 세척·수리 상담]',
      '지역: ' + payload.sido + ' ' + payload.sigungu,
      '기기: ' + payload.device,
      '희망 서비스: ' + payload.service,
      payload.memo ? '증상: ' + payload.memo : '증상: (메모 없음)',
      '연락처: ' + payload.phone
    ].join('\n');
  }

  if (orderForm) {
    orderForm.addEventListener('submit', function (e) {
      e.preventDefault();

      var firstBad = null;
      if (!sidoSel.value) { markError(sidoSel); firstBad = firstBad || sidoSel; }
      if (!sigunguSel.value) { markError(sigunguSel); firstBad = firstBad || sigunguSel; }
      if (!deviceSel.value) { markError(deviceSel); firstBad = firstBad || deviceSel; }
      if (!serviceSel.value) { markError(serviceSel); firstBad = firstBad || serviceSel; }
      if (!phoneOk(phoneInput.value)) { markError(phoneInput); firstBad = firstBad || phoneInput; }
      if (!agreeInput.checked) {
        toast('연락처 수집·이용 동의에 체크해 주세요.');
        if (!firstBad) firstBad = agreeInput;
      }

      if (firstBad) {
        try { firstBad.focus({ preventScroll: false }); } catch (err) { firstBad.focus(); }
        if (!sidoSel.value || !sigunguSel.value || !deviceSel.value || !serviceSel.value || !phoneOk(phoneInput.value)) {
          toast('표시된 항목을 확인해 주세요.');
        }
        return;
      }

      var payload = orderPayload();

      if (!ORDER_API_URL) {
        openModal(
          '<h2 id="modalTitle">오더 매칭은 곧 열립니다</h2>' +
          '<p class="modal__sub">지금은 사전 안내 단계라 <b>입력하신 내용은 어디에도 전송·저장되지 않았습니다.</b> 바로 상담이 필요하면 아래 내용을 복사해 DM으로 보내 주세요.</p>' +
          '<div class="modal__notice">' + esc(payload.sido + ' ' + payload.sigungu + ' · ' + payload.device + ' · ' + payload.service) + '</div>' +
          '<button type="button" class="btn-primary" data-copy="1" data-copy-text="' + escAttr(orderText(payload)) + '"><span>문의 내용 복사하기</span></button>' +
          '<a class="btn-secondary" href="https://www.daangn.com/kr/local-profile/%ED%95%9C%EC%8A%A4%ED%99%88%EC%BC%80%EC%96%B4-1vm4bhryn8nq/" target="_blank" rel="noopener noreferrer nofollow">당근에서 한스홈케어 문의 ↗</a>' +
          '<a class="btn-secondary" href="https://www.threads.com/@hans_homecare_" target="_blank" rel="noopener noreferrer nofollow">스레드 @hans_homecare_ 로 보내기 ↗</a>' +
          '<div class="modal__related"><p>참고</p>' +
            '<ul class="modal__list" style="margin-top:6px">' +
              '<li><b>인천</b> 한스홈케어에서 바로 방문 가능 (평일 09:00–18:00)</li>' +
              '<li><b>그 외 지역</b> 정식 오픈 때 가까운 파트너 기사님과 매칭</li>' +
            '</ul>' +
          '</div>' +
          '<p class="modal__foot">정식 오픈하면 이 화면에서 접수 즉시 가까운 기사님께 전달됩니다.</p>'
        );
        return;
      }

      // 엔드포인트가 연결된 경우 (구글 시트 웹앱 / Supabase)
      var submitBtn = orderForm.querySelector('.btn-order');
      if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = '접수 중…'; }

      fetch(ORDER_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json().catch(function () { return {}; }); })
        .then(function (json) {
          if (json && json.ok === false) throw new Error(json.message || '접수 실패');
          orderForm.reset();
          if (memoCount) memoCount.textContent = '0';
          sigunguSel.disabled = true;
          sigunguSel.innerHTML = '<option value="">시·도를 먼저 선택</option>';
          openModal(
            '<h2 id="modalTitle">접수되었습니다</h2>' +
            '<p class="modal__sub">확인 후 가까운 기사님을 매칭해 연락드릴게요. 영업시간 내 순차 안내됩니다.</p>' +
            '<button type="button" class="btn-primary" data-close="1">확인</button>'
          );
        })
        .catch(function () {
          openModal(
            '<h2 id="modalTitle">접수가 되지 않았어요</h2>' +
            '<p class="modal__sub">잠시 뒤 다시 시도해 주세요. 급하시면 아래로 바로 문의하실 수 있습니다.</p>' +
            '<a class="btn-primary" href="https://www.threads.com/@hans_homecare_" target="_blank" rel="noopener noreferrer nofollow">스레드로 문의하기 ↗</a>' +
            '<button type="button" class="btn-secondary" data-close="1">닫기</button>'
          );
        })
        .then(function () {
          if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = '사전 접수 신청하기'; }
        });
    });
  }

  var partnerBtn = $('#partnerBtn');
  if (partnerBtn) {
    partnerBtn.addEventListener('click', function () {
      openModal(
        '<h2 id="modalTitle">전국 파트너 기사님 합류</h2>' +
        '<p class="modal__sub">오더가 열리면 지역 기준으로 가까운 기사님께 먼저 알림이 갑니다. 지금은 명단을 미리 받아 두는 단계예요.</p>' +
        '<ul class="modal__list">' +
          '<li><b>자격</b> 에어컨·세탁기 분해 청소 또는 수리 경력 보유</li>' +
          '<li><b>지역</b> 전국 · 활동 가능 시·군·구 등록</li>' +
          '<li><b>진행</b> 오더 알림 → 수락 → 방문 견적 → 작업 완료</li>' +
          '<li><b>정산</b> 오픈 시점에 별도 안내</li>' +
        '</ul>' +
        '<a class="btn-primary" href="https://www.threads.com/@hans_homecare_" target="_blank" rel="noopener noreferrer nofollow">스레드 DM으로 합류 문의 ↗</a>' +
        '<a class="btn-secondary" href="https://link.inpock.co.kr/hak" target="_blank" rel="noopener noreferrer nofollow">문의 링크 모음 열기 ↗</a>' +
        '<p class="modal__foot">문의 시 활동 지역과 경력 기간을 함께 적어 주시면 매칭 준비에 도움이 됩니다.</p>'
      );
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
