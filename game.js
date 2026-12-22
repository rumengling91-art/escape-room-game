// FLOODGATE ARCHIVE — one room, three locks, a rising tide.
// Every wrong code or dial turn lets the water in faster: mistakes cost time.
(function () {
  const P = window.FloodgatePuzzles;
  const params = new URLSearchParams(location.search);
  const shot = params.get('shot');
  const seed = parseInt(params.get('seed') || String(Date.now() % 100000), 10);
  const puzzle = P.makePuzzle(seed);
  const $ = (id) => document.getElementById(id);

  const state = {
    locks: { key: false, pad: false, dial: false },
    inventory: [],           // {icon,label}
    water: 10,               // percent; 100 = flooded
    seconds: 300,
    padEntry: '',
    dials: [0, 0, 0],        // indices into SYMBOLS
    searched: {},
    over: false,
    hints: 0,
  };

  function msg(t) { $('msg').textContent = t; }
  function locksOpen() { return Object.values(state.locks).filter(Boolean).length; }

  function render() {
    const n = locksOpen();
    $('locksNum').textContent = n + '/3';
    $('locksHud').innerHTML = [0, 1, 2].map((i) =>
      '<span class="lockpip' + (i < n ? ' open' : '') + '">●</span>').join('');
    $('waterfill').style.width = Math.min(100, state.water) + '%';
    $('water').style.height = (16 + state.water * 2.1) + 'px';
    const m = Math.floor(state.seconds / 60), s = state.seconds % 60;
    $('timer').textContent = m + ':' + String(s).padStart(2, '0');
    for (const [id, key] of [['plateKey', 'key'], ['platePad', 'pad'], ['plateDial', 'dial']]) {
      $(id).classList.toggle('done', state.locks[key]);
      $(id).querySelector('.st').textContent = state.locks[key] ? '🔓 OPEN' : '🔒';
    }
    const slots = $('slots'); slots.innerHTML = '';
    for (let i = 0; i < 4; i++) {
      const it = state.inventory[i];
      const d = document.createElement('div');
      d.className = 'slot' + (it ? ' full' : '');
      d.innerHTML = it ? '<span class="ic">' + it.icon + '</span>' + it.label : 'empty';
      slots.appendChild(d);
    }
  }

  function give(icon, label) {
    if (!state.inventory.some((i) => i.label === label)) state.inventory.push({ icon, label });
  }
  function has(label) { return state.inventory.some((i) => i.label === label); }

  function flood(amount, why) {
    state.water += amount;
    if (state.water >= 100 && !state.over) endGame(false);
    else if (why) msg(why);
    render();
  }

  function unlock(which, text) {
    state.locks[which] = true;
    msg(text + '  (' + locksOpen() + '/3 locks open)');
    render();
    if (locksOpen() === 3) setTimeout(() => endGame(true), 700);
  }

  function endGame(won) {
    state.over = true;
    if (won) $('door').classList.add('open');
    $('winTitle').textContent = won ? 'YOU ESCAPED!' : 'THE TIDE TOOK THE ARCHIVE';
    const used = 300 - state.seconds;
    $('winText').textContent = won
      ? 'All 3 locks open with ' + $('timer').textContent + ' to spare. The keeper’s log is safe.'
      : 'Water over the desk, locks still shut. The code was ' + puzzle.code + '. Try again.';
    $('win').style.display = 'flex';
    render();
  }

  // ---- build the room -----------------------------------------------------
  const shelf = $('shelf');
  for (const row of P.makeBooks(seed, puzzle.code)) {
    const r = document.createElement('div'); r.className = 'shelfrow';
    for (const b of row) {
      const el = document.createElement('div'); el.className = 'book';
      el.style.background = b.color; el.style.height = b.height + 'px';
      el.textContent = b.label;
      if (b.clue) el.style.boxShadow = 'inset 0 0 0 2px #ffd75e';
      r.appendChild(el);
    }
    shelf.appendChild(r);
  }
  // clock face numbers + stopped hands at the code time
  const clock = $('clock');
  for (let n = 1; n <= 12; n++) {
    const a = (n / 12) * Math.PI * 2;
    const el = document.createElement('div'); el.className = 'num'; el.textContent = n;
    el.style.left = (54 + Math.sin(a) * 42) + 'px';
    el.style.top = (46 - Math.cos(a) * 42) + 'px';
    clock.appendChild(el);
  }
  $('hourHand').style.transform = 'translateX(-50%) rotate(' + ((puzzle.hour % 12) * 30 + puzzle.minute * 0.5) + 'deg)';
  $('minHand').style.transform = 'translateX(-50%) rotate(' + (puzzle.minute * 6) + 'deg)';
  // plant leaves
  const plant = $('plant');
  [-38, -18, 0, 20, 40].forEach((deg, i) => {
    const leaf = document.createElement('div'); leaf.className = 'leaf';
    leaf.style.transform = 'rotate(' + deg + 'deg)';
    leaf.style.height = (76 + (i % 3) * 18) + 'px';
    plant.appendChild(leaf);
  });
  // keypad
  const padGrid = $('padGrid');
  [1, 2, 3, 4, 5, 6, 7, 8, 9, 'C', 0, '⏎'].forEach((k) => {
    const b = document.createElement('button'); b.textContent = k;
    b.onclick = () => padPress(String(k));
    padGrid.appendChild(b);
  });
  // dials
  const dialsEl = $('dials');
  state.dials.forEach((_, i) => {
    const b = document.createElement('button'); b.className = 'dialbtn';
    b.textContent = P.SYMBOLS[state.dials[i]];
    b.onclick = () => dialTurn(i, b);
    dialsEl.appendChild(b);
  });

  function padPress(k) {
    if (state.over || state.locks.pad) return;
    if (k === 'C') state.padEntry = '';
    else if (k === '⏎') {
      if (state.padEntry === puzzle.code) {
        $('padPanel').style.display = 'none';
        unlock('pad', 'CLUNK — the keypad lock springs open.');
      } else {
        state.padEntry = '';
        flood(9, 'BZZT — wrong code. Water surges through the grate!');
      }
    } else if (state.padEntry.length < 3) state.padEntry += k;
    $('padDisplay').textContent = (state.padEntry + '___').slice(0, 3);
    render();
  }

  function dialTurn(i, btn) {
    if (state.over || state.locks.dial) return;
    state.dials[i] = (state.dials[i] + 1) % P.SYMBOLS.length;
    btn.textContent = P.SYMBOLS[state.dials[i]];
    const current = state.dials.map((d) => P.SYMBOLS[d]);
    if (current.join() === puzzle.answer.join()) {
      $('dialPanel').style.display = 'none';
      unlock('dial', 'The symbol dials align — third lock open!');
    } else if (current.every((s, j) => s !== puzzle.answer[j]) && state.dials.some((d) => d > 0)) {
      // a fully wrong row costs a splash, but only on the third dial turn
      if (i === 2) flood(5, 'The dials grind and spit seawater. Wrong row.');
    }
    render();
  }

  // ---- searching the room -------------------------------------------------
  const search = {
    shelf() {
      if (!has('Torn note')) {
        give('✉', 'Torn note');
        msg('Between the tide logs: a torn note — “The clock stopped when the tide came in.”');
      } else msg('36 archive books. Three spines in the second row are gilded: ' +
        puzzle.code.split('').join(' · ') + '.');
    },
    painting() {
      const names = puzzle.answer.map((s) => P.SYMBOL_NAMES[s]).join(', then ');
      msg('The keeper’s painting: sun, tower, wave — and carved under the frame: ' + names + '.');
    },
    clock() {
      msg('The clock stopped at ' + puzzle.hour + ':' + String(puzzle.minute).padStart(2, '0') +
        '. It has not ticked since the flood.');
    },
    port() { msg('Storm sea, rising fast. The porthole is bolted from outside.'); },
    plant() {
      if (!has('Screwdriver')) { give('☸', 'Crank handle'); msg('Buried in the plant pot: a screwdriver.'); }
      else msg('Wet soil and one very calm plant.');
    },
    rug() {
      if (!has('Brass key')) { give('⚿', 'Brass key'); msg('Under the rug — a heavy brass key!'); }
      else msg('Just a damp rug now.');
    },
    safe() {
      if (!has('Screwdriver')) { msg('The archive safe’s back panel is screwed shut.'); return; }
      if (!has('Crank handle')) { give('☸', 'Crank handle'); msg('Panel off! Inside the safe: a crank handle.'); }
      else msg('The safe is empty but for old charts.');
    },
    desk() {
      if (!has('Oil can')) { give('🛢', 'Oil can'); msg('In the desk drawer: an oil can. The teapot is stone cold.'); }
      else msg('Charts, ink, and a cold teapot.');
    },
    door() {
      if (state.locks.key && state.locks.pad && state.locks.dial) return;
      if (!state.locks.key && has('Brass key') && !has('Oil can')) {
        msg('The brass key fits, but the lock is rusted stiff. It needs oil.');
      } else if (!state.locks.key && has('Brass key')) {
        unlock('key', 'Oiled, the brass key turns — first lock open!');
        setTimeout(() => { if (!state.locks.pad) $('padPanel').style.display = 'block'; }, 900);
      } else if (!state.locks.pad) {
        $('padPanel').style.display = 'block';
        msg('Three locks: a key, a keypad, symbol dials. Start anywhere.');
      } else if (!state.locks.dial && !has('Crank handle')) {
        msg('The symbol dials have no crank handle. Something in the safe might fit.');
      } else if (!state.locks.dial) {
        $('dialPanel').style.display = 'block';
      } else msg('The key lock needs a brass key. Search the room.');
    },
  };
  for (const id of Object.keys(search)) {
    $(id).addEventListener('click', () => { if (!state.over) { search[id](); render(); } });
  }
  document.querySelectorAll('[data-close]').forEach((b) =>
    b.addEventListener('click', () => { $('padPanel').style.display = 'none'; $('dialPanel').style.display = 'none'; }));
  // clicking the keypad/dial plates opens their panels directly
  $('platePad').addEventListener('click', (e) => { e.stopPropagation(); if (!state.locks.pad) $('padPanel').style.display = 'block'; });
  $('plateDial').addEventListener('click', (e) => { e.stopPropagation(); if (!state.locks.dial && has('Crank handle')) $('dialPanel').style.display = 'block'; else if (!state.locks.dial) msg('The symbol dials have no crank handle.'); });

  const HINTS = [
    'Hint: keepers hide keys where feet wipe. Check the rug.',
    'Hint: the stopped clock and the gilded book spines agree on three digits.',
    'Hint: the painting’s carved line names the dial symbols in order.',
    'Hint: wrong codes let the tide in. Read the room before you guess.',
  ];
  $('hintBtn').onclick = () => { msg(HINTS[Math.min(state.hints++, HINTS.length - 1)]); flood(2); };

  // ---- tide + timer -------------------------------------------------------
  if (!shot) {
    setInterval(() => {
      if (state.over) return;
      state.seconds--;
      state.water += 0.16;
      if (state.seconds <= 0 || state.water >= 100) endGame(false);
      render();
    }, 1000);
  }

  // ---- deterministic screenshot states ------------------------------------
  if (shot === 'cover' || shot === 'keypad' || shot === 'dial' || shot === 'win') {
    give('⚿', 'Brass key'); give('✉', 'Torn note'); give('☸', 'Crank handle');
    state.locks.key = true; state.water = 42; state.seconds = 214;
    msg('Two locks to go — and the tide is at your ankles. Every mistake lets more in.');
    if (shot === 'keypad') { $('padPanel').style.display = 'block'; state.padEntry = puzzle.code.slice(0, 2); $('padDisplay').textContent = (state.padEntry + '_'); }
    if (shot === 'dial') {
      $('dialPanel').style.display = 'block';
      state.dials = puzzle.answer.map((s, i) => i === 2 ? (P.SYMBOLS.indexOf(s) + 5) % 6 : P.SYMBOLS.indexOf(s));
      [...dialsEl.children].forEach((b, i) => b.textContent = P.SYMBOLS[state.dials[i]]);
    }
    if (shot === 'win') { state.locks.pad = true; state.locks.dial = true; state.water = 55; endGame(true); }
  }
  render();
})();
