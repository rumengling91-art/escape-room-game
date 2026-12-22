// FLOODGATE ARCHIVE — puzzle generation. Every run: a new stopped-clock
// code and a new symbol order, both readable from clues in plain sight.
(function () {
  function rng(seed) {
    let s = seed >>> 0 || 1;
    return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }
  const SYMBOLS = ['☀', '☾', '★', '≈', '⚓', '♜'];
  const SYMBOL_NAMES = { '☀': 'sun', '☾': 'moon', '★': 'star', '≈': 'wave', '⚓': 'anchor', '♜': 'tower' };

  function makePuzzle(seed) {
    const r = rng(seed);
    const hour = 1 + Math.floor(r() * 9);            // 1..9, single digit
    const minute = Math.floor(r() * 6) * 10 + Math.floor(r() * 10); // 00..59
    const code = String(hour) + String(minute).padStart(2, '0');
    // three distinct symbols, order is the dial answer; painting shows them
    const pool = SYMBOLS.slice();
    const answer = [];
    for (let i = 0; i < 3; i++) answer.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
    return { hour, minute, code, answer };
  }

  // 36 procedural archive books; three spines carry the clock clue digits.
  function makeBooks(seed, code) {
    const r = rng(seed * 7 + 13);
    const palette = ['#8e2f35', '#1d5c63', '#274156', '#7a5c16', '#4a2e5c', '#2e6b3e', '#94502a', '#33526b'];
    const titles = ['TIDES', 'LOGS', 'STORMS', 'MAPS', 'KEEPERS', 'WRECKS', 'LIGHTS', 'HARBOURS',
      'FOG', 'CURRENTS', 'SIGNALS', 'ROCKS', 'GULLS', 'ANCHORS', 'WINDS', 'DEPTHS'];
    const rows = [];
    for (let row = 0; row < 4; row++) {
      const books = [];
      for (let i = 0; i < 9; i++) {
        books.push({
          color: palette[Math.floor(r() * palette.length)],
          height: 62 + Math.floor(r() * 30),
          label: titles[Math.floor(r() * titles.length)],
        });
      }
      rows.push(books);
    }
    // hide the three code digits on spines in row 2 (plain sight)
    [1, 4, 7].forEach((pos, i) => { rows[1][pos].label = code[i]; rows[1][pos].clue = true; });
    return rows;
  }

  window.FloodgatePuzzles = { rng, SYMBOLS, SYMBOL_NAMES, makePuzzle, makeBooks };
})();
