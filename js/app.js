(function (global) {
  'use strict';

  var Cutlist = global.Cutlist;
  var Service = Cutlist.Service;
  var Render = Cutlist.Render;
  var store = new Cutlist.IdeaStore();

  var state = {
    phase: 'loading',
    errorMessage: '',
    ideas: [],
    filters: {
      category: 'all',
      status: 'all',
      q: '',
      sort: 'newest'
    },
    noticeTimer: null
  };

  function collectDom() {
    return {
      navbar: document.getElementById('main-navbar'),

      searchForm: document.getElementById('search-form'),
      searchInput: document.getElementById('search-input'),
      searchClear: document.getElementById('search-clear'),

      categoryFilterBtns: document.querySelectorAll('[data-filter-category]'),
      categoryCountEls: {
        all: document.querySelector('[data-count-category="all"]'),
        '3d': document.querySelector('[data-count-category="3d"]'),
        'motion-graphic': document.querySelector('[data-count-category="motion-graphic"]'),
        'video-edit': document.querySelector('[data-count-category="video-edit"]')
      },

      statusSelect: document.getElementById('status-select'),
      sortSelect: document.getElementById('sort-select'),
      ideaList: document.getElementById('idea-list'),

      undoBar: document.getElementById('undo-bar'),
      undoMessage: document.getElementById('undo-message'),
      btnUndoDismiss: document.getElementById('btn-undo-dismiss')
    };
  }

  var dom = collectDom();

  function readFiltersFromUrl() {
    try {
      var params = new URLSearchParams(global.location.search);
      var cat = params.get('category');
      var st = params.get('status');
      var q = params.get('q');
      var sort = params.get('sort');

      if (cat && (cat === 'all' || Service.CATEGORIES.indexOf(cat) !== -1)) {
        state.filters.category = cat;
      }
      if (st && (st === 'all' || Service.STATUSES.indexOf(st) !== -1)) {
        state.filters.status = st;
      }
      if (typeof q === 'string') {
        state.filters.q = q.slice(0, 100);
      }
      if (sort && Service.SORTS.indexOf(sort) !== -1) {
        state.filters.sort = sort;
      }
    } catch (_) {
      // Ignore malformed URLs
    }
  }

  function syncFiltersToUrl() {
    if (!global.history || typeof global.history.replaceState !== 'function') return;
    try {
      var params = new URLSearchParams();
      if (state.filters.category !== 'all') params.set('category', state.filters.category);
      if (state.filters.status !== 'all') params.set('status', state.filters.status);
      if (state.filters.q) params.set('q', state.filters.q);
      if (state.filters.sort !== 'newest') params.set('sort', state.filters.sort);

      var qs = params.toString();
      var nextUrl = global.location.pathname + (qs ? '?' + qs : '') + global.location.hash;
      global.history.replaceState(null, '', nextUrl);
    } catch (_) {
      // file:// protocol may restrict replaceState
    }
  }

  function renderAll() {
    var summary = Service.computeSummary(state.ideas);
    var filteredIdeas = Service.queryIdeas(state.ideas, state.filters);
    Render.renderCategoryCountsAndFilters(dom, state.ideas, state.filters);
    Render.renderList(
      dom,
      {
        phase: state.phase,
        errorMessage: state.errorMessage,
        summary: summary,
        filteredIdeas: filteredIdeas,
        filters: state.filters
      },
      Service
    );
  }

  function showNotice(message, options) {
    var opts = options || {};
    if (state.noticeTimer) {
      clearTimeout(state.noticeTimer);
      state.noticeTimer = null;
    }

    dom.undoMessage.textContent = message;
    if (opts.tone === 'error') {
      dom.undoBar.dataset.tone = 'error';
    } else {
      delete dom.undoBar.dataset.tone;
    }
    dom.undoBar.hidden = false;

    state.noticeTimer = setTimeout(hideNotice, opts.durationMs || 5000);
  }

  function hideNotice() {
    if (state.noticeTimer) {
      clearTimeout(state.noticeTimer);
      state.noticeTimer = null;
    }
    dom.undoBar.hidden = true;
  }

  function resetAllFilters() {
    state.filters.category = 'all';
    state.filters.status = 'all';
    state.filters.q = '';
    syncFiltersToUrl();
    renderAll();
  }

  async function loadData() {
    state.phase = 'loading';
    state.errorMessage = '';
    renderAll();

    try {
      var list = await store.init();
      state.ideas = list;
      state.phase = 'ready';
      renderAll();
    } catch (err) {
      state.phase = 'error';
      state.errorMessage = err && err.message ? err.message : 'Gagal mengakses database Supabase.';
      renderAll();
    }
  }

  async function handleToggleStatus(id) {
    var idx = state.ideas.findIndex(function (item) {
      return item.id === id;
    });
    if (idx === -1) return;

    var previous = state.ideas[idx];
    var optimistic = Service.toggleIdeaStatus(previous);

    state.ideas[idx] = optimistic;
    renderAll();

    try {
      var persisted = await store.updateStatus(optimistic.id, optimistic.status, optimistic.completedAt);
      state.ideas[idx] = persisted;
      renderAll();
    } catch (err) {
      state.ideas[idx] = previous;
      renderAll();
      showNotice(
        err && err.message ? err.message : 'Status gagal disimpan ke Supabase. Coba lagi.',
        { tone: 'error' }
      );
    }
  }

  function fallbackCopyText(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (_) {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }

  async function handleCopyIdea(id, buttonEl) {
    var idea = state.ideas.find(function (item) {
      return item.id === id;
    });
    if (!idea) return;

    var textToCopy = (idea.fullIdea || '').trim();
    if (!textToCopy) {
      var catLabel = Service.CATEGORY_LABELS[idea.category] || idea.category;
      var lines = ['[' + catLabel + '] ' + idea.title];
      if (idea.hook) lines.push(idea.hook);
      textToCopy = lines.join('\n');
    }

    var copied = false;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(textToCopy);
        copied = true;
      } catch (_) {
        copied = fallbackCopyText(textToCopy);
      }
    } else {
      copied = fallbackCopyText(textToCopy);
    }

    if (!copied) {
      showNotice('Gagal menyalin ide ke clipboard.', { tone: 'error' });
      return;
    }

    if (buttonEl) {
      var labelSpan = buttonEl.querySelector('span');
      if (buttonEl._copyTimer) clearTimeout(buttonEl._copyTimer);
      buttonEl.classList.add('copied');
      if (labelSpan) labelSpan.textContent = 'Tersalin!';
      buttonEl._copyTimer = setTimeout(function () {
        buttonEl.classList.remove('copied');
        if (labelSpan) labelSpan.textContent = 'Copy Ide';
      }, 1800);
    }
  }

  function bindEvents() {
    // Search Bar
    dom.searchForm.addEventListener('submit', function (e) {
      e.preventDefault();
      state.filters.q = dom.searchInput.value;
      syncFiltersToUrl();
      renderAll();
    });

    dom.searchInput.addEventListener('input', function () {
      state.filters.q = dom.searchInput.value;
      syncFiltersToUrl();
      renderAll();
    });

    dom.searchClear.addEventListener('click', function () {
      state.filters.q = '';
      syncFiltersToUrl();
      renderAll();
      dom.searchInput.focus();
    });

    // Category Filter Pills
    for (var i = 0; i < dom.categoryFilterBtns.length; i += 1) {
      dom.categoryFilterBtns[i].addEventListener('click', function (e) {
        state.filters.category = e.currentTarget.dataset.filterCategory;
        syncFiltersToUrl();
        renderAll();
      });
    }

    // Status & Sort selects
    dom.statusSelect.addEventListener('change', function () {
      state.filters.status = dom.statusSelect.value;
      syncFiltersToUrl();
      renderAll();
    });

    dom.sortSelect.addEventListener('change', function () {
      state.filters.sort = dom.sortSelect.value;
      syncFiltersToUrl();
      renderAll();
    });

    // Delegated Card & Empty State Actions (Copy Ide + Tandai Selesai ONLY)
    dom.ideaList.addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-action]');
      if (!btn) return;

      var action = btn.dataset.action;
      var id = btn.dataset.id;

      if (action === 'toggle') {
        handleToggleStatus(id);
      } else if (action === 'copy') {
        handleCopyIdea(id, btn);
      } else if (action === 'reload') {
        loadData();
      } else if (action === 'reset-filters') {
        resetAllFilters();
      }
    });

    dom.btnUndoDismiss.addEventListener('click', hideNotice);

    // Smart auto-hide navbar: hide on scroll down, reveal on scroll up
    var lastScrollY = global.scrollY || 0;
    var scrollTicking = false;
    var SCROLL_DELTA = 8;
    var TOP_LOCK_Y = 72;

    function updateNavbarOnScroll() {
      scrollTicking = false;
      if (!dom.navbar) return;

      var currentY = Math.max(0, global.scrollY || 0);
      if (currentY <= TOP_LOCK_Y) {
        dom.navbar.classList.remove('navbar--hidden');
        lastScrollY = currentY;
        return;
      }

      var diff = currentY - lastScrollY;
      if (Math.abs(diff) < SCROLL_DELTA) return;

      if (diff > 0) {
        dom.navbar.classList.add('navbar--hidden');
      } else {
        dom.navbar.classList.remove('navbar--hidden');
      }
      lastScrollY = currentY;
    }

    global.addEventListener(
      'scroll',
      function () {
        if (!scrollTicking) {
          scrollTicking = true;
          global.requestAnimationFrame(updateNavbarOnScroll);
        }
      },
      { passive: true }
    );

    // Keyboard shortcut: / focuses Search bar
    document.addEventListener('keydown', function (e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      var tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable)) {
        return;
      }

      if (e.key === '/') {
        e.preventDefault();
        dom.searchInput.focus();
      }
    });
  }

  readFiltersFromUrl();
  bindEvents();
  loadData();
})(window);
