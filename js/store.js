(function (global) {
  'use strict';

  var DB_NAME = 'cutlist_ide_video_db';
  var DB_VERSION = 1;
  var STORE_NAME = 'ideas';
  var LS_KEY = 'cutlist_ideas_v1';
  var SEED_FLAG_KEY = 'cutlist_seeded_v1';

  function createStarterIdeas() {
    var now = Date.now();
    return [
      {
        id: 'idea-starter-3d-1',
        title: 'Unboxing produk melayang 360 derajat di studio gelap',
        category: '3d',
        status: 'draft',
        platform: 'reels',
        duration: '30 dtk',
        hook: 'Buka dengan siluet gelap, lampu rim menyala di beat pertama lalu casing terbuka otomatis.',
        referenceUrl: '',
        createdAt: new Date(now - 3 * 3600000).toISOString(),
        updatedAt: new Date(now - 3 * 3600000).toISOString(),
        completedAt: null
      },
      {
        id: 'idea-starter-mg-2',
        title: 'Infografis perbandingan biaya hidup 2016 vs 2026',
        category: 'motion-graphic',
        status: 'draft',
        platform: 'tiktok',
        duration: '45 dtk',
        hook: 'Mulai dari angka gaji minimum yang langsung terbelah menjadi grafik batang bergerak cepat.',
        referenceUrl: '',
        createdAt: new Date(now - 2 * 3600000).toISOString(),
        updatedAt: new Date(now - 2 * 3600000).toISOString(),
        completedAt: null
      },
      {
        id: 'idea-starter-ve-3',
        title: 'Before-after color grading footage malam dengan LUT film',
        category: 'video-edit',
        status: 'done',
        platform: 'shorts',
        duration: '25 dtk',
        hook: 'Split screen wipe kiri ke kanan di detik ke-2 sambil tunjukkan tiga slider warna utama.',
        referenceUrl: '',
        createdAt: new Date(now - 24 * 3600000).toISOString(),
        updatedAt: new Date(now - 5 * 3600000).toISOString(),
        completedAt: new Date(now - 5 * 3600000).toISOString()
      },
      {
        id: 'idea-starter-3d-4',
        title: 'Simulasi kain jatuh membungkus logo brand dalam slow motion',
        category: '3d',
        status: 'draft',
        platform: 'reels',
        duration: '20 dtk',
        hook: 'Kamera makro mengikuti lipatan kain sampai seluruh bentuk logo terbaca utuh.',
        referenceUrl: '',
        createdAt: new Date(now - 45 * 60000).toISOString(),
        updatedAt: new Date(now - 45 * 60000).toISOString(),
        completedAt: null
      }
    ];
  }

  function safeLocalStorageGet(key) {
    try {
      return global.localStorage.getItem(key);
    } catch (_) {
      return null;
    }
  }

  function safeLocalStorageSet(key, value) {
    try {
      global.localStorage.setItem(key, value);
      return true;
    } catch (_) {
      return false;
    }
  }

  function openIndexedDB() {
    return new Promise(function (resolve, reject) {
      if (!('indexedDB' in global) || !global.indexedDB) {
        reject(new Error('IndexedDB tidak tersedia di browser ini.'));
        return;
      }

      var req;
      try {
        req = global.indexedDB.open(DB_NAME, DB_VERSION);
      } catch (err) {
        reject(err);
        return;
      }

      req.onupgradeneeded = function (event) {
        var db = event.target.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          var store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          store.createIndex('category', 'category', { unique: false });
          store.createIndex('status', 'status', { unique: false });
          store.createIndex('createdAt', 'createdAt', { unique: false });
        }
      };

      req.onsuccess = function () {
        resolve(req.result);
      };

      req.onerror = function () {
        reject(req.error || new Error('Gagal membuka IndexedDB.'));
      };
    });
  }

  function idbReadAll(db) {
    return new Promise(function (resolve, reject) {
      var tx = db.transaction(STORE_NAME, 'readonly');
      var req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = function () {
        resolve(Array.isArray(req.result) ? req.result : []);
      };
      req.onerror = function () {
        reject(req.error || new Error('Gagal membaca daftar ide.'));
      };
    });
  }

  function idbPut(db, idea) {
    return new Promise(function (resolve, reject) {
      var tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(idea);
      tx.oncomplete = function () {
        resolve(idea);
      };
      tx.onerror = function () {
        reject(tx.error || new Error('Gagal menyimpan ide.'));
      };
    });
  }

  function idbDelete(db, id) {
    return new Promise(function (resolve, reject) {
      var tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = function () {
        resolve();
      };
      tx.onerror = function () {
        reject(tx.error || new Error('Gagal menghapus ide.'));
      };
    });
  }

  function idbReplaceAll(db, ideas) {
    return new Promise(function (resolve, reject) {
      var tx = db.transaction(STORE_NAME, 'readwrite');
      var store = tx.objectStore(STORE_NAME);
      store.clear();
      for (var i = 0; i < ideas.length; i += 1) {
        store.put(ideas[i]);
      }
      tx.oncomplete = function () {
        resolve(ideas);
      };
      tx.onerror = function () {
        reject(tx.error || new Error('Gagal memperbarui penyimpanan ide.'));
      };
    });
  }

  function readLocalMirror() {
    var raw = safeLocalStorageGet(LS_KEY);
    if (!raw) return null;
    try {
      var parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function writeLocalMirror(ideas) {
    safeLocalStorageSet(LS_KEY, JSON.stringify(ideas));
  }

  function IdeaStore() {
    this._db = null;
    this._engine = 'memory';
    this._memory = [];
  }

  IdeaStore.prototype.init = async function () {
    try {
      this._db = await openIndexedDB();
      this._engine = 'indexeddb';
      var existing = await idbReadAll(this._db);

      if (existing.length === 0) {
        var mirror = readLocalMirror();
        if (mirror && mirror.length > 0) {
          await idbReplaceAll(this._db, mirror);
          this._memory = mirror.slice();
          return this.getAll();
        }

        if (!safeLocalStorageGet(SEED_FLAG_KEY)) {
          var starters = createStarterIdeas();
          await idbReplaceAll(this._db, starters);
          writeLocalMirror(starters);
          safeLocalStorageSet(SEED_FLAG_KEY, '1');
          this._memory = starters.slice();
          return this.getAll();
        }
      }

      this._memory = existing.slice();
      writeLocalMirror(this._memory);
      safeLocalStorageSet(SEED_FLAG_KEY, '1');
      return this.getAll();
    } catch (_) {
      this._db = null;
      var fallback = readLocalMirror();
      if (fallback !== null) {
        this._engine = 'localstorage';
        this._memory = fallback.slice();
        return this.getAll();
      }

      var initial = safeLocalStorageGet(SEED_FLAG_KEY) ? [] : createStarterIdeas();
      this._memory = initial.slice();
      var persisted = safeLocalStorageSet(LS_KEY, JSON.stringify(this._memory));
      if (persisted) {
        this._engine = 'localstorage';
        safeLocalStorageSet(SEED_FLAG_KEY, '1');
      } else {
        this._engine = 'memory';
      }
      return this.getAll();
    }
  };

  IdeaStore.prototype.getEngineLabel = function () {
    if (this._engine === 'indexeddb') return 'Tersimpan lokal (IndexedDB)';
    if (this._engine === 'localstorage') return 'Tersimpan lokal (Browser)';
    return 'Mode sementara (memori sesi)';
  };

  IdeaStore.prototype.getAll = async function () {
    if (this._db) {
      var rows = await idbReadAll(this._db);
      this._memory = rows.slice();
    }
    return this._memory.map(function (item) {
      return Object.assign({}, item);
    });
  };

  IdeaStore.prototype.put = async function (idea) {
    var record = Object.assign({}, idea);
    if (this._db) {
      await idbPut(this._db, record);
    }

    var replaced = false;
    for (var i = 0; i < this._memory.length; i += 1) {
      if (this._memory[i].id === record.id) {
        this._memory[i] = record;
        replaced = true;
        break;
      }
    }
    if (!replaced) {
      this._memory.unshift(record);
    }

    writeLocalMirror(this._memory);
    safeLocalStorageSet(SEED_FLAG_KEY, '1');
    return Object.assign({}, record);
  };

  IdeaStore.prototype.remove = async function (id) {
    var removed = null;
    for (var i = 0; i < this._memory.length; i += 1) {
      if (this._memory[i].id === id) {
        removed = Object.assign({}, this._memory[i]);
        break;
      }
    }
    if (!removed) return null;

    if (this._db) {
      await idbDelete(this._db, id);
    }

    this._memory = this._memory.filter(function (item) {
      return item.id !== id;
    });

    writeLocalMirror(this._memory);
    safeLocalStorageSet(SEED_FLAG_KEY, '1');
    return removed;
  };

  IdeaStore.prototype.replaceAll = async function (ideas) {
    var cleanCopy = ideas.map(function (item) {
      return Object.assign({}, item);
    });

    if (this._db) {
      await idbReplaceAll(this._db, cleanCopy);
    }

    this._memory = cleanCopy;
    writeLocalMirror(this._memory);
    safeLocalStorageSet(SEED_FLAG_KEY, '1');
    return this.getAll();
  };

  IdeaStore.prototype.loadSamples = async function () {
    var samples = createStarterIdeas();
    return this.replaceAll(samples);
  };

  global.Cutlist = global.Cutlist || {};
  global.Cutlist.IdeaStore = IdeaStore;
})(window);
