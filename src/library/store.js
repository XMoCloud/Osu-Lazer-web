(function () {
  const DB_NAME = 'osuMaps';
  const DB_VERSION = 2;
  const STORE_NAME = 'maps';
  const SKIN_STORE = 'skins';

  if (window.osuMapStore) return;

  let dbInstance = null;

  function openDB() {
    if (dbInstance) {
      return Promise.resolve(dbInstance);
    }
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function () {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
        // v2: installed skins (gameplay textures, skin.ini and samples only).
        if (!db.objectStoreNames.contains(SKIN_STORE)) {
          db.createObjectStore(SKIN_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = function () {
        dbInstance = req.result;
        dbInstance.onversionchange = function() {
          dbInstance.close();
          dbInstance = null;
        };
        resolve(dbInstance);
      };
      req.onerror = function () { reject(req.error); };
      req.onblocked = function() {};
    });
  }

  async function saveMap(map) {
    try {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.oncomplete = () => {
          resolve(true);
        };
        tx.onerror = (event) => { reject(event.target.error); };
        tx.onabort = () => reject(tx.error || new Error('Beatmap storage was interrupted. Your browser may be out of space.'));
        const store = tx.objectStore(STORE_NAME);
        store.put(map);
      });
    } catch (err) {
      return Promise.reject(err);
    }
  }

  async function getAllMaps() {
    try {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => { reject(req.error); };
      });
    } catch (err) {
      return Promise.reject(err);
    }
  }

  async function getMap(id) {
    if (!id) return null;
    try {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(id);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => { reject(req.error); };
      });
    } catch (err) {
      return Promise.reject(err);
    }
  }

  /* Generic helpers for the skins store (same promise pattern as maps). */
  async function skinRequest(mode, run) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(SKIN_STORE, mode);
      const req = run(tx.objectStore(SKIN_STORE));
      tx.oncomplete = () => resolve(req?.result ?? null);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('Skin storage was interrupted. Your browser may be out of space.'));
    });
  }
  const saveSkin = skin => skinRequest('readwrite', store => store.put(skin)).then(() => true);
  const getSkin = id => id ? skinRequest('readonly', store => store.get(id)) : Promise.resolve(null);
  const deleteSkin = id => skinRequest('readwrite', store => store.delete(id)).then(() => true);
  // Listing returns metadata only, so the settings menu never loads every texture.
  const getAllSkins = () => skinRequest('readonly', store => store.getAll()).then(list => (list || []).map(({ files, ...meta }) => meta));

  window.osuMapStore = {
    openDB,
    saveMap,
    getAllMaps,
    getMap,
    saveSkin,
    getSkin,
    deleteSkin,
    getAllSkins
  };
})();

