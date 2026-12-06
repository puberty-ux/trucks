/* Saving files outside the app: backups and exports.
   Windows app → Documents\Tractor Parts\{Backups,Exports}, or a folder the owner picks
   Android app → a folder the owner picks (phone, SD card, USB…), otherwise
                 Documents/TractorParts/{Backups,Exports} (or the app's own folder)
   Browser     → the Downloads folder */
(function (root) {
  'use strict';
  const cap = root.Capacitor && root.Capacitor.isNativePlatform && root.Capacitor.isNativePlatform() ? root.Capacitor : null;
  const nat = root.tpNative || null;
  const F = { kind: cap ? 'android' : nat ? 'win' : 'web' };
  const P = cap ? cap.Plugins : {};
  // Our own Android plugin (mobile/native/TractorFilesPlugin.java): folder and file pickers.
  const SF = cap && (P.TractorFiles || (cap.isPluginAvailable && cap.isPluginAvailable('TractorFiles') && cap.registerPlugin ? cap.registerPlugin('TractorFiles') : null));
  const FOLDERS = ['Backups', 'Exports'];
  const TREE_KEY = 'tp-backup-dir';
  let dir = null;

  const store = {
    get() { try { return JSON.parse(localStorage.getItem(TREE_KEY) || 'null'); } catch (_) { return null; } },
    set(v) { try { if (v) localStorage.setItem(TREE_KEY, JSON.stringify(v)); else localStorage.removeItem(TREE_KEY); } catch (_) { /* ignore */ } },
  };
  const tree = () => (SF ? store.get() : null);

  async function androidDir() {
    if (dir) return dir;
    try { if (P.Filesystem.requestPermissions) await P.Filesystem.requestPermissions(); } catch (_) { /* Android 11+ needs none */ }
    for (const d of ['DOCUMENTS', 'EXTERNAL']) {
      try {
        await P.Filesystem.writeFile({ path: 'TractorParts/.tparts', data: 'ok', directory: d, encoding: 'utf8', recursive: true });
        dir = d; return d;
      } catch (_) { /* try the next place */ }
    }
    dir = 'DATA'; return dir;
  }
  const androidDefault = d => (d === 'DOCUMENTS' ? 'Documents/TractorParts' : d === 'EXTERNAL' ? 'Android/data/af.tractorparts.app/files/TractorParts' : 'Tractor Parts');
  function download(name, text, mime) {
    const url = URL.createObjectURL(new Blob([text], { type: mime || 'application/octet-stream' }));
    const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  }
  const ok = f => { if (!FOLDERS.includes(f)) throw new Error('bad folder'); return f; };
  const cancelled = e => /cancel/i.test(String(e && (e.code || e.message || e)));

  /** Where files go now: { label, custom, missing } */
  F.place = async () => {
    if (F.kind === 'win') {
      if (nat.place) { const p = await nat.place(); return { label: p.dir, custom: p.custom, missing: p.missing }; }
      return { label: await nat.where(), custom: false };
    }
    if (F.kind === 'android') { const tr = tree(); return tr ? { label: tr.label, custom: true } : { label: androidDefault(await androidDir()), custom: false }; }
    return { label: 'Downloads', custom: false };
  };
  F.where = async () => (await F.place()).label;

  /** Choosing the backup folder */
  F.canPick = (F.kind === 'win' && !!(nat && nat.pickFolder)) || !!SF;
  F.pickFolder = async title => {
    if (F.kind === 'win') return nat.pickFolder(title);
    try {
      const r = await SF.pickFolder();
      const v = { uri: r.uri, label: r.label || r.uri };
      await SF.write({ tree: v.uri, folder: 'Backups', name: '.tparts', data: 'ok', mime: 'text/plain' }); // can we really write here?
      store.set(v); return v.label;
    } catch (e) { if (cancelled(e)) return null; throw e; }
  };
  F.resetFolder = async () => { if (F.kind === 'win') return nat.resetFolder(); store.set(null); return F.where(); };

  /** Save a text file; returns where it went. */
  F.save = async (folder, name, text, mime) => {
    ok(folder);
    if (F.kind === 'win') return nat.saveTo(folder, name, text);
    if (F.kind === 'android') {
      const tr = tree();
      if (tr) { await SF.write({ tree: tr.uri, folder, name, data: text, mime: mime || 'application/octet-stream' }); return `${tr.label}/${folder}/${name}`; }
      const d = await androidDir();
      const r = await P.Filesystem.writeFile({ path: `TractorParts/${folder}/${name}`, data: text, directory: d, encoding: 'utf8', recursive: true });
      return r.uri;
    }
    download(name, text, mime); return 'Downloads';
  };
  F.list = async folder => {
    ok(folder);
    if (F.kind === 'win') return nat.list(folder);
    if (F.kind === 'android') {
      const tr = tree();
      try {
        if (tr) return ((await SF.list({ tree: tr.uri, folder })).files || []).filter(f => !f.name.startsWith('.'));
        const d = await androidDir();
        const r = await P.Filesystem.readdir({ path: `TractorParts/${folder}`, directory: d });
        return (r.files || []).map(f => (typeof f === 'string' ? { name: f } : { name: f.name, size: f.size, mtime: f.mtime })).filter(f => !f.name.startsWith('.'));
      } catch (_) { return []; }
    }
    return [];
  };
  F.read = async (folder, name) => {
    ok(folder);
    if (F.kind === 'win') return nat.read(folder, name);
    const tr = tree();
    if (tr) return (await SF.read({ tree: tr.uri, folder, name })).data;
    const d = await androidDir();
    return (await P.Filesystem.readFile({ path: `TractorParts/${folder}/${name}`, directory: d, encoding: 'utf8' })).data;
  };
  F.remove = async (folder, name) => {
    ok(folder);
    if (F.kind === 'win') return nat.remove(folder, name);
    const tr = tree();
    if (tr) return SF.remove({ tree: tr.uri, folder, name });
    const d = await androidDir();
    return P.Filesystem.deleteFile({ path: `TractorParts/${folder}/${name}`, directory: d });
  };

  /** "Save a copy to…": the system Save dialog. Returns where, or null if cancelled. */
  F.canSaveAs = (F.kind === 'win' && !!(nat && nat.saveAs)) || !!SF;
  F.saveAs = async (name, text, mime, title) => {
    if (F.kind === 'win' && nat.saveAs) return nat.saveAs(name, text, title);
    if (SF) { try { await SF.saveAs({ name, data: text, mime: mime || 'application/octet-stream' }); return name; } catch (e) { if (cancelled(e)) return null; throw e; } }
    download(name, text, mime); return 'Downloads';
  };
  /** "Restore from a file…": the system Open dialog. Returns { name, data } or null. */
  F.canOpenFile = (F.kind === 'win' && !!(nat && nat.openFile)) || !!SF;
  F.openFile = async title => {
    if (F.kind === 'win') return nat.openFile(title);
    try { return await SF.openFile(); } catch (e) { if (cancelled(e)) return null; throw e; }
  };

  F.canShare = F.kind === 'android' && !!P.Share;
  /** Android: send a file to WhatsApp, Drive, Bluetooth, a printer app… */
  F.share = async (name, text, title) => {
    if (!F.canShare) { download(name, text); return; }
    const r = await P.Filesystem.writeFile({ path: name, data: text, directory: 'CACHE', encoding: 'utf8' });
    await P.Share.share({ title: title || name, url: r.uri, dialogTitle: title || name });
  };
  F.shareText = async (text, title) => {
    if (F.kind === 'android' && P.Share) return P.Share.share({ title, text, dialogTitle: title });
    try { await navigator.clipboard.writeText(text); } catch (_) { /* ignore */ }
  };
  /** Android: print the receipt in #print-area through the system print screen. */
  F.canPrint = !!SF;
  F.print = opts => SF.print(opts);
  F.canOpenFolder = F.kind === 'win' && !!(nat && nat.openFolder);
  F.openFolder = folder => nat.openFolder(ok(folder));

  root.TractorFiles = F;
})(window);
