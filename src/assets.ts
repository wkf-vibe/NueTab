import { isSafeImageUrl, uid } from './sanitize';

const IDB_PREFIX = 'idb://';

/**
 * 基于 IndexedDB 的本地资产管理器：
 * 支持存储用户上传的大体积壁纸、视频与图标，返回 `idb://<key>` 引用，
 * 彻底解决 localStorage / storage.local 容量限制问题，Chrome 与 Firefox 通用。
 */
export class AssetManager {
  private dbName = 'NueTabDB';
  private storeName = 'assets';
  private db: IDBDatabase | null = null;
  private ready: Promise<void>;
  private objectUrls = new Map<string, string>();
  private inFlight = new Map<string, Promise<string | null>>();

  constructor() {
    this.ready = this.init();
  }

  private init(): Promise<void> {
    if (typeof indexedDB === 'undefined') return Promise.resolve();
    return new Promise((resolve) => {
      try {
        const req = indexedDB.open(this.dbName, 1);
        req.onupgradeneeded = (e) => {
          const db = (e.target as IDBOpenDBRequest).result;
          if (!db.objectStoreNames.contains(this.storeName)) {
            db.createObjectStore(this.storeName);
          }
        };
        req.onsuccess = (e) => {
          this.db = (e.target as IDBOpenDBRequest).result;
          resolve();
        };
        req.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  async saveBlob(blob: Blob, prefix = 'asset'): Promise<string> {
    await this.ready;
    if (!this.db) {
      return this.blobToDataUrl(blob);
    }
    const key = `${prefix}_${uid()}`;
    return new Promise((resolve, reject) => {
      try {
        const tx = this.db!.transaction(this.storeName, 'readwrite');
        tx.objectStore(this.storeName).put(blob, key);
        tx.oncomplete = () => resolve(`${IDB_PREFIX}${key}`);
        tx.onerror = () => reject(tx.error);
      } catch (err) {
        reject(err);
      }
    });
  }

  async getBlob(idbUrl: string): Promise<Blob | null> {
    if (!idbUrl.startsWith(IDB_PREFIX)) return null;
    await this.ready;
    if (!this.db) return null;
    const key = idbUrl.slice(IDB_PREFIX.length);
    return new Promise((resolve) => {
      try {
        const req = this.db!.transaction(this.storeName, 'readonly').objectStore(this.storeName).get(key);
        req.onsuccess = () => resolve(req.result instanceof Blob ? req.result : null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  async resolveUrl(url: string): Promise<string | null> {
    if (!url) return null;
    if (url.startsWith(IDB_PREFIX)) {
      const cached = this.objectUrls.get(url);
      if (cached) return cached;
      const pending = this.inFlight.get(url);
      if (pending) return pending;

      const task = this.getBlob(url)
        .then((blob) => {
          if (!blob) return null;
          const existing = this.objectUrls.get(url);
          if (existing) return existing;
          const objUrl = URL.createObjectURL(blob);
          this.objectUrls.set(url, objUrl);
          return objUrl;
        })
        .finally(() => {
          this.inFlight.delete(url);
        });
      this.inFlight.set(url, task);
      return task;
    }
    return isSafeImageUrl(url) ? url : null;
  }

  revokeCache(): void {
    this.objectUrls.forEach((objUrl) => URL.revokeObjectURL(objUrl));
    this.objectUrls.clear();
  }

  loadImg(imgEl: HTMLImageElement | null, url: string | null, letterEl?: HTMLElement | null): void {
    if (!url || !imgEl) return;
    if (letterEl) letterEl.style.display = 'flex';
    imgEl.style.display = 'none';

    const applySrc = (src: string) => {
      imgEl.onload = () => {
        if (letterEl) letterEl.style.display = 'none';
        imgEl.style.display = 'block';
      };
      imgEl.onerror = () => {
        imgEl.style.display = 'none';
        if (letterEl) letterEl.style.display = 'flex';
      };
      imgEl.src = src;
    };

    if (url.startsWith(IDB_PREFIX)) {
      void this.resolveUrl(url).then((resolved) => {
        if (resolved) applySrc(resolved);
      });
      return;
    }

    if (isSafeImageUrl(url)) {
      applySrc(url);
    }
  }

  async count(): Promise<number> {
    await this.ready;
    if (!this.db) return 0;
    return new Promise((resolve) => {
      try {
        const req = this.db!.transaction(this.storeName, 'readonly').objectStore(this.storeName).count();
        req.onsuccess = () => resolve(req.result || 0);
        req.onerror = () => resolve(0);
      } catch {
        resolve(0);
      }
    });
  }

  async clear(): Promise<void> {
    await this.ready;
    this.objectUrls.forEach((objUrl) => URL.revokeObjectURL(objUrl));
    this.objectUrls.clear();
    if (!this.db) return;
    return new Promise((resolve) => {
      try {
        const tx = this.db!.transaction(this.storeName, 'readwrite');
        tx.objectStore(this.storeName).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  private blobToDataUrl(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }
}

export const assetManager = new AssetManager();
