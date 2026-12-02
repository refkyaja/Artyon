(function (global) {
  'use strict';

  var SVG_NS = 'http://www.w3.org/2000/svg';

  var CAT_ICONS = {
    '3d': 'i-cube',
    'motion-graphic': 'i-play',
    'video-edit': 'i-cut'
  };

  function makeIconUse(symbolId) {
    var svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'ic');
    svg.setAttribute('aria-hidden', 'true');
    var use = document.createElementNS(SVG_NS, 'use');
    use.setAttribute('href', '#' + symbolId);
    svg.appendChild(use);
    return svg;
  }

  function createIdeaItemElement(idea, service) {
    var isDone = idea.status === 'done';

    var li = document.createElement('li');
    li.className = 'it';
    li.dataset.id = idea.id;
    li.dataset.status = idea.status;
    li.dataset.category = idea.category;

    // Content column
    var ct = document.createElement('div');
    ct.className = 'ct';

    var cats = service.getIdeaCategories(idea);
    var chips = document.createElement('div');
    chips.className = 'ct__chips';
    for (var c = 0; c < cats.length; c += 1) {
      var catKey = cats[c];
      var catChip = document.createElement('span');
      catChip.className = 'chip';
      catChip.appendChild(makeIconUse(CAT_ICONS[catKey] || 'i-cube'));
      catChip.appendChild(document.createTextNode(service.CATEGORY_LABELS[catKey] || catKey));
      chips.appendChild(catChip);
    }
    ct.appendChild(chips);

    var titleEl = document.createElement('div');
    titleEl.className = 'tt';
    titleEl.textContent = idea.title;
    ct.appendChild(titleEl);

    if (idea.hook) {
      var noteEl = document.createElement('p');
      noteEl.className = 'nt';
      noteEl.textContent = idea.hook;
      ct.appendChild(noteEl);
    }

    var meta = document.createElement('div');
    meta.className = 'mt';

    var timeSpan = document.createElement('span');
    timeSpan.className = 'mt__item';
    timeSpan.appendChild(makeIconUse('i-clock'));
    if (isDone && idea.completedAt) {
      timeSpan.appendChild(document.createTextNode('Selesai: ' + service.formatDateShort(idea.completedAt)));
    } else {
      timeSpan.appendChild(document.createTextNode('Dibuat: ' + service.formatDateShort(idea.createdAt)));
    }
    meta.appendChild(timeSpan);

    ct.appendChild(meta);

    // Card Actions: Copy Ide + Tandai Selesai ONLY
    var actions = document.createElement('div');
    actions.className = 'it__actions';

    var copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'cpy';
    copyBtn.dataset.action = 'copy';
    copyBtn.dataset.id = idea.id;
    copyBtn.setAttribute('aria-label', 'Salin ide "' + idea.title + '"');
    copyBtn.title = 'Salin teks ide ke clipboard';
    copyBtn.appendChild(makeIconUse('i-copy'));
    var copyLabel = document.createElement('span');
    copyLabel.textContent = 'Copy Ide';
    copyBtn.appendChild(copyLabel);

    var stBtn = document.createElement('button');
    stBtn.type = 'button';
    stBtn.className = 'stt ' + (isDone ? 'on' : 'off');
    stBtn.dataset.action = 'toggle';
    stBtn.dataset.id = idea.id;
    stBtn.setAttribute('aria-pressed', isDone ? 'true' : 'false');
    stBtn.title = isDone
      ? 'Klik untuk kembalikan ke Belum Selesai'
      : 'Klik untuk ubah status menjadi Sudah Selesai';
    stBtn.appendChild(makeIconUse(isDone ? 'i-ok' : 'i-ok-light'));
    stBtn.appendChild(document.createTextNode(isDone ? 'Sudah selesai' : 'Tandai selesai'));

    actions.appendChild(copyBtn);
    actions.appendChild(stBtn);

    li.appendChild(ct);
    li.appendChild(actions);

    return li;
  }

  function createEmptyItem(isDatabaseEmpty) {
    var li = document.createElement('li');
    li.className = 'empty-box';

    var h3 = document.createElement('h3');
    h3.textContent = isDatabaseEmpty ? 'Belum ada ide konten' : 'Ide tidak ditemukan';

    var p = document.createElement('p');
    p.textContent = isDatabaseEmpty
      ? 'Daftar ide konten video masih kosong. Cek lagi nanti atau segarkan untuk melihat pembaruan.'
      : 'Coba ubah kata kunci pencarian, kategori, atau pilihan status.';

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-pill';
    btn.dataset.action = isDatabaseEmpty ? 'reload' : 'reset-filters';
    btn.textContent = isDatabaseEmpty ? 'Segarkan' : 'Tampilkan semua ide';

    li.appendChild(h3);
    li.appendChild(p);
    li.appendChild(btn);
    return li;
  }

  function renderCategoryCountsAndFilters(dom, allIdeas, filters) {
    var scoped = allIdeas.filter(function (item) {
      if (filters.status !== 'all' && item.status !== filters.status) return false;
      return true;
    });

    var counts = {
      all: scoped.length,
      '3d': 0,
      'motion-graphic': 0,
      'video-edit': 0
    };

    for (var i = 0; i < scoped.length; i += 1) {
      var itemCats =
        Array.isArray(scoped[i].categories) && scoped[i].categories.length > 0
          ? scoped[i].categories
          : [scoped[i].category];
      for (var c = 0; c < itemCats.length; c += 1) {
        if (itemCats[c] in counts) counts[itemCats[c]] += 1;
      }
    }

    var keys = Object.keys(counts);
    for (var k = 0; k < keys.length; k += 1) {
      var key = keys[k];
      if (dom.categoryCountEls[key]) {
        dom.categoryCountEls[key].textContent = String(counts[key]);
      }
    }

    for (var b = 0; b < dom.categoryFilterBtns.length; b += 1) {
      var btn = dom.categoryFilterBtns[b];
      btn.setAttribute('aria-pressed', btn.dataset.filterCategory === filters.category ? 'true' : 'false');
    }

    if (dom.searchInput.value !== filters.q) {
      dom.searchInput.value = filters.q;
    }
    dom.searchClear.hidden = filters.q.length === 0;
    dom.statusSelect.value = filters.status;
    dom.sortSelect.value = filters.sort;
  }

  function renderList(dom, viewState, service) {
    var totalAll = viewState.summary.total;
    var items = viewState.filteredIdeas;

    dom.ideaList.textContent = '';

    if (viewState.phase === 'loading') {
      var loadLi = document.createElement('li');
      loadLi.className = 'empty-box';
      var lh = document.createElement('h3');
      lh.textContent = 'Memuat ide konten…';
      var lp = document.createElement('p');
      lp.textContent = 'Sebentar ya, daftar ide sedang disiapkan.';
      loadLi.appendChild(lh);
      loadLi.appendChild(lp);
      dom.ideaList.appendChild(loadLi);
      return;
    }

    if (viewState.phase === 'error') {
      var errLi = document.createElement('li');
      errLi.className = 'empty-box';
      var h = document.createElement('h3');
      h.textContent = 'Daftar ide belum bisa dimuat';
      var p = document.createElement('p');
      p.textContent = 'Periksa koneksi internet kamu, lalu coba segarkan lagi.';
      var retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'btn-pill';
      retryBtn.dataset.action = 'reload';
      retryBtn.textContent = 'Coba lagi';
      errLi.appendChild(h);
      errLi.appendChild(p);
      errLi.appendChild(retryBtn);
      dom.ideaList.appendChild(errLi);
      return;
    }

    if (items.length === 0) {
      dom.ideaList.appendChild(createEmptyItem(totalAll === 0));
      return;
    }

    var fragment = document.createDocumentFragment();
    for (var i = 0; i < items.length; i += 1) {
      fragment.appendChild(createIdeaItemElement(items[i], service));
    }
    dom.ideaList.appendChild(fragment);
  }

  global.Cutlist = global.Cutlist || {};
  global.Cutlist.Render = {
    renderCategoryCountsAndFilters: renderCategoryCountsAndFilters,
    renderList: renderList
  };
})(window);
