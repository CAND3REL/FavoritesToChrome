/**
 * Favorites to Chrome - Background Service Worker
 *
 * Syncs Internet Explorer Favorites Bar to Chromium Bookmarks Bar.
 * Uses a native messaging host to read .url files from the Windows
 * Favorites\Links directory, then mirrors them into the Bookmarks Bar.
 */

const NATIVE_HOST_NAME = 'com.favoritestochrome.reader';
const ALARM_NAME = 'sync-favorites';
const SYNC_INTERVAL_MINUTES = 15;

const STORAGE_MANAGED = 'managedBookmarks';
const STORAGE_LAST_SYNC = 'lastSyncTime';
const STORAGE_LAST_ERROR = 'lastSyncError';
const STORAGE_SYNC_STATUS = 'syncStatus';

let syncInProgress = false;

// --- Lifecycle Events ---

chrome.runtime.onInstalled.addListener(async () => {
  await chrome.alarms.create(ALARM_NAME, {
    delayInMinutes: 0.1,
    periodInMinutes: SYNC_INTERVAL_MINUTES
  });
});

chrome.runtime.onStartup.addListener(() => {
  syncFavorites();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NAME) {
    syncFavorites();
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.action === 'syncNow') {
    syncFavorites()
      .then(() => sendResponse({ success: true }))
      .catch((e) => sendResponse({ success: false, error: e.message }));
    return true;
  }
  if (message.action === 'getStatus') {
    chrome.storage.local
      .get([STORAGE_LAST_SYNC, STORAGE_LAST_ERROR, STORAGE_SYNC_STATUS])
      .then((data) => sendResponse(data));
    return true;
  }
});

// --- Native Messaging ---

function sendNativeMessage(message) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendNativeMessage(NATIVE_HOST_NAME, message, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else {
        resolve(response);
      }
    });
  });
}

// --- Bookmarks Helpers ---

async function getBookmarksBarId() {
  const tree = await chrome.bookmarks.getTree();
  // tree[0] is the root node; its first child is the Bookmarks Bar.
  return tree[0].children[0].id;
}

async function collectBookmarkIds(nodeId) {
  const ids = new Set();
  const subtree = await chrome.bookmarks.getSubTree(nodeId);
  function walk(nodes) {
    for (const node of nodes) {
      ids.add(node.id);
      if (node.children) walk(node.children);
    }
  }
  walk(subtree);
  return ids;
}

// --- Sync Logic ---

/**
 * Builds a flat path-keyed map from the favorites tree returned by the
 * native host. Each entry contains { name, type, url? }.
 */
function buildFavoritesMap(items, parentPath, map) {
  if (!items) return;
  for (const item of items) {
    const path = parentPath ? `${parentPath}/${item.name}` : item.name;
    if (item.type === 'folder') {
      map[path] = { name: item.name, type: 'folder' };
      if (item.children && item.children.length > 0) {
        buildFavoritesMap(item.children, path, map);
      }
    } else if (item.type === 'link') {
      map[path] = { name: item.name, type: 'link', url: item.url };
    }
  }
}

async function syncFavorites() {
  if (syncInProgress) return;
  syncInProgress = true;

  try {
    await chrome.storage.local.set({ [STORAGE_SYNC_STATUS]: 'syncing' });

    // 1. Get favorites from the native host.
    const response = await sendNativeMessage({ action: 'getFavorites' });
    if (!response || !response.success) {
      throw new Error(response ? response.error : 'No response from native host');
    }

    const favorites = response.favorites || [];

    // 2. Determine the Bookmarks Bar ID and which bookmark IDs exist in it.
    const bookmarksBarId = await getBookmarksBarId();
    const existingIds = await collectBookmarkIds(bookmarksBarId);

    // 3. Load our previously-managed bookmark state.
    const stored = await chrome.storage.local.get(STORAGE_MANAGED);
    const oldManaged = stored[STORAGE_MANAGED] || {};

    // Prune any managed entries whose bookmarks no longer exist (e.g. user
    // manually deleted them). Those will be re-created below if the
    // corresponding favorite still exists.
    const validOldManaged = {};
    for (const [path, data] of Object.entries(oldManaged)) {
      if (existingIds.has(data.bookmarkId)) {
        validOldManaged[path] = data;
      }
    }

    // 4. Build the desired state from the current favorites.
    const desiredMap = {};
    buildFavoritesMap(favorites, '', desiredMap);

    // 5. Walk desired items (parents before children) to create or update.
    const newManaged = {};
    const sortedPaths = Object.keys(desiredMap).sort(
      (a, b) => a.split('/').length - b.split('/').length
    );

    for (const path of sortedPaths) {
      const desired = desiredMap[path];
      const existing = validOldManaged[path];

      if (existing) {
        // Bookmark already exists — update URL if changed.
        if (desired.type === 'link' && desired.url !== existing.url) {
          try {
            await chrome.bookmarks.update(existing.bookmarkId, {
              url: desired.url
            });
          } catch (_e) {
            // If update fails, fall through to re-create below.
            continue;
          }
        }
        newManaged[path] = {
          bookmarkId: existing.bookmarkId,
          type: desired.type,
          name: desired.name,
          url: desired.url || null
        };
      } else {
        // New item — determine parent and create.
        const parentPath = path.substring(0, path.lastIndexOf('/'));
        let parentId = bookmarksBarId;
        if (parentPath && newManaged[parentPath]) {
          parentId = newManaged[parentPath].bookmarkId;
        }

        const params = { parentId, title: desired.name };
        if (desired.type === 'link') {
          params.url = desired.url;
        }

        try {
          const created = await chrome.bookmarks.create(params);
          newManaged[path] = {
            bookmarkId: created.id,
            type: desired.type,
            name: desired.name,
            url: desired.url || null
          };
        } catch (e) {
          console.error(`Failed to create bookmark for "${path}":`, e);
        }
      }
    }

    // 6. Remove old managed items that are no longer present in favorites.
    //    Process deepest paths first so children are removed before parents.
    const removePaths = Object.keys(validOldManaged)
      .filter((p) => !desiredMap[p])
      .sort((a, b) => b.split('/').length - a.split('/').length);

    for (const path of removePaths) {
      try {
        const node = validOldManaged[path];
        if (node.type === 'folder') {
          await chrome.bookmarks.removeTree(node.bookmarkId);
        } else {
          await chrome.bookmarks.remove(node.bookmarkId);
        }
      } catch (_e) {
        // Already deleted or moved — nothing to do.
      }
    }

    // 7. Persist the new managed state.
    const added = sortedPaths.filter((p) => !validOldManaged[p]).length;
    const removed = removePaths.length;
    const updated = sortedPaths.filter(
      (p) =>
        validOldManaged[p] &&
        desiredMap[p].type === 'link' &&
        desiredMap[p].url !== validOldManaged[p].url
    ).length;

    console.log(
      `Sync complete: ${added} added, ${updated} updated, ${removed} removed`
    );

    await chrome.storage.local.set({
      [STORAGE_MANAGED]: newManaged,
      [STORAGE_LAST_SYNC]: new Date().toISOString(),
      [STORAGE_LAST_ERROR]: null,
      [STORAGE_SYNC_STATUS]: 'idle'
    });
  } catch (error) {
    console.error('Sync failed:', error);
    await chrome.storage.local.set({
      [STORAGE_LAST_ERROR]: error.message,
      [STORAGE_SYNC_STATUS]: 'error'
    });
  } finally {
    syncInProgress = false;
  }
}
