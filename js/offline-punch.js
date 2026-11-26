/**
 * SATRIA Offline Punch
 * Local queue for attendance captured during network downtime.
 * Does not replace the existing online punch flow.
 */
const SatriaOfflinePunch = (() => {
  const DB_NAME = 'satria-offline';
  const DB_VERSION = 1;
  const STORE_PENDING = 'pending-punches';
  const STORE_CACHE = 'offline-cache';
  let syncPromise = null;

  function openDB() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) {
        reject(new Error('IndexedDB tidak disokong pada peranti ini.'));
        return;
      }

      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;

        if (!db.objectStoreNames.contains(STORE_PENDING)) {
          const store = db.createObjectStore(STORE_PENDING, {
            keyPath: 'offline_id'
          });
          store.createIndex('user_id', 'user_id', { unique: false });
          store.createIndex('created_at', 'created_at', { unique: false });
          store.createIndex('sync_status', 'sync_status', { unique: false });
        }

        if (!db.objectStoreNames.contains(STORE_CACHE)) {
          db.createObjectStore(STORE_CACHE, {
            keyPath: 'key'
          });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  function requestToPromise(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  function makeId() {
    if (window.crypto?.randomUUID) {
      return window.crypto.randomUUID();
    }

    return `offline-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  async function savePending({ record, selfieBlob = null }) {
    if (!record?.user_id || !record?.punch_type || !record?.tarikh) {
      throw new Error('Rekod offline tidak lengkap.');
    }

    const existing = await getPending(record.user_id);
    const duplicate = existing.some((item) =>
      item.record?.tarikh === record.tarikh &&
      item.punch_type === record.punch_type
    );

    if (duplicate) {
      throw new Error('Punch ini sudah disimpan offline dan sedang menunggu sync.');
    }

    const db = await openDB();

    try {
      const transaction = db.transaction(STORE_PENDING, 'readwrite');
      const store = transaction.objectStore(STORE_PENDING);

      const item = {
        offline_id: makeId(),
        user_id: record.user_id,
        punch_type: record.punch_type,
        record: {
          ...record,
          selfie_url: null
        },
        selfie_blob: selfieBlob,
        created_at: new Date().toISOString(),
        sync_status: 'pending',
        sync_attempts: 0,
        last_error: null
      };

      await requestToPromise(store.add(item));
      return item;
    } finally {
      db.close();
    }
  }

  async function getPending(userId = null) {
    const db = await openDB();

    try {
      const transaction = db.transaction(STORE_PENDING, 'readonly');
      const store = transaction.objectStore(STORE_PENDING);
      const items = await requestToPromise(store.getAll());

      return items
        .filter((item) =>
          item.sync_status === 'pending' &&
          (!userId || item.user_id === userId)
        )
        .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    } finally {
      db.close();
    }
  }

  async function removePending(offlineId) {
    const db = await openDB();

    try {
      const transaction = db.transaction(STORE_PENDING, 'readwrite');
      await requestToPromise(
        transaction.objectStore(STORE_PENDING).delete(offlineId)
      );
    } finally {
      db.close();
    }
  }

async function updatePending(offlineId, changes = {}) {
const db = await openDB();

try {
  const transaction = db.transaction(STORE_PENDING, 'readwrite');
  const store = transaction.objectStore(STORE_PENDING);
  const item = await requestToPromise(store.get(offlineId));

  if (!item) {
    throw new Error('Rekod pending offline tidak dijumpai.');
  }

  Object.assign(item, changes);
  await requestToPromise(store.put(item));
  return item;
} finally {
  db.close();
}
}

  async function markError(offlineId, error) {
    const db = await openDB();

    try {
      const transaction = db.transaction(STORE_PENDING, 'readwrite');
      const store = transaction.objectStore(STORE_PENDING);
      const item = await requestToPromise(store.get(offlineId));

      if (!item) return;

      item.sync_status = 'pending';
      item.sync_attempts = (item.sync_attempts || 0) + 1;
      item.last_error = error?.message || String(error);
      item.last_attempt_at = new Date().toISOString();

      await requestToPromise(store.put(item));
    } finally {
      db.close();
    }
  }

  async function setCache(key, value) {
    const db = await openDB();

    try {
      const transaction = db.transaction(STORE_CACHE, 'readwrite');
      await requestToPromise(
        transaction.objectStore(STORE_CACHE).put({
          key,
          value,
          cached_at: new Date().toISOString()
        })
      );
    } finally {
      db.close();
    }
  }

  async function getCache(key) {
    const db = await openDB();

    try {
      const transaction = db.transaction(STORE_CACHE, 'readonly');
      const item = await requestToPromise(
        transaction.objectStore(STORE_CACHE).get(key)
      );

      return item || null;
    } finally {
      db.close();
    }
  }

  async function countPending(userId = null) {
    const items = await getPending(userId);
    return items.length;
  }

    /**
   * Rekod offline disahkan semula di server semasa sync: jarak dikira daripada koordinat
   * rekod terhadap lokasi sekolah terkini. Jika di luar radius, status dipaksa 'luar_radius'.
   */
  async function revalidateRecord(record) {
    try {
      const { data: locations } = await satriaDB.getActiveLocationsForOfflinePunch();
      const target = (locations || []).find((l) => l.id === record.location_id);
      if (!target || !Number.isFinite(record.latitude) || !Number.isFinite(record.longitude)) {
        return record;
      }

      const distance = Math.round(SatriaGeofencing.calculateDistance(
        record.latitude, record.longitude, target.latitude, target.longitude
      ));
      const outside = distance > target.radius_meter;

      return {
        ...record,
        distance,
        status: outside ? 'luar_radius' : record.status,
        approval_type: outside && record.punch_type === 'keluar_sekolah'
          ? 'offline_luar_kawasan'
          : 'offline'
      };
    } catch (err) {
      console.warn('Semakan semula rekod offline dilangkau:', err);
      return record;
    }
  }

  async function syncPending(userId = null) {
    if (syncPromise) {
      return syncPromise;
    }

    syncPromise = (async () => {
      if (!navigator.onLine) {
        return { synced: 0, failed: 0, remaining: await countPending(userId) };
      }

      const items = await getPending(userId);
      let synced = 0;
      let failed = 0;

      for (const item of items) {
        try {
          const check = await satriaDB.getAttendanceForOfflineSync(
            item.user_id,
            item.record.tarikh
          );

          if (check.error) {
            throw new Error('Gagal menyemak rekod kehadiran sedia ada.');
          }

          const duplicate = check.data.some(
            (record) => record.punch_type === item.punch_type
          );

          if (duplicate) {
            await removePending(item.offline_id);
            synced++;
            continue;
          }

          let selfieUrl = item.record.selfie_url || null;

          if (!selfieUrl && item.selfie_blob) {
            selfieUrl = await satriaDB.uploadSelfie(
              item.user_id,
              item.selfie_blob
            );

            if (!selfieUrl) {
              throw new Error('Gagal memuat naik selfie offline.');
            }

            item.record.selfie_url = selfieUrl;

            await updatePending(item.offline_id, {
              record: item.record
            });
          }

          const verified = await revalidateRecord(item.record);

          const { data: syncedRecord, error } = await satriaDB.createAttendance({
            ...verified,
            is_offline: true,
            approval_type: verified.approval_type || 'offline',
            approval_status: 'pending',
            selfie_url: selfieUrl
          });

          if (error) {
            throw new Error('Gagal menyelaraskan rekod kehadiran offline.');
          }

          await removePending(item.offline_id);
          synced++;
          if (syncedRecord?.id) {
            try {
              const session = SatriaAuth.getSession();
              const response = await fetch(`${window.location.origin}/api/admin/users?action=offline-outage-sync`, {
                method: 'POST',
                cache: 'no-store',
                headers: {
                  'Content-Type': 'application/json',
                  'x-satria-session': session?.token || ''
                },
                body: JSON.stringify({ attendance_id: syncedRecord.id })
              });
              const result = await response.json().catch(() => ({}));
              if (!response.ok) {
                throw new Error(result.error || 'Gagal menyemak pengisytiharan gangguan rangkaian.');
              }
            } catch (error) {
              console.warn('Punch offline telah diselaraskan tetapi status gangguan automatik gagal disemak:', error);
            }
          }
        } catch (error) {
          failed++;
          await markError(item.offline_id, error);
        }
      }

      return {
        synced,
        failed,
        remaining: await countPending(userId)
      };
    })();

    try {
      return await syncPromise;
    } finally {
      syncPromise = null;
    }
  }

  async function cachePunchContext(userId, context) {
    if (!userId || !context) {
      throw new Error('Konteks punch tidak lengkap.');
    }

    return setCache(`punch-context:${userId}`, {
      ...context,
      user_id: userId
    });
  }

  async function getPunchContext(userId) {
    const cached = await getCache(`punch-context:${userId}`);
    if (!cached?.value || !cached.cached_at) return null;

    const age = Date.now() - new Date(cached.cached_at).getTime();
    const maxAge = 96 * 60 * 60 * 1000;

    if (!Number.isFinite(age) || age < 0 || age > maxAge) {
      return null;
    }

    return cached.value;
  }

  return {
    savePending,
    getPending,
    removePending,
updatePending,
    markError,
    setCache,
    getCache,
    countPending,
      syncPending,
    revalidateRecord,
    cachePunchContext,
    getPunchContext
  };
})();

window.SatriaOfflinePunch = SatriaOfflinePunch;
