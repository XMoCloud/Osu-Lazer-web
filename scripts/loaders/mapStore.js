(function () {
  const DB_NAME = 'osuMaps';
  const DB_VERSION = 1;
  const STORE_NAME = 'maps';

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
      };
      req.onsuccess = function () {
        dbInstance = req.result;
        dbInstance.onversionchange = function() {
          dbInstance.close();
          console.warn("A new version of the database is ready. Please reload!");
          dbInstance = null;
        };
        resolve(dbInstance);
      };
      req.onerror = function () {
        console.error('DB open error:', req.error);
        reject(req.error);
      };
      req.onblocked = function() {
        console.warn('DB open blocked');
      };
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
        tx.onerror = (event) => {
          console.error('Transaction error on saveMap:', event.target.error);
          reject(event.target.error);
        };
        const store = tx.objectStore(STORE_NAME);
        store.put(map);
      });
    } catch (err) {
      console.error('Failed to save map:', err);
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
        req.onerror = () => {
          console.error('Transaction error on getAllMaps:', req.error);
          reject(req.error);
        };
      });
    } catch (err) {
      console.error('Failed to get all maps:', err);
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
        req.onerror = () => {
          console.error('Transaction error on getMap:', req.error);
          reject(req.error);
        };
      });
    } catch (err) {
      console.error('Failed to get map:', id, err);
      return Promise.reject(err);
    }
  }

  window.osuMapStore = {
    openDB,
    saveMap,
    getAllMaps,
    getMap
  };
})();
