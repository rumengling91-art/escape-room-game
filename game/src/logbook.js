// FLOODGATE ARCHIVE — the keeper's logbook.
// A journal the player keeps while escaping: every room message is entered
// with the time left, clues are ticked off as they are found, the tide's
// rise is charted, and small achievements mark the way out. It observes
// the room from outside and never touches puzzle state, so a run plays
// exactly the same with or without it. Everything is local: no storage,
// no network, and the log can be downloaded as a plain text file.
(function () {
  'use strict';

  var startedAt = Date.now();
  var entries = [];
  var tideSamples = [];
  var achievements = {};
  var seenMessages = {};

  var CLUES = [
    { id: 'key', label: 'Something brass, hidden low', pattern: /brass|key/i },
    { id: 'oil', label: 'A way to free a stiff lock', pattern: /oil|can/i },
    { id: 'clock', label: 'The hour the tide came in', pattern: /clock|stopped|hour/i },
    { id: 'books', label: 'Three gilded spines among many', pattern: /book|spine|gilded|shelf/i },
    { id: 'painting', label: 'What the keeper painted, in order', pattern: /paint|frame|carved|symbol/i },
    { id: 'hint', label: 'A hint, bought with water', pattern: /hint/i }
  ];
  var foundClues = {};

  var ACHIEVEMENTS = [
    { id: 'first-find', label: 'First find', test: function (s) { return s.found >= 1; } },
    { id: 'half-clues', label: 'Half the room read', test: function (s) { return s.clues >= 3; } },
    { id: 'all-clues', label: 'Every clue in plain sight', test: function (s) { return s.clues >= CLUES.length; } },
    { id: 'first-lock', label: 'One lock down', test: function (s) { return s.locks >= 1; } },
    { id: 'second-lock', label: 'Two locks down', test: function (s) { return s.locks >= 2; } },
    { id: 'escaped', label: 'Out before the tide', test: function (s) { return s.escaped; } },
    { id: 'dry', label: 'Escaped with the room half dry', test: function (s) { return s.escaped && s.water < 50; } },
    { id: 'swift', label: 'Escaped inside three minutes', test: function (s) { return s.escaped && s.elapsed < 180; } }
  ];

  function $(id) { return document.getElementById(id); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function clockText(totalSeconds) {
    totalSeconds = Math.max(0, Math.round(totalSeconds));
    return Math.floor(totalSeconds / 60) + ':' + pad(totalSeconds % 60);
  }
  function timerLeft() {
    var el = $('timer');
    if (!el) return null;
    var parts = el.textContent.trim().split(':');
    if (parts.length !== 2) return null;
    var value = Number(parts[0]) * 60 + Number(parts[1]);
    return isNaN(value) ? null : value;
  }
  function locksOpen() {
    var el = $('locksNum');
    if (!el) return 0;
    var match = el.textContent.match(/(\d+)\s*\/\s*3/);
    return match ? Number(match[1]) : 0;
  }
  function waterLevel() {
    var fill = $('waterfill');
    if (fill && fill.style.height) {
      var pct = parseFloat(fill.style.height);
      if (!isNaN(pct)) return pct;
    }
    var bar = $('waterbar');
    if (bar) {
      var inner = bar.firstElementChild;
      if (inner && inner.style.width) {
        var width = parseFloat(inner.style.width);
        if (!isNaN(width)) return width;
      }
    }
    return null;
  }
  function isEscaped() {
    var win = $('win');
    return !!(win && win.style.display !== 'none' && win.offsetParent !== null);
  }
  function seedText() {
    var params = new URLSearchParams(location.search);
    return params.get('seed') || 'random';
  }

  // ---- styles ---------------------------------------------------------------
  var style = document.createElement('style');
  style.textContent = [
    '#logBtn { position:absolute; left:16px; bottom:132px; z-index:6;',
    '  font:13px Georgia, serif; letter-spacing:.06em; cursor:pointer;',
    '  color:#ffe9b8; background:rgba(8,32,44,.78);',
    '  border:1px solid rgba(255,217,122,.45); border-radius:999px;',
    '  padding:6px 14px; }',
    '#logBtn:hover { background:rgba(14,52,70,.9); }',
    '#logPanel { position:absolute; left:50%; top:50%; z-index:9;',
    '  transform:translate(-50%,-50%); width:min(560px,92%);',
    '  max-height:86%; overflow:auto; display:none;',
    '  background:linear-gradient(180deg,#fdf6df,#f3e5bd); color:#3a2c14;',
    '  border:2px solid #8a6d2f; border-radius:10px;',
    '  box-shadow:0 18px 50px rgba(0,0,0,.55); padding:20px 24px;',
    '  font:15px/1.5 Georgia, serif; }',
    '#logPanel h2 { margin:0 0 4px; font-size:20px; letter-spacing:.14em; }',
    '#logPanel .sub { margin:0 0 14px; color:#6d5626; font-style:italic; }',
    '#logPanel h3 { margin:16px 0 6px; font-size:13px; letter-spacing:.18em;',
    '  text-transform:uppercase; color:#8a6d2f; }',
    '#logPanel ul { margin:0; padding-left:20px; }',
    '#logPanel li.done { color:#2e6b34; }',
    '#logPanel li.todo { color:#8d7a52; }',
    '#logEntries { max-height:180px; overflow:auto; background:rgba(255,255,255,.45);',
    '  border:1px solid rgba(138,109,47,.4); border-radius:6px; padding:8px 12px; }',
    '#logEntries div { margin:2px 0; }',
    '#logEntries .at { color:#8a6d2f; font-variant-numeric:tabular-nums; }',
    '#logPanel .row { display:flex; gap:10px; flex-wrap:wrap; margin-top:16px; }',
    '#logPanel button { font:13px Georgia, serif; cursor:pointer;',
    '  color:#ffe9b8; background:#14506b; border:1px solid #8a6d2f;',
    '  border-radius:999px; padding:6px 14px; }',
    '#logPanel button:hover { background:#1a6a8c; }',
    '#tideChart { width:100%; height:64px; display:block;',
    '  background:rgba(20,80,107,.12); border:1px solid rgba(138,109,47,.4);',
    '  border-radius:6px; }'
  ].join('\n');
  document.head.appendChild(style);

  // ---- panel ------------------------------------------------------------------
  var wrap = $('wrap') || document.body;
  if (getComputedStyle(wrap).position === 'static') wrap.style.position = 'relative';

  var button = document.createElement('button');
  button.id = 'logBtn';
  button.type = 'button';
  button.textContent = "Keeper's Log (L)";
  wrap.appendChild(button);

  var panel = document.createElement('div');
  panel.id = 'logPanel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', "Keeper's logbook");
  panel.innerHTML = [
    '<h2>KEEPER’S LOGBOOK</h2>',
    '<p class="sub">Seed <span id="logSeed"></span> · one room, three locks, a rising tide.</p>',
    '<h3>Clues in plain sight</h3>',
    '<ul id="logClues"></ul>',
    '<h3>The tide so far</h3>',
    '<canvas id="tideChart" width="512" height="64"></canvas>',
    '<h3>Entries</h3>',
    '<div id="logEntries"></div>',
    '<h3>Marks</h3>',
    '<ul id="logMarks"></ul>',
    '<div class="row">',
    '  <button type="button" id="logDownload">Download log (.txt)</button>',
    '  <button type="button" id="logCopySeed">Copy seed link</button>',
    '  <button type="button" id="logClose">Close (L)</button>',
    '</div>'
  ].join('\n');
  wrap.appendChild(panel);
  $('logSeed').textContent = seedText();

  function renderClues() {
    var list = $('logClues');
    list.innerHTML = '';
    CLUES.forEach(function (clue) {
      var item = document.createElement('li');
      var done = !!foundClues[clue.id];
      item.className = done ? 'done' : 'todo';
      item.textContent = (done ? '✓ ' : '· ') + clue.label;
      list.appendChild(item);
    });
  }
  function renderEntries() {
    var box = $('logEntries');
    box.innerHTML = '';
    if (!entries.length) {
      box.textContent = 'Nothing entered yet. Search the room.';
      return;
    }
    entries.forEach(function (entry) {
      var line = document.createElement('div');
      var at = document.createElement('span');
      at.className = 'at';
      at.textContent = entry.at + '  ';
      line.appendChild(at);
      line.appendChild(document.createTextNode(entry.text));
      box.appendChild(line);
    });
    box.scrollTop = box.scrollHeight;
  }
  function renderMarks() {
    var list = $('logMarks');
    list.innerHTML = '';
    var earned = ACHIEVEMENTS.filter(function (a) { return achievements[a.id]; });
    if (!earned.length) {
      var item = document.createElement('li');
      item.className = 'todo';
      item.textContent = 'No marks yet.';
      list.appendChild(item);
      return;
    }
    earned.forEach(function (a) {
      var item = document.createElement('li');
      item.className = 'done';
      item.textContent = '★ ' + a.label;
      list.appendChild(item);
    });
  }
  function drawTide() {
    var canvas = $('tideChart');
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(138,109,47,.5)';
    ctx.beginPath();
    ctx.moveTo(0, h - 4);
    ctx.lineTo(w, h - 4);
    ctx.stroke();
    if (tideSamples.length < 2) {
      ctx.fillStyle = '#6d5626';
      ctx.font = '12px Georgia, serif';
      ctx.fillText('The water is coming in…', 10, h / 2);
      return;
    }
    ctx.beginPath();
    tideSamples.forEach(function (sample, i) {
      var x = (i / (tideSamples.length - 1)) * (w - 8) + 4;
      var y = h - 4 - (Math.min(100, sample) / 100) * (h - 12);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = '#14506b';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.lineTo(w - 4, h - 4);
    ctx.lineTo(4, h - 4);
    ctx.closePath();
    ctx.fillStyle = 'rgba(20,80,107,.25)';
    ctx.fill();
  }
  function render() {
    renderClues();
    renderEntries();
    renderMarks();
    drawTide();
  }

  function togglePanel(force) {
    var open = typeof force === 'boolean' ? force : panel.style.display !== 'block';
    panel.style.display = open ? 'block' : 'none';
    if (open) render();
    return open;
  }
  button.addEventListener('click', function () { togglePanel(); });
  $('logClose').addEventListener('click', function () { togglePanel(false); });
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'l' || ev.key === 'L') togglePanel();
    if (ev.key === 'Escape' && panel.style.display === 'block') togglePanel(false);
  });

  // ---- recording --------------------------------------------------------------
  function state() {
    return {
      found: entries.length,
      clues: CLUES.filter(function (c) { return foundClues[c.id]; }).length,
      locks: locksOpen(),
      escaped: isEscaped(),
      water: waterLevel() || 0,
      elapsed: (Date.now() - startedAt) / 1000
    };
  }
  function checkAchievements() {
    var s = state();
    ACHIEVEMENTS.forEach(function (a) {
      if (!achievements[a.id] && a.test(s)) achievements[a.id] = true;
    });
  }
  function record(text) {
    var clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean || seenMessages[clean]) return;
    seenMessages[clean] = true;
    var left = timerLeft();
    entries.push({
      at: left === null ? clockText((Date.now() - startedAt) / 1000) : clockText(left) + ' left',
      text: clean
    });
    CLUES.forEach(function (clue) {
      if (clue.pattern.test(clean)) foundClues[clue.id] = true;
    });
    checkAchievements();
    if (panel.style.display === 'block') render();
  }

  var msg = $('msg');
  if (msg && window.MutationObserver) {
    new MutationObserver(function () { record(msg.textContent); })
      .observe(msg, { childList: true, characterData: true, subtree: true });
    if (msg.textContent.trim()) record(msg.textContent);
  }
  setInterval(function () {
    var level = waterLevel();
    if (level !== null) {
      tideSamples.push(level);
      if (tideSamples.length > 240) tideSamples.shift();
    }
    checkAchievements();
    if (panel.style.display === 'block') drawTide();
  }, 1000);

  // ---- export -------------------------------------------------------------------
  function logText() {
    var s = state();
    var lines = [
      'FLOODGATE ARCHIVE — keeper’s log',
      'Seed: ' + seedText(),
      'Locks open: ' + s.locks + '/3',
      'Escaped: ' + (s.escaped ? 'yes' : 'no'),
      'Time in the room: ' + clockText(s.elapsed),
      '',
      'Clues:'
    ];
    CLUES.forEach(function (clue) {
      lines.push('  ' + (foundClues[clue.id] ? '[x] ' : '[ ] ') + clue.label);
    });
    lines.push('', 'Entries:');
    entries.forEach(function (entry) {
      lines.push('  ' + entry.at + '  ' + entry.text);
    });
    lines.push('', 'Marks:');
    ACHIEVEMENTS.forEach(function (a) {
      if (achievements[a.id]) lines.push('  ★ ' + a.label);
    });
    return lines.join('\n') + '\n';
  }
  $('logDownload').addEventListener('click', function () {
    var blob = new Blob([logText()], { type: 'text/plain' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = 'floodgate-archive-log.txt';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  });
  $('logCopySeed').addEventListener('click', function () {
    var seed = seedText();
    var link = location.origin === 'null' || location.protocol === 'file:'
      ? 'index.html?seed=' + encodeURIComponent(seed)
      : location.origin + location.pathname + '?seed=' + encodeURIComponent(seed);
    var done = function () { $('logCopySeed').textContent = 'Seed link copied'; };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(link).then(done, function () {
        window.prompt('Copy this seed link:', link);
      });
    } else {
      window.prompt('Copy this seed link:', link);
    }
  });

  render();
})();
