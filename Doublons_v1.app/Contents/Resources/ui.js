(function (argv) {
  const app = $.NSApplication.sharedApplication;
  $.NSProcessInfo.processInfo.processName = 'Doublons';
  app.setActivationPolicy(0);
  const icon = $.NSImage.alloc.initWithContentsOfFile(argv[0]);
  app.applicationIconImage = icon;
  const fm = $.NSFileManager.defaultManager;
  const nil = () => $();
  const url = p => $.NSURL.fileURLWithPath(p);
  const rect = (x, y, w, h) => $.NSMakeRect(x, y, w, h);
  const read = p => ObjC.unwrap($.NSString.stringWithContentsOfFileEncodingError(p, 4, nil())) || '';
  const base = p => p.split('/').pop() || p;
  const fmt = n => { let i = 0; while (n >= 1000 && i < 4) { n /= 1000; i++; } return n.toFixed(i ? 1 : 0).replace('.', ',') + ' ' + ['o', 'Ko', 'Mo', 'Go', 'To'][i]; };
  const empty = 'Glissez un disque ou des dossiers ici';
  let roots = [], groups = [], rows = [], busy = false, quick = true, adv1 = false, adv2 = false, task, log, out;
  const safe = f => { try { f(); } catch (e) {} };

  const act = fn => ({ types: ['void', ['id']], implementation: () => {
    try { fn(); } catch (e) { status.stringValue = 'Erreur : ' + e.message; }
  } });
  const later = () => view.performSelectorWithObjectAfterDelay('poll:', nil(), 0.3);
  const ask = (msg, info, ok) => {
    const a = $.NSAlert.alloc.init;
    a.messageText = msg;
    a.informativeText = info;
    a.addButtonWithTitle(ok);
    a.addButtonWithTitle('Annuler');
    return Number(a.runModal) === 1000;
  };
  const enable = () => {
    const on = busy || roots.length > 0;
    go.enabled = on;
    goText.stringValue = busy ? 'Annuler' : 'Analyser';
    safe(() => { gob.fillColor = busy ? $.NSColor.systemRedColor : $.NSColor.controlAccentColor; });
    gob.alphaValue = goText.alphaValue = go.alphaValue = 1;
    [choose, reset, hid, seg, mode].forEach(c => { c.enabled = !busy; });
    [pick, none, show, csv, trash].forEach(c => { c.enabled = !busy && groups.length > 0; });
    safe(() => layout());
  };
  const rebuild = () => {
    groups = groups.filter(g => g.f.length > 1);
    rows = [];
    groups.forEach(g => {
      rows.push({ head: fmt(g.s) + ' × ' + g.f.length + ' — ' + base(g.f[0].p) });
      g.f.forEach(f => rows.push(f));
    });
    table.reloadData;
    enable();
  };
  const summary = () => groups.length
    ? groups.length + (quick ? ' groupe(s) probable(s) · ' : ' groupe(s) · ') + fmt(groups.reduce((t, g) => t + g.s * (g.f.length - 1), 0)) + ' en double'
    : 'Aucun doublon trouvé';
  const take = paths => {
    if (!paths.length || busy) return;
    roots = Array.from(new Set(roots.concat(paths)));
    title.stringValue = roots.map(base).join(', ');
    groups = [];
    rebuild();
    bar.doubleValue = 0;
    percent.stringValue = '';
    status.stringValue = 'Prêt à analyser';
  };
  const dropped = info => ObjC.deepUnwrap(info.draggingPasteboard.propertyListForType('NSFilenamesPboardType')) || [];
  const glow = on => { box.borderColor = on ? $.NSColor.systemBlueColor : $.NSColor.tertiaryLabelColor; };
  const enter = () => { glow(!busy); return busy ? 0 : 1; };
  const intact = (f, size) => {
    const a = fm.attributesOfItemAtPathError(f.p, nil());
    return !a.isNil() && Number(ObjC.unwrap(a.objectForKey('NSFileSize'))) === size
      && Math.floor(a.objectForKey('NSFileModificationDate').timeIntervalSince1970) === f.m;
  };
  const mark = fn => { groups.forEach(g => g.f.forEach((f, i) => { f.on = fn(i); })); table.reloadData; };
  const id = column => ObjC.unwrap(column.identifier);
  const reveal = r => { if (r && r.p) $.NSWorkspace.sharedWorkspace.activateFileViewerSelectingURLs($([url(r.p)])); };

  ObjC.registerSubclass({
    name: 'DupView',
    superclass: 'NSView',
    methods: {
      'draggingEntered:': { types: ['unsigned long', ['id']], implementation: enter },
      'draggingUpdated:': { types: ['unsigned long', ['id']], implementation: enter },
      'draggingExited:': { types: ['void', ['id']], implementation: () => glow(false) },
      'performDragOperation:': { types: ['bool', ['id']], implementation: info => { glow(false); take(dropped(info)); return true; } },
      'numberOfRowsInTableView:': { types: ['long', ['id']], implementation: () => rows.length },
      'tableView:objectValueForTableColumn:row:': { types: ['id', ['id', 'id', 'long']], implementation: (t, column, i) => {
        const r = rows[i], c = id(column);
        if (c === 'on') return $(r.on ? 1 : 0);
        if (c === 'find') return $(0);
        if (c === 'date') return $(r.head ? '' : new Date(r.m * 1000).toLocaleDateString('fr-FR'));
        return $(r.head || '      ' + r.p);
      } },
      'tableView:setObjectValue:forTableColumn:row:': { types: ['void', ['id', 'id', 'id', 'long']], implementation: (t, value, column, i) => {
        if (rows[i].head) return;
        if (id(column) === 'find') reveal(rows[i]);
        else rows[i].on = Boolean(value.boolValue);
      } },
      'tableView:willDisplayCell:forTableColumn:row:': { types: ['void', ['id', 'id', 'id', 'long']], implementation: (t, cell, column, i) => {
        const head = Boolean(rows[i].head);
        const c = id(column);
        if (c === 'on' || c === 'find') { cell.transparent = head; cell.enabled = !head; }
        else cell.font = head ? $.NSFont.boldSystemFontOfSize(12) : $.NSFont.systemFontOfSize(12);
      } },
      'choose:': act(() => {
        const p = $.NSOpenPanel.openPanel;
        p.canChooseDirectories = true;
        p.canChooseFiles = false;
        p.allowsMultipleSelection = true;
        if (Number(p.runModal) === 1) take(ObjC.deepUnwrap(p.URLs.valueForKey('path')));
      }),
      'reset:': act(() => {
        roots = []; groups = [];
        title.stringValue = empty;
        status.stringValue = '';
        bar.indeterminate = false;
        bar.doubleValue = 0;
        percent.stringValue = '';
        hid.state = 0;
        seg.selectedSegment = 0;
        mode.selectedSegment = 0;
        win.level = 3;
        rebuild();
      }),
      'noop:': act(() => {}),
      'adv1:': act(() => { adv1 = !adv1; applyMin(); layout(); }),
      'adv2:': act(() => { adv2 = !adv2; applyMin(); layout(); }),
      'windowDidResize:': { types: ['void', ['id']], implementation: () => safe(layout) },
      'scan:': act(() => {
        if (busy) { task.terminate; return; }
        const stamp = ObjC.unwrap($.NSTemporaryDirectory()) + 'doublons-' + Date.now();
        log = stamp + '.log';
        out = stamp + '.json';
        fm.createFileAtPathContentsAttributes(log, nil(), nil());
        task = $.NSTask.alloc.init;
        task.launchPath = argv[1];
        quick = Number(mode.selectedSegment) === 0;
        task.arguments = $(['--scan', JSON.stringify({ roots, out, quick, hidden: Number(hid.state) === 1, min: [1, 1e6, 1e8][Number(seg.selectedSegment)] })]);
        task.standardOutput = $.NSFileHandle.fileHandleForWritingAtPath(log);
        task.launch;
        busy = true;
        groups = [];
        rebuild();
        bar.indeterminate = true;
        bar.startAnimation(nil());
        status.stringValue = 'Exploration…';
        later();
      }),
      'poll:': act(() => {
        const running = task.isRunning;
        const lines = read(log).split('\n');
        const line = lines.filter(l => l.startsWith('P ')).pop();
        if (line) {
          const [, pct, ...msg] = line.split(' ');
          bar.indeterminate = Number(pct) < 0;
          if (Number(pct) >= 0) bar.doubleValue = Number(pct);
          status.stringValue = msg.join(' ');
          percent.stringValue = Number(pct) < 0 ? '' : pct + ' %';
        }
        if (running) { later(); return; }
        busy = false;
        bar.indeterminate = false;
        if (!lines.includes('FIN')) { status.stringValue = 'Analyse interrompue'; enable(); return; }
        const r = JSON.parse(read(out));
        fm.removeItemAtPathError(out, nil());
        groups = r.groups;
        rebuild();
        bar.doubleValue = 100;
        percent.stringValue = '100 %';
        status.stringValue = summary() + ' · ' + r.files + ' fichiers analysés'
          + (r.errors ? ' · ' + r.errors + ' illisibles' : '') + (r.cloud ? ' · ' + r.cloud + ' iCloud ignorés' : '');
        win.level = 0;
        app.requestUserAttention(10);
      }),
      'pick:': act(() => mark(i => i > 0)),
      'none:': act(() => mark(() => false)),
      'show:': act(() => {
        reveal(rows[Number(table.selectedRow)]);
      }),
      'row:': act(() => reveal(rows[Number(table.clickedRow)])),
      'csv:': act(() => {
        const p = $.NSSavePanel.savePanel;
        p.nameFieldStringValue = 'doublons.csv';
        if (Number(p.runModal) !== 1) return;
        const text = '\ufeffgroupe;taille_octets;chemin\n' + groups.map((g, i) =>
          g.f.map(f => (i + 1) + ';' + g.s + ';"' + f.p.replace(/"/g, '""') + '"').join('\n')).join('\n');
        $(text).writeToFileAtomicallyEncodingError(p.URL.path, true, 4, nil());
      }),
      'trash:': act(() => {
        const n = rows.filter(r => r.on).length;
        if (!n || !ask('Mettre ' + n + ' fichier(s) à la Corbeille ?', (quick ? 'Attention : seuls le nom et la taille ont été comparés, pas le contenu. ' : '') + 'Au moins une copie de chaque groupe sera conservée.', 'Mettre à la Corbeille')) return;
        let moved = 0, refused = 0;
        groups.forEach(g => {
          const chosen = g.f.filter(f => f.on).length;
          if (!chosen) return;
          if (!g.f.some(f => !f.on && intact(f, g.s))) { refused += chosen; return; }
          g.f = g.f.filter(f => {
            if (!f.on) return true;
            if (intact(f, g.s) && fm.trashItemAtURLResultingItemURLError(url(f.p), nil(), nil())) { moved++; return false; }
            refused++;
            return true;
          });
        });
        rebuild();
        status.stringValue = moved + ' à la Corbeille' + (refused ? ' · ' + refused + ' refusé(s)' : '') + ' · ' + summary();
      }),
      'windowWillClose:': { types: ['void', ['id']], implementation: () => { if (busy) task.terminate; $.exit(0); } },
    },
  });

  const win = $.NSWindow.alloc.initWithContentRectStyleMaskBackingDefer(rect(0, 0, 760, 600), 15, 2, false);
  win.title = 'Doublons';
  const view = $.DupView.alloc.initWithFrame(rect(0, 0, 760, 600));
  const add = (v, x, y, w, h) => { v.frame = rect(x, y, w, h); view.addSubview(v); return v; };
  const label = (s, x, y, w, h, size, center) => {
    const t = add($.NSTextField.labelWithString(s), x, y, w, h);
    t.font = size > 14 ? $.NSFont.boldSystemFontOfSize(size) : $.NSFont.systemFontOfSize(size);
    t.lineBreakMode = 5;
    if (center) t.alignment = 2;
    return t;
  };
  const button = (s, action, x, y, w) => add($.NSButton.buttonWithTitleTargetAction(s, view, action), x, y, w, 32);

  const logo = $.NSImageView.alloc.initWithFrame(rect(0, 0, 52, 52));
  logo.image = icon;
  logo.unregisterDraggedTypes;
  add(logo, 0, 0, 52, 52);
  const t1 = label('Doublons', 0, 0, 300, 30, 22);
  const t2 = label('Trouver les fichiers identiques sur un disque ou dans des dossiers', 0, 0, 480, 18, 12);
  const reset = button('Réinitialiser', 'reset:', 0, 0, 126);

  const box = $.NSBox.alloc.initWithFrame(rect(0, 0, 720, 84));
  box.boxType = 4;
  box.titlePosition = 0;
  box.cornerRadius = 14;
  box.borderWidth = 2;
  glow(false);
  view.addSubview(box);
  const title = label(empty, 0, 0, 688, 24, 17, true);

  const choose = button('Choisir un disque ou un dossier…', 'choose:', 0, 0, 260);
  const modeLbl = label('Analyse :', 0, 0, 70, 18, 13);
  const mode = add($.NSSegmentedControl.segmentedControlWithLabelsTrackingModeTargetAction($(['Nom + taille', 'Contenu (plus sûr)']), 0, view, 'noop:'), 0, 0, 320, 28);
  mode.selectedSegment = 0;

  const gob = $.NSBox.alloc.initWithFrame(rect(0, 0, 100, 54));
  gob.boxType = 4;
  gob.titlePosition = 0;
  gob.cornerRadius = 12;
  gob.borderWidth = 0;
  safe(() => { gob.fillColor = $.NSColor.controlAccentColor; });
  view.addSubview(gob);
  const goText = label('Analyser', 0, 0, 100, 28, 21, true);
  goText.textColor = $.NSColor.whiteColor;
  const go = add($.NSButton.buttonWithTitleTargetAction('', view, 'scan:'), 0, 0, 100, 54);
  go.bordered = false;

  const link = (s, action) => {
    const b = $.NSButton.buttonWithTitleTargetAction(s, view, action);
    b.bordered = false;
    b.font = $.NSFont.systemFontOfSize(13);
    b.alignment = 0;
    return add(b, 0, 0, 200, 20);
  };
  const link1 = link('▸ Options avancées', 'adv1:');
  const hid = add($.NSButton.checkboxWithTitleTargetAction('Fichiers cachés', view, 'noop:'), 0, 0, 130, 20);
  const seg = add($.NSSegmentedControl.segmentedControlWithLabelsTrackingModeTargetAction($(['Tous', '> 1 Mo', '> 100 Mo']), 0, view, 'noop:'), 0, 0, 230, 28);
  seg.selectedSegment = 0;

  const status = label('', 0, 0, 720, 18, 12);
  const bar = add($.NSProgressIndicator.alloc.initWithFrame(rect(0, 0, 644, 14)), 0, 0, 644, 14);
  bar.indeterminate = false;
  bar.maxValue = 100;
  const percent = label('', 0, 0, 74, 20, 15, true);

  const scroll = add($.NSScrollView.alloc.initWithFrame(rect(0, 0, 720, 244)), 0, 0, 720, 244);
  const table = $.NSTableView.alloc.initWithFrame(rect(0, 0, 720, 244));
  safe(() => { table.intercellSpacing = $.NSMakeSize(4, 2); });
  safe(() => { table.style = 4; });
  table.columnAutoresizingStyle = 0;
  const column = (key, name, width, cell) => {
    const c = $.NSTableColumn.alloc.initWithIdentifier(key);
    c.headerCell.stringValue = name;
    c.width = width;
    if (cell) c.dataCell = cell;
    else { c.editable = false; c.dataCell.lineBreakMode = 5; }
    table.addTableColumn(c);
    return c;
  };
  const check = $.NSButtonCell.alloc.init;
  check.setButtonType(3);
  check.title = '';
  column('on', '', 28, check);
  const find = $.NSButtonCell.alloc.init;
  find.setButtonType(7);
  find.setBezelStyle(1);
  find.controlSize = 1;
  find.font = $.NSFont.systemFontOfSize(11);
  find.title = 'Afficher';
  find.target = view;
  find.action = 'row:';
  const pathCol = column('path', 'Fichier', 480);
  column('find', 'Finder', 84, find);
  column('date', 'Modifié', 84);
  table.target = view;
  table.doubleAction = 'row:';
  table.usesAlternatingRowBackgroundColors = true;
  table.dataSource = view;
  table.delegate = view;
  scroll.documentView = table;
  scroll.hasVerticalScroller = true;

  const pick = button('Cocher les doublons', 'pick:', 0, 0, 170);
  const none = button('Tout décocher', 'none:', 0, 0, 128);
  const show = button('Afficher', 'show:', 0, 0, 100);
  const csv = button('Exporter CSV', 'csv:', 0, 0, 126);
  const trash = button('Mettre à la Corbeille', 'trash:', 0, 0, 180);
  const link2 = link('▸ Options avancées', 'adv2:');
  const ver = label('v1', 0, 0, 40, 18, 12);
  ver.textColor = $.NSColor.secondaryLabelColor;
  enable();

  const applyMin = () => {
    const need = 524 + (adv1 ? 38 : 0) + (adv2 ? 38 : 0);
    safe(() => { win.contentMinSize = $.NSMakeSize(760, need); });
    safe(() => {
      const dh = need - Number(view.bounds.size.height);
      if (dh > 0) {
        const f = win.frame;
        win.setFrameDisplay($.NSMakeRect(Number(f.origin.x), Number(f.origin.y) - dh, Number(f.size.width), Number(f.size.height) + dh), true);
      }
    });
  };

  const layout = () => {
    const W = Number(view.bounds.size.width), H = Number(view.bounds.size.height);
    const put = (v, x, top, w, h) => { v.frame = rect(x, H - top - h, w, h); };
    const fit = (v, x, top, w, h) => {
      let tw = 0;
      safe(() => { tw = Math.ceil(Number(v.fittingSize.width)) + 6; });
      const cw = tw > 6 ? Math.min(w, tw) : w;
      put(v, x + Math.floor((w - cw) / 2), top, cw, h);
    };
    const m = 20, iw = W - 2 * m;
    put(logo, m, 16, 52, 52);
    put(t1, 84, 18, 300, 30);
    put(t2, 84, 50, 480, 18);
    put(reset, W - m - 126, 26, 126, 32);
    put(box, m, 84, iw, 84);
    fit(title, m + 16, 114, iw - 32, 24);
    put(choose, m, 182, 260, 32);
    put(modeLbl, 296, 189, 70, 18);
    put(mode, 366, 184, 320, 28);
    put(gob, m, 226, iw, 54);
    fit(goText, m, 239, iw, 28);
    put(go, m, 226, iw, 54);
    link1.title = (adv1 ? '▾ ' : '▸ ') + 'Options avancées';
    put(link1, m, 290, 200, 20);
    let y = 314;
    hid.hidden = seg.hidden = !adv1;
    if (adv1) {
      put(hid, m + 16, y + 4, 130, 20);
      put(seg, m + 160, y, 230, 28);
      y += 38;
    }
    put(status, m, y + 2, iw, 18);
    y += 24;
    put(bar, m, y, iw - 86, 14);
    put(percent, W - m - 74, y - 3, 74, 20);
    y += 26;
    let bottom = H - 14;
    link2.title = (adv2 ? '▾ ' : '▸ ') + 'Options avancées';
    put(link2, m, bottom - 20, 200, 20);
    let vw = 0;
    safe(() => { vw = Math.ceil(Number(ver.fittingSize.width)) + 4; });
    if (!(vw > 4)) vw = 30;
    put(ver, W - m - vw, bottom - 19, vw, 18);
    bottom -= 26;
    [pick, none, show, csv, trash].forEach(b => { b.hidden = !adv2; });
    if (adv2) {
      put(pick, m, bottom - 32, 170, 32);
      put(none, m + 176, bottom - 32, 128, 32);
      put(show, m + 308, bottom - 32, 100, 32);
      put(csv, m + 412, bottom - 32, 126, 32);
      put(trash, W - m - 180, bottom - 32, 180, 32);
      bottom -= 38;
    }
    put(scroll, m, y, iw, Math.max(120, bottom - y));
    const sp = Number(table.intercellSpacing.width) || 3;
    pathCol.width = Math.max(200, Math.floor(iw - 15 - 28 - 84 - 84 - 4 * sp - 4));
  };

  view.registerForDraggedTypes($(['NSFilenamesPboardType']));
  win.contentView = view;
  safe(() => { win.setContentSize($.NSMakeSize(760, 524)); });
  applyMin();
  layout();
  win.delegate = view;
  win.level = 3;
  win.center;
  win.makeKeyAndOrderFront($());
  app.activateIgnoringOtherApps(true);
  app.run;
})
