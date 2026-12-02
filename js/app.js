(function (global) {
  'use strict';

  var Cutlist = global.Cutlist;
  var Service = Cutlist.Service;
  var Render = Cutlist.Render;
  var store = new Cutlist.IdeaStore();

  var ADMIN_TOKEN_KEY = 'artyon_admin_token_v1';

  var state = {
    phase: 'loading',
    errorMessage: '',
    ideas: [],
    adminMode: false,
    adminToken: '',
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

      searchBarWrap: document.getElementById('search-bar-wrap'),
      searchForm: document.getElementById('search-form'),
      searchInput: document.getElementById('search-input'),
      searchClear: document.getElementById('search-clear'),

      viewIdeas: document.getElementById('view-ideas'),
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

      // Admin Dashboard
      viewAdmin: document.getElementById('view-admin'),
      adminStatsText: document.getElementById('admin-stats-text'),
      adminIdeaList: document.getElementById('admin-idea-list'),
      btnAdminAdd: document.getElementById('btn-admin-add'),
      btnAdminCode: document.getElementById('btn-admin-code'),
      btnAdminBack: document.getElementById('btn-admin-back'),
      btnAdminLogout: document.getElementById('btn-admin-logout'),

      // Auth Modal (Ctrl+X)
      authDialog: document.getElementById('admin-auth-dialog'),
      authForm: document.getElementById('admin-auth-form'),
      adminCodeInput: document.getElementById('admin-code-input'),
      adminAuthErr: document.getElementById('admin-auth-err'),
      btnCloseAuth: document.getElementById('btn-close-auth'),
      btnCancelAuth: document.getElementById('btn-cancel-auth'),
      btnSubmitAuth: document.getElementById('btn-submit-auth'),

      // Admin Create/Edit Idea Modal
      adminIdeaDialog: document.getElementById('admin-idea-dialog'),
      adminIdeaDialogTitle: document.getElementById('admin-idea-dialog-title'),
      adminIdeaForm: document.getElementById('admin-idea-form'),
      adminIdeaId: document.getElementById('admin-idea-id'),
      adminRawPasteWrap: document.getElementById('admin-raw-paste-wrap'),
      adminRawPaste: document.getElementById('admin-raw-paste'),
      adminIdeaTitle: document.getElementById('admin-idea-title'),
      adminIdeaTitleErr: document.getElementById('admin-idea-title-err'),
      adminIdeaCatErr: document.getElementById('admin-idea-cat-err'),
      adminIdeaStatus: document.getElementById('admin-idea-status'),
      adminIdeaHook: document.getElementById('admin-idea-hook'),
      adminIdeaFull: document.getElementById('admin-idea-full'),
      btnCloseAdminIdea: document.getElementById('btn-close-admin-idea'),
      btnCancelAdminIdea: document.getElementById('btn-cancel-admin-idea'),
      btnSaveAdminIdea: document.getElementById('btn-save-admin-idea'),

      // Admin Change Code Modal
      codeDialog: document.getElementById('admin-code-dialog'),
      codeForm: document.getElementById('admin-code-form'),
      adminNewCode: document.getElementById('admin-new-code'),
      adminNewCodeErr: document.getElementById('admin-new-code-err'),
      btnCloseCodeDialog: document.getElementById('btn-close-code-dialog'),
      btnCancelCodeDialog: document.getElementById('btn-cancel-code-dialog'),
      btnSaveNewCode: document.getElementById('btn-save-new-code'),

      undoBar: document.getElementById('undo-bar'),
      undoMessage: document.getElementById('undo-message'),
      btnUndoDismiss: document.getElementById('btn-undo-dismiss')
    };
  }

  var dom = collectDom();

  function safeGetSessionToken() {
    try {
      return global.sessionStorage.getItem(ADMIN_TOKEN_KEY) || '';
    } catch (_) {
      return '';
    }
  }

  function safeSetSessionToken(token) {
    try {
      if (token) global.sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
      else global.sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    } catch (_) {
      // Ignore storage restrictions
    }
  }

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

  function renderAdminList() {
    var summary = Service.computeSummary(state.ideas);
    dom.adminStatsText.textContent =
      summary.total + ' total ide · ' + summary.draft + ' belum selesai · ' + summary.done + ' sudah selesai';

    dom.adminIdeaList.textContent = '';

    if (state.ideas.length === 0) {
      var emptyLi = document.createElement('li');
      emptyLi.className = 'empty-box';
      var h = document.createElement('h3');
      h.textContent = 'Belum ada ide';
      var p = document.createElement('p');
      p.textContent = 'Klik tombol + Tambah Ide di atas untuk memasukkan ide konten baru.';
      emptyLi.appendChild(h);
      emptyLi.appendChild(p);
      dom.adminIdeaList.appendChild(emptyLi);
      return;
    }

    var fragment = document.createDocumentFragment();
    for (var i = 0; i < state.ideas.length; i += 1) {
      var idea = state.ideas[i];
      var li = document.createElement('li');
      li.className = 'admin-row';

      var info = document.createElement('div');
      info.className = 'admin-row__info';

      var chips = document.createElement('div');
      chips.className = 'ct__chips';
      var cats = Service.getIdeaCategories(idea);
      for (var c = 0; c < cats.length; c += 1) {
        var chip = document.createElement('span');
        chip.className = 'chip';
        chip.textContent = Service.CATEGORY_LABELS[cats[c]] || cats[c];
        chips.appendChild(chip);
      }

      var statusChip = document.createElement('span');
      statusChip.className = 'chip';
      statusChip.textContent = idea.status === 'done' ? 'Sudah selesai' : 'Belum selesai';
      chips.appendChild(statusChip);

      var titleDiv = document.createElement('div');
      titleDiv.className = 'admin-row__title';
      titleDiv.textContent = idea.title;

      info.appendChild(chips);
      info.appendChild(titleDiv);

      var actions = document.createElement('div');
      actions.className = 'admin-row__actions';

      var editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn-pill btn-pill--soft';
      editBtn.dataset.adminAction = 'edit';
      editBtn.dataset.id = idea.id;
      editBtn.textContent = 'Ubah';

      var delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-pill btn-pill--danger';
      delBtn.dataset.adminAction = 'delete';
      delBtn.dataset.id = idea.id;
      delBtn.textContent = 'Hapus';

      actions.appendChild(editBtn);
      actions.appendChild(delBtn);

      li.appendChild(info);
      li.appendChild(actions);
      fragment.appendChild(li);
    }

    dom.adminIdeaList.appendChild(fragment);
  }

  function renderAll() {
    var summary = Service.computeSummary(state.ideas);
    var filteredIdeas = Service.queryIdeas(state.ideas, state.filters);

    if (dom.searchBarWrap) dom.searchBarWrap.hidden = state.adminMode;
    dom.viewIdeas.hidden = state.adminMode;
    dom.viewAdmin.hidden = !state.adminMode;

    if (state.adminMode) {
      renderAdminList();
    } else {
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

  /* -------- Admin Auth & Dashboard Logic -------- */
  function openAuthDialog() {
    dom.adminCodeInput.value = '';
    dom.adminAuthErr.textContent = '';
    if (typeof dom.authDialog.showModal === 'function') {
      dom.authDialog.showModal();
    } else {
      dom.authDialog.setAttribute('open', '');
    }
    dom.adminCodeInput.focus();
  }

  function closeAuthDialog() {
    if (typeof dom.authDialog.close === 'function') {
      dom.authDialog.close();
    } else {
      dom.authDialog.removeAttribute('open');
    }
  }

  async function openAdminDashboardOrPrompt() {
    if (state.adminMode) {
      state.adminMode = false;
      renderAll();
      return;
    }

    var savedToken = safeGetSessionToken();
    if (savedToken) {
      try {
        var valid = await store.adminVerifySession(savedToken);
        if (valid) {
          state.adminToken = savedToken;
          state.adminMode = true;
          renderAll();
          return;
        }
      } catch (_) {
        // Fall back to prompt
      }
      safeSetSessionToken('');
      state.adminToken = '';
    }

    openAuthDialog();
  }

  async function handleAuthSubmit(event) {
    event.preventDefault();
    dom.adminAuthErr.textContent = '';
    var code = dom.adminCodeInput.value;
    if (!code.trim()) {
      dom.adminAuthErr.textContent = 'Masukkan kode akses terlebih dahulu.';
      dom.adminCodeInput.focus();
      return;
    }

    dom.btnSubmitAuth.disabled = true;
    try {
      var res = await store.adminLogin(code);
      if (!res || !res.ok || !res.token) {
        dom.adminAuthErr.textContent = 'Kode akses salah. Coba lagi.';
        dom.adminCodeInput.select();
        return;
      }

      state.adminToken = res.token;
      safeSetSessionToken(res.token);
      state.adminMode = true;
      closeAuthDialog();
      renderAll();
      showNotice('Berhasil masuk ke Dashboard Admin.');
    } catch (err) {
      dom.adminAuthErr.textContent = err && err.message ? err.message : 'Gagal memverifikasi kode akses.';
    } finally {
      dom.btnSubmitAuth.disabled = false;
    }
  }

  async function handleAdminLogout() {
    var tok = state.adminToken;
    state.adminToken = '';
    state.adminMode = false;
    safeSetSessionToken('');
    renderAll();
    try {
      await store.adminLogout(tok);
    } catch (_) {
      // Ignore network error on logout
    }
    showNotice('Keluar dari Dashboard Admin.');
  }

  function setAdminCategoryCheckboxes(selectedList) {
    var boxes = dom.adminIdeaForm.querySelectorAll('input[name="admin-cat"]');
    for (var i = 0; i < boxes.length; i += 1) {
      boxes[i].checked = selectedList.indexOf(boxes[i].value) !== -1;
    }
  }

  function getAdminSelectedCategories() {
    var boxes = dom.adminIdeaForm.querySelectorAll('input[name="admin-cat"]:checked');
    var list = [];
    for (var i = 0; i < boxes.length; i += 1) {
      list.push(boxes[i].value);
    }
    return list;
  }

  function openAdminIdeaModal(idea) {
    var isEdit = Boolean(idea);
    dom.adminIdeaDialogTitle.textContent = isEdit ? 'Ubah Ide Konten' : 'Tambah Ide Baru';
    dom.adminIdeaTitleErr.textContent = '';
    dom.adminIdeaCatErr.textContent = '';
    dom.adminRawPaste.value = '';
    dom.adminRawPasteWrap.hidden = isEdit;

    if (isEdit) {
      dom.adminIdeaId.value = idea.id;
      dom.adminIdeaTitle.value = idea.title;
      setAdminCategoryCheckboxes(Service.getIdeaCategories(idea));
      dom.adminIdeaStatus.value = idea.status;
      dom.adminIdeaHook.value = idea.hook || '';
      dom.adminIdeaFull.value = idea.fullIdea || '';
    } else {
      dom.adminIdeaId.value = '';
      dom.adminIdeaTitle.value = '';
      setAdminCategoryCheckboxes(['motion-graphic']);
      dom.adminIdeaStatus.value = 'draft';
      dom.adminIdeaHook.value = '';
      dom.adminIdeaFull.value = '';
    }

    if (typeof dom.adminIdeaDialog.showModal === 'function') {
      dom.adminIdeaDialog.showModal();
    } else {
      dom.adminIdeaDialog.setAttribute('open', '');
    }
    if (isEdit) dom.adminIdeaTitle.focus();
    else dom.adminRawPaste.focus();
  }

  function closeAdminIdeaModal() {
    if (typeof dom.adminIdeaDialog.close === 'function') {
      dom.adminIdeaDialog.close();
    } else {
      dom.adminIdeaDialog.removeAttribute('open');
    }
  }

  async function handleAdminIdeaSubmit(event) {
    event.preventDefault();
    dom.adminIdeaTitleErr.textContent = '';
    dom.adminIdeaCatErr.textContent = '';

    var title = dom.adminIdeaTitle.value.trim();
    var categories = getAdminSelectedCategories();

    if (title.length < 3) {
      dom.adminIdeaTitleErr.textContent = 'Judul ide minimal 3 karakter.';
      dom.adminIdeaTitle.focus();
      return;
    }
    if (categories.length === 0) {
      dom.adminIdeaCatErr.textContent = 'Pilih minimal 1 kategori.';
      return;
    }

    var payload = {
      title: title,
      categories: categories,
      status: dom.adminIdeaStatus.value,
      hook: dom.adminIdeaHook.value,
      fullIdea: dom.adminIdeaFull.value
    };

    var editId = dom.adminIdeaId.value;
    dom.btnSaveAdminIdea.disabled = true;

    try {
      if (editId) {
        var updated = await store.adminUpdateIdea(state.adminToken, editId, payload);
        var idx = state.ideas.findIndex(function (item) {
          return item.id === editId;
        });
        if (idx !== -1) state.ideas[idx] = updated;
        showNotice('Ide berhasil diperbarui.');
      } else {
        var created = await store.adminCreateIdea(state.adminToken, payload);
        state.ideas.unshift(created);
        showNotice('Ide baru berhasil ditambahkan.');
      }

      closeAdminIdeaModal();
      renderAll();
    } catch (err) {
      var msg = err && err.message ? err.message : 'Gagal menyimpan ide.';
      if (msg.toLowerCase().indexOf('sesi admin') !== -1) {
        closeAdminIdeaModal();
        state.adminMode = false;
        state.adminToken = '';
        safeSetSessionToken('');
        renderAll();
        openAuthDialog();
        dom.adminAuthErr.textContent = msg;
      } else {
        dom.adminIdeaTitleErr.textContent = msg;
      }
    } finally {
      dom.btnSaveAdminIdea.disabled = false;
    }
  }

  async function handleAdminDelete(id) {
    var idea = state.ideas.find(function (item) {
      return item.id === id;
    });
    if (!idea) return;

    try {
      await store.adminDeleteIdea(state.adminToken, id);
      state.ideas = state.ideas.filter(function (item) {
        return item.id !== id;
      });
      renderAll();
      showNotice('Ide "' + idea.title + '" dihapus.');
    } catch (err) {
      showNotice(err && err.message ? err.message : 'Gagal menghapus ide.', { tone: 'error' });
    }
  }

  function openCodeDialog() {
    dom.adminNewCode.value = '';
    dom.adminNewCodeErr.textContent = '';
    if (typeof dom.codeDialog.showModal === 'function') {
      dom.codeDialog.showModal();
    } else {
      dom.codeDialog.setAttribute('open', '');
    }
    dom.adminNewCode.focus();
  }

  function closeCodeDialog() {
    if (typeof dom.codeDialog.close === 'function') {
      dom.codeDialog.close();
    } else {
      dom.codeDialog.removeAttribute('open');
    }
  }

  async function handleCodeChangeSubmit(event) {
    event.preventDefault();
    dom.adminNewCodeErr.textContent = '';
    var nextCode = dom.adminNewCode.value.trim();
    if (nextCode.length < 4) {
      dom.adminNewCodeErr.textContent = 'Kode akses baru minimal 4 karakter.';
      dom.adminNewCode.focus();
      return;
    }

    dom.btnSaveNewCode.disabled = true;
    try {
      await store.adminChangeCode(state.adminToken, nextCode);
      closeCodeDialog();
      showNotice('Kode akses admin berhasil diperbarui.');
    } catch (err) {
      dom.adminNewCodeErr.textContent = err && err.message ? err.message : 'Gagal mengganti kode akses.';
    } finally {
      dom.btnSaveNewCode.disabled = false;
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

    // Delegated Card & Empty State Actions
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

    // Admin Dashboard buttons & list actions
    dom.btnAdminAdd.addEventListener('click', function () {
      openAdminIdeaModal(null);
    });
    dom.btnAdminCode.addEventListener('click', openCodeDialog);
    dom.btnAdminBack.addEventListener('click', function () {
      state.adminMode = false;
      renderAll();
    });
    dom.btnAdminLogout.addEventListener('click', handleAdminLogout);

    dom.adminIdeaList.addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-admin-action]');
      if (!btn) return;
      var action = btn.dataset.adminAction;
      var id = btn.dataset.id;
      if (action === 'edit') {
        var found = state.ideas.find(function (item) {
          return item.id === id;
        });
        if (found) openAdminIdeaModal(found);
      } else if (action === 'delete') {
        handleAdminDelete(id);
      }
    });

    // Auth Modal events
    dom.authForm.addEventListener('submit', handleAuthSubmit);
    dom.btnCloseAuth.addEventListener('click', closeAuthDialog);
    dom.btnCancelAuth.addEventListener('click', closeAuthDialog);
    dom.authDialog.addEventListener('click', function (e) {
      if (e.target === dom.authDialog) closeAuthDialog();
    });

    // Admin Idea Modal events + Live Raw Text Auto-Fill
    dom.adminRawPaste.addEventListener('input', function () {
      var parsed = Service.parseRawIdeaText(dom.adminRawPaste.value);
      dom.adminIdeaTitle.value = parsed.title;
      dom.adminIdeaHook.value = parsed.hook;
      dom.adminIdeaFull.value = parsed.fullIdea;
      if (parsed.categories.length > 0) {
        setAdminCategoryCheckboxes(parsed.categories);
      }
      dom.adminIdeaTitleErr.textContent = '';
      dom.adminIdeaCatErr.textContent = '';
    });

    dom.adminIdeaForm.addEventListener('submit', handleAdminIdeaSubmit);
    dom.btnCloseAdminIdea.addEventListener('click', closeAdminIdeaModal);
    dom.btnCancelAdminIdea.addEventListener('click', closeAdminIdeaModal);
    dom.adminIdeaDialog.addEventListener('click', function (e) {
      if (e.target === dom.adminIdeaDialog) closeAdminIdeaModal();
    });

    // Admin Code Change Modal events
    dom.codeForm.addEventListener('submit', handleCodeChangeSubmit);
    dom.btnCloseCodeDialog.addEventListener('click', closeCodeDialog);
    dom.btnCancelCodeDialog.addEventListener('click', closeCodeDialog);
    dom.codeDialog.addEventListener('click', function (e) {
      if (e.target === dom.codeDialog) closeCodeDialog();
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

    // Keyboard shortcuts: Ctrl+X opens Admin Access / Dashboard, / focuses Search
    document.addEventListener('keydown', function (e) {
      var tag = e.target && e.target.tagName;
      var isTyping =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        (e.target && e.target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key && e.key.toLowerCase() === 'x') {
        var selection = global.getSelection ? String(global.getSelection()) : '';
        if (!isTyping && !selection) {
          e.preventDefault();
          openAdminDashboardOrPrompt();
          return;
        }
      }

      if (e.metaKey || e.ctrlKey || e.altKey || isTyping) return;
      if (dom.authDialog.open || dom.adminIdeaDialog.open || dom.codeDialog.open) return;

      if (e.key === '/') {
        e.preventDefault();
        if (state.adminMode) {
          state.adminMode = false;
          renderAll();
        }
        dom.searchInput.focus();
      }
    });
  }

  readFiltersFromUrl();
  bindEvents();
  loadData();
})(window);
