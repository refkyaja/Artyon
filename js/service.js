(function (global) {
  'use strict';

  var CATEGORIES = ['3d', 'motion-graphic', 'video-edit'];
  var STATUSES = ['draft', 'done'];
  var PLATFORMS = ['reels', 'tiktok', 'shorts', 'youtube', 'lainnya'];
  var SORTS = ['newest', 'oldest', 'az', 'za'];

  var CATEGORY_LABELS = {
    '3d': '3D',
    'motion-graphic': 'Motion Graphic',
    'video-edit': 'Video Edit'
  };

  var PLATFORM_LABELS = {
    reels: 'Instagram Reels',
    tiktok: 'TikTok',
    shorts: 'YouTube Shorts',
    youtube: 'YouTube Panjang',
    lainnya: 'Lainnya'
  };

  var STATUS_LABELS = {
    draft: 'Belum selesai',
    done: 'Sudah selesai'
  };

  function generateId() {
    if (global.crypto && typeof global.crypto.randomUUID === 'function') {
      return 'idea-' + global.crypto.randomUUID();
    }
    return 'idea-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
  }

  function cleanText(value) {
    return typeof value === 'string' ? value.trim() : '';
  }

  function validateIdeaInput(input, options) {
    var partial = Boolean(options && options.partial);
    var errors = {};
    var data = {};

    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      return { valid: false, errors: { _form: 'Data ide tidak valid.' }, data: null };
    }

    if (!partial || 'title' in input) {
      var title = cleanText(input.title);
      if (!title) {
        errors.title = 'Judul ide video wajib diisi.';
      } else if (title.length < 3) {
        errors.title = 'Judul ide minimal 3 karakter agar mudah dikenali.';
      } else if (title.length > 140) {
        errors.title = 'Judul ide maksimal 140 karakter.';
      } else {
        data.title = title;
      }
    }

    if (!partial || 'category' in input) {
      var category = cleanText(input.category).toLowerCase();
      if (CATEGORIES.indexOf(category) === -1) {
        errors.category = 'Pilih kategori: 3D, Motion Graphic, atau Video Edit.';
      } else {
        data.category = category;
      }
    }

    if (!partial || 'platform' in input) {
      var platform = cleanText(input.platform || 'reels').toLowerCase();
      if (PLATFORMS.indexOf(platform) === -1) {
        errors.platform = 'Platform target tidak dikenal.';
      } else {
        data.platform = platform;
      }
    }

    if (!partial || 'duration' in input) {
      var duration = cleanText(input.duration);
      if (duration.length > 30) {
        errors.duration = 'Target durasi maksimal 30 karakter.';
      } else {
        data.duration = duration;
      }
    }

    if (!partial || 'hook' in input) {
      var hook = cleanText(input.hook);
      if (hook.length > 600) {
        errors.hook = 'Catatan produksi maksimal 600 karakter.';
      } else {
        data.hook = hook;
      }
    }

    if (!partial || 'fullIdea' in input) {
      data.fullIdea = cleanText(input.fullIdea);
    }

    if ('status' in input) {
      var status = cleanText(input.status).toLowerCase();
      if (STATUSES.indexOf(status) === -1) {
        errors.status = 'Status hanya boleh Belum dipakai atau Sudah selesai.';
      } else {
        data.status = status;
      }
    }

    return {
      valid: Object.keys(errors).length === 0,
      errors: errors,
      data: data
    };
  }

  function createIdeaRecord(input) {
    var result = validateIdeaInput(input, { partial: false });
    if (!result.valid) {
      return { ok: false, errors: result.errors, idea: null };
    }

    var now = new Date().toISOString();
    var status = result.data.status || 'draft';

    return {
      ok: true,
      errors: {},
      idea: {
        id: generateId(),
        title: result.data.title,
        category: result.data.category,
        status: status,
        platform: result.data.platform,
        duration: result.data.duration,
        hook: result.data.hook,
        fullIdea: result.data.fullIdea || '',
        createdAt: now,
        updatedAt: now,
        completedAt: status === 'done' ? now : null
      }
    };
  }

  function applyIdeaUpdate(existing, input) {
    var result = validateIdeaInput(input, { partial: true });
    if (!result.valid) {
      return { ok: false, errors: result.errors, idea: null };
    }

    var now = new Date().toISOString();
    var nextStatus = result.data.status || existing.status;
    var completedAt = existing.completedAt;

    if (nextStatus === 'done' && existing.status !== 'done') {
      completedAt = now;
    } else if (nextStatus === 'draft') {
      completedAt = null;
    }

    return {
      ok: true,
      errors: {},
      idea: Object.assign({}, existing, result.data, {
        status: nextStatus,
        completedAt: completedAt,
        updatedAt: now
      })
    };
  }

  function toggleIdeaStatus(existing) {
    var nextStatus = existing.status === 'done' ? 'draft' : 'done';
    var now = new Date().toISOString();
    return Object.assign({}, existing, {
      status: nextStatus,
      completedAt: nextStatus === 'done' ? now : null,
      updatedAt: now
    });
  }

  function getIdeaCategories(idea) {
    if (idea && Array.isArray(idea.categories) && idea.categories.length > 0) {
      return idea.categories;
    }
    return idea && idea.category ? [idea.category] : ['3d'];
  }

  function computeSummary(allIdeas) {
    var byCategory = {
      '3d': { total: 0, done: 0, draft: 0 },
      'motion-graphic': { total: 0, done: 0, draft: 0 },
      'video-edit': { total: 0, done: 0, draft: 0 }
    };

    var done = 0;
    var draft = 0;

    for (var i = 0; i < allIdeas.length; i += 1) {
      var item = allIdeas[i];
      var cats = getIdeaCategories(item);
      if (item.status === 'done') {
        done += 1;
      } else {
        draft += 1;
      }
      for (var c = 0; c < cats.length; c += 1) {
        var bucket = byCategory[cats[c]];
        if (bucket) {
          bucket.total += 1;
          if (item.status === 'done') bucket.done += 1;
          else bucket.draft += 1;
        }
      }
    }

    var total = allIdeas.length;
    var completionRate = total === 0 ? 0 : Math.round((done / total) * 100);

    return {
      total: total,
      done: done,
      draft: draft,
      completionRate: completionRate,
      byCategory: byCategory
    };
  }

  function queryIdeas(allIdeas, filters) {
    var category = filters.category || 'all';
    var status = filters.status || 'all';
    var search = cleanText(filters.q || '').toLowerCase();
    var sort = SORTS.indexOf(filters.sort) !== -1 ? filters.sort : 'newest';

    var filtered = allIdeas.filter(function (idea) {
      var cats = getIdeaCategories(idea);
      if (category !== 'all' && cats.indexOf(category) === -1) return false;
      if (status !== 'all' && idea.status !== status) return false;
      if (search) {
        var catNames = cats
          .map(function (c) {
            return CATEGORY_LABELS[c] || c;
          })
          .join(' ');
        var platName = PLATFORM_LABELS[idea.platform] || '';
        var haystack = [idea.title, idea.hook, idea.fullIdea || '', idea.duration, catNames, platName]
          .join(' ')
          .toLowerCase();
        if (haystack.indexOf(search) === -1) return false;
      }
      return true;
    });

    filtered.sort(function (a, b) {
      if (sort === 'az') {
        return a.title.localeCompare(b.title, 'id');
      }
      if (sort === 'za') {
        return b.title.localeCompare(a.title, 'id');
      }
      if (sort === 'oldest') {
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    return filtered;
  }

  function buildExportPayload(allIdeas) {
    return JSON.stringify(
      {
        app: 'Artyon',
        schemaVersion: 1,
        exportedAt: new Date().toISOString(),
        ideas: allIdeas
      },
      null,
      2
    );
  }

  function parseImportPayload(jsonText) {
    var parsed;
    try {
      parsed = JSON.parse(jsonText);
    } catch (_) {
      return { ok: false, error: 'File JSON tidak dapat dibaca. Pastikan format JSON benar.', ideas: [] };
    }

    var rawList = Array.isArray(parsed) ? parsed : parsed && parsed.ideas;
    if (!Array.isArray(rawList)) {
      return { ok: false, error: 'File JSON harus berisi daftar ide pada properti ideas.', ideas: [] };
    }
    if (rawList.length > 500) {
      return { ok: false, error: 'Batas impor maksimal 500 ide sekaligus.', ideas: [] };
    }

    var now = new Date().toISOString();
    var normalized = [];
    var seenIds = {};

    for (var i = 0; i < rawList.length; i += 1) {
      var entry = rawList[i];
      var check = validateIdeaInput(entry, { partial: false });
      if (!check.valid) {
        var firstKey = Object.keys(check.errors)[0];
        return {
          ok: false,
          error: 'Baris impor ke-' + (i + 1) + ' tidak valid: ' + check.errors[firstKey],
          ideas: []
        };
      }

      var status = check.data.status || 'draft';
      var candidateId = cleanText(entry.id);
      var id = candidateId && !seenIds[candidateId] ? candidateId : generateId();
      seenIds[id] = true;

      normalized.push({
        id: id,
        title: check.data.title,
        category: check.data.category,
        status: status,
        platform: check.data.platform,
        duration: check.data.duration,
        hook: check.data.hook,
        fullIdea: check.data.fullIdea || '',
        createdAt: cleanText(entry.createdAt) || now,
        updatedAt: cleanText(entry.updatedAt) || now,
        completedAt: status === 'done' ? cleanText(entry.completedAt) || now : null
      });
    }

    return { ok: true, error: '', ideas: normalized };
  }

  function formatDateShort(isoString) {
    if (!isoString) return '';
    var date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return '';

    var now = new Date();
    var sameDay =
      date.getFullYear() === now.getFullYear() &&
      date.getMonth() === now.getMonth() &&
      date.getDate() === now.getDate();

    if (sameDay) {
      var hh = String(date.getHours()).padStart(2, '0');
      var mm = String(date.getMinutes()).padStart(2, '0');
      return 'Hari ini ' + hh + ':' + mm;
    }

    try {
      return new Intl.DateTimeFormat('id-ID', {
        day: 'numeric',
        month: 'short',
        year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric'
      }).format(date);
    } catch (_) {
      return date.toISOString().slice(0, 10);
    }
  }

  function detectCategoriesFromText(text) {
    var lower = String(text || '').toLowerCase();
    var found = [];

    if (/\b3d\b/.test(lower)) {
      found.push('3d');
    }
    if (/\b2d\b|motion[\s-]?graphic/.test(lower)) {
      found.push('motion-graphic');
    }
    if (/video[\s-]?edit|video\s+rekam|rekam\s+sendiri|dokumenter/.test(lower)) {
      found.push('video-edit');
    }

    return found.length > 0 ? found : ['motion-graphic'];
  }

  function parseRawIdeaText(rawText) {
    var raw = cleanText(rawText).replace(/\s*\n+\s*/g, ' ');
    if (!raw) {
      return { title: '', hook: '', fullIdea: '', categories: [] };
    }

    var fullIdea = cleanText(rawText);
    var titlePart = '';
    var hookPart = '';
    var hintText = '';

    // Split on em-dash (—), en-dash surrounded by spaces ( – ), or double hyphen ( -- )
    var dashMatch = raw.match(/\s*(?:—|\s[–-]{1,2}\s)\s*/);
    if (dashMatch) {
      var idx = dashMatch.index;
      titlePart = raw.slice(0, idx).trim();
      hookPart = raw.slice(idx + dashMatch[0].length).trim();
    } else {
      titlePart = raw;
      hookPart = '';
    }

    // Extract parenthetical style/category hint from titlePart e.g. "(2D · gaya LANTANG)"
    var titleParenMatch = titlePart.match(/\(([^)]+)\)\s*$/);
    if (titleParenMatch) {
      hintText += ' ' + titleParenMatch[1];
      titlePart = titlePart.slice(0, titleParenMatch.index).trim();
    }

    // Extract trailing parenthetical hint from hookPart e.g. "(cocok buat animasi 2D atau 3D)"
    if (hookPart) {
      var hookParenMatch = hookPart.match(/\(([^)]+)\)\s*$/);
      if (hookParenMatch) {
        hintText += ' ' + hookParenMatch[1];
        hookPart = hookPart.slice(0, hookParenMatch.index).trim();
      }
      // Strip outer quotation marks if hook is wrapped in "..." or “...”
      hookPart = hookPart.replace(/^[""](.+)[""]$/, '$1').trim();
    }

    var categories = detectCategoriesFromText(hintText || raw);

    return {
      title: titlePart.slice(0, 140),
      hook: hookPart.slice(0, 600),
      fullIdea: fullIdea,
      categories: categories
    };
  }

  global.Cutlist = global.Cutlist || {};
  global.Cutlist.Service = {
    CATEGORIES: CATEGORIES,
    STATUSES: STATUSES,
    PLATFORMS: PLATFORMS,
    SORTS: SORTS,
    CATEGORY_LABELS: CATEGORY_LABELS,
    PLATFORM_LABELS: PLATFORM_LABELS,
    STATUS_LABELS: STATUS_LABELS,
    getIdeaCategories: getIdeaCategories,
    parseRawIdeaText: parseRawIdeaText,
    validateIdeaInput: validateIdeaInput,
    createIdeaRecord: createIdeaRecord,
    applyIdeaUpdate: applyIdeaUpdate,
    toggleIdeaStatus: toggleIdeaStatus,
    computeSummary: computeSummary,
    queryIdeas: queryIdeas,
    buildExportPayload: buildExportPayload,
    parseImportPayload: parseImportPayload,
    formatDateShort: formatDateShort
  };
})(window);
