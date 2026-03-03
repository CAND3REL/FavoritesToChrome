# Favorites to Chrome

Syncs Internet Explorer Favorites from the Windows **Favorites Bar** folder into your Chromium-based browser's **Bookmarks Bar** — automatically, every 15 minutes.

## What It Does

This is a **Manifest V3** Chromium extension (with a small native helper) that performs a **one-way sync** from:

```
C:\Users\{USER}\Favorites\Links   (IE Favorites Bar)
```

into:

```
Chromium Bookmarks Bar
```

It reads every `.url` (and `.website`) shortcut file in the Favorites Bar directory — including subfolders — and mirrors them as bookmarks and bookmark folders in your browser's Bookmarks Bar. The sync runs:

- Once on browser startup
- Once when the extension is first installed
- Every **15 minutes** via a background alarm
- On demand via the **Sync Now** button in the extension popup

Only **new**, **changed**, or **deleted** favorites trigger bookmark updates; existing bookmarks you have created manually in the Bookmarks Bar are left untouched.

## How It Works

Chrome extensions cannot access the local filesystem directly, so the extension uses Chrome's [Native Messaging](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging) API to communicate with a small **PowerShell script** that runs on your machine. The flow is:

1. The extension's service worker fires on a 15-minute alarm.
2. It sends a request to the native messaging host (`favorites_reader.bat` / `.ps1`).
3. The PowerShell script enumerates `%USERPROFILE%\Favorites\Links`, parses each `.url` file, and returns a JSON tree of names, URLs, and subfolders.
4. The extension diffs the returned tree against its previously-synced state and creates, updates, or removes bookmarks in the Bookmarks Bar accordingly.

## Requirements

- **Windows 10** or later
- **PowerShell 5.1+** (included with Windows 10)
- A **Chromium-based browser** — Google Chrome, Microsoft Edge, Chromium, Brave, etc.

## Installation

### Step 1 — Load the Extension

1. Download the latest **release ZIP** from the [Releases](../../releases) page and extract it to a permanent location (e.g. `C:\FavoritesToChrome`).
2. Open your browser and navigate to `chrome://extensions/` (or `edge://extensions/`).
3. Enable **Developer mode** (toggle in the top-right corner).
4. Click **Load unpacked** and select the `extension` folder inside the extracted directory.
5. The extension will appear in your toolbar. Note the **Extension ID** shown on its card — you will need it in the next step.

### Step 2 — Install the Native Messaging Host

1. Double-click **`install-host.bat`** (located in the extracted root folder).
2. When prompted, paste the **Extension ID** from Step 1 and press Enter.
3. The script registers the native host for Chrome, Edge, and Chromium in the Windows registry (user-level — no admin rights required).
4. **Restart your browser.**

The first sync will run automatically within a few seconds of the browser restarting.

### Verifying

Click the extension icon in the toolbar. The popup shows:

- **Sync OK** — with the date/time of the last successful sync.
- **Sync Now** button — triggers an immediate sync.
- Any error messages if the native host is unreachable.

## Uninstallation

1. Run **`uninstall-host.bat`** to remove the native host registry entries and manifest file.
2. Remove the extension from `chrome://extensions/`.

## File Structure

```
FavoritesToChrome/
├── extension/                # Chromium extension (load this folder)
│   ├── manifest.json         # Manifest V3 configuration
│   ├── background.js         # Service worker — sync logic & alarms
│   ├── popup.html            # Extension popup UI
│   ├── popup.js              # Popup interaction logic
│   ├── popup.css             # Popup styles
│   └── icons/                # Extension icons (16/48/128 px)
├── host/                     # Native messaging host
│   ├── favorites_reader.bat  # Batch launcher for the PowerShell script
│   └── favorites_reader.ps1  # Reads IE favorites and returns JSON
├── install-host.bat          # Registers the native host (run once)
├── uninstall-host.bat        # Removes the native host registration
└── README.md
```

## Frequently Asked Questions

**Q: Does this sync bookmarks back to IE?**
No. The sync is strictly **one-way**: IE Favorites Bar → Chromium Bookmarks Bar.

**Q: Will it overwrite bookmarks I added manually in Chrome?**
No. The extension only manages bookmarks that it created. Your manually-added bookmarks are never modified or removed.

**Q: Can I change the sync interval?**
Yes — edit `SYNC_INTERVAL_MINUTES` at the top of `extension/background.js` and reload the extension.

**Q: What happens if a favorite is deleted from the IE Favorites Bar?**
On the next sync cycle the corresponding bookmark will be removed from the Bookmarks Bar.

**Q: The extension shows "Specified native messaging host not found".**
Make sure you ran `install-host.bat` with the correct extension ID and restarted your browser. If the problem persists, verify the registry key exists:

```
HKCU\Software\Google\Chrome\NativeMessagingHosts\com.favoritestochrome.reader
```

(Replace `Google\Chrome` with `Microsoft\Edge` or `Chromium` as appropriate.)

## License

MIT
