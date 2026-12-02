(function (global) {
  'use strict';

  var CACHE_KEY = 'artyon_supabase_cache_v3';
  var SELECT_FIELDS = 'id,title,category,categories,status,hook,full_idea,created_at,updated_at,completed_at';
  var REQUEST_TIMEOUT_MS = 10000;

  function getConfig() {
    var cfg = global.ARTYON_SUPABASE || {};
    if (!cfg.url || !cfg.publishableKey || !cfg.table) {
      throw new Error('Konfigurasi Supabase belum lengkap.');
    }
    return cfg;
  }

  function mapRowToIdea(row) {
    var cats =
      Array.isArray(row.categories) && row.categories.length > 0
        ? row.categories.slice()
        : [row.category || '3d'];

    return {
      id: String(row.id),
      title: row.title || '',
      category: cats[0],
      categories: cats,
      status: row.status === 'done' ? 'done' : 'draft',
      platform: '',
      duration: '',
      hook: row.hook || '',
      fullIdea: row.full_idea || '',
      createdAt: row.created_at || new Date().toISOString(),
      updatedAt: row.updated_at || row.created_at || new Date().toISOString(),
      completedAt: row.completed_at || null
    };
  }

  function readCache() {
    try {
      var raw = global.localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function writeCache(ideas) {
    try {
      global.localStorage.setItem(CACHE_KEY, JSON.stringify(ideas));
    } catch (_) {
      // Ignore storage quota / private mode restrictions
    }
  }

  async function supabaseRequest(path, options) {
    var cfg = getConfig();
    var opts = options || {};
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = null;

    if (controller) {
      timer = setTimeout(function () {
        controller.abort();
      }, REQUEST_TIMEOUT_MS);
    }

    var headers = Object.assign(
      {
        apikey: cfg.publishableKey,
        'Content-Type': 'application/json'
      },
      opts.headers || {}
    );

    try {
      var res = await global.fetch(cfg.url + '/rest/v1/' + cfg.table + path, {
        method: opts.method || 'GET',
        headers: headers,
        body: opts.body,
        signal: controller ? controller.signal : undefined
      });

      if (!res.ok) {
        var detail = '';
        try {
          var errJson = await res.json();
          detail = errJson && errJson.message ? errJson.message : '';
        } catch (_) {
          // Ignore non-JSON error body
        }
        throw new Error(detail || 'Permintaan Supabase gagal (' + res.status + ').');
      }

      if (res.status === 204) return [];
      return await res.json();
    } catch (err) {
      if (err && err.name === 'AbortError') {
        throw new Error('Koneksi ke Supabase terlalu lama. Periksa jaringan lalu coba lagi.');
      }
      throw err;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function IdeaStore() {
    this._mode = 'supabase';
    this._memory = [];
  }

  IdeaStore.prototype.init = async function () {
    return this.getAll();
  };

  IdeaStore.prototype.getEngineLabel = function () {
    return this._mode === 'supabase'
      ? 'Terhubung ke Supabase'
      : 'Mode offline (cache browser)';
  };

  IdeaStore.prototype.getAll = async function () {
    try {
      var rows = await supabaseRequest(
        '?select=' + encodeURIComponent(SELECT_FIELDS) + '&order=created_at.desc',
        { method: 'GET' }
      );
      var mapped = Array.isArray(rows) ? rows.map(mapRowToIdea) : [];
      this._mode = 'supabase';
      this._memory = mapped;
      writeCache(mapped);
      return mapped.map(function (item) {
        return Object.assign({}, item);
      });
    } catch (err) {
      var cached = readCache();
      if (cached && cached.length > 0) {
        this._mode = 'cache';
        this._memory = cached;
        return cached.map(function (item) {
          return Object.assign({}, item);
        });
      }
      throw err;
    }
  };

  IdeaStore.prototype.updateStatus = async function (id, status, completedAt) {
    var safeStatus = status === 'done' ? 'done' : 'draft';
    var payload = {
      status: safeStatus,
      completed_at: safeStatus === 'done' ? completedAt || new Date().toISOString() : null
    };

    var rows = await supabaseRequest('?id=eq.' + encodeURIComponent(String(id)), {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify(payload)
    });

    if (!Array.isArray(rows) || rows.length === 0) {
      throw new Error('Data ide tidak ditemukan di Supabase.');
    }

    var updated = mapRowToIdea(rows[0]);
    this._mode = 'supabase';
    for (var i = 0; i < this._memory.length; i += 1) {
      if (this._memory[i].id === updated.id) {
        this._memory[i] = updated;
        break;
      }
    }
    writeCache(this._memory);
    return Object.assign({}, updated);
  };

  global.Cutlist = global.Cutlist || {};
  global.Cutlist.IdeaStore = IdeaStore;
})(window);
