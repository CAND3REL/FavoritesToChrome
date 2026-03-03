document.addEventListener('DOMContentLoaded', () => {
  const statusEl = document.getElementById('status');
  const lastSyncEl = document.getElementById('last-sync');
  const errorEl = document.getElementById('error');
  const syncBtn = document.getElementById('sync-btn');

  function updateUI(data) {
    if (!data) return;

    const status = data.syncStatus || 'idle';
    const lastSync = data.lastSyncTime;
    const lastError = data.lastSyncError;

    if (status === 'syncing') {
      statusEl.textContent = 'Syncing\u2026';
      statusEl.className = 'status syncing';
      syncBtn.disabled = true;
    } else if (lastError) {
      statusEl.textContent = 'Last sync failed';
      statusEl.className = 'status error';
      syncBtn.disabled = false;
    } else if (lastSync) {
      statusEl.textContent = 'Sync OK';
      statusEl.className = 'status';
      syncBtn.disabled = false;
    } else {
      statusEl.textContent = 'Waiting for first sync\u2026';
      statusEl.className = 'status';
      syncBtn.disabled = false;
    }

    if (lastSync) {
      const d = new Date(lastSync);
      lastSyncEl.textContent = 'Last synced: ' + d.toLocaleString();
    } else {
      lastSyncEl.textContent = 'Never synced yet.';
    }

    if (lastError) {
      errorEl.textContent = lastError;
      errorEl.classList.remove('hidden');
    } else {
      errorEl.classList.add('hidden');
    }
  }

  // Fetch initial status.
  chrome.runtime.sendMessage({ action: 'getStatus' }, updateUI);

  // Manual sync button.
  syncBtn.addEventListener('click', () => {
    syncBtn.disabled = true;
    statusEl.textContent = 'Syncing\u2026';
    statusEl.className = 'status syncing';

    chrome.runtime.sendMessage({ action: 'syncNow' }, () => {
      // Give the background worker a moment, then refresh the UI.
      setTimeout(() => {
        chrome.runtime.sendMessage({ action: 'getStatus' }, updateUI);
      }, 1500);
    });
  });
});
