// FLOODGATE ARCHIVE — ambience, keyboard play and accessibility layer.
// Everything here is generated locally: WebAudio tones, no audio files,
// no network. It never changes puzzle state; it only listens and decorates.
(function () {
  'use strict';

  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- generated sound -----------------------------------------------------
  var audioCtx = null;
  var masterGain = null;
  var muted = false;

  function ensureAudio() {
    if (audioCtx) {
      if (audioCtx.state === 'suspended') audioCtx.resume();
      return true;
    }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    audioCtx = new AC();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.16;
    masterGain.connect(audioCtx.destination);
    startTideLoop();
    return true;
  }

  // A slow filtered-noise wash that stands in for water against the door.
  function startTideLoop() {
    var seconds = 4;
    var buffer = audioCtx.createBuffer(1, audioCtx.sampleRate * seconds, audioCtx.sampleRate);
    var data = buffer.getChannelData(0);
    var last = 0;
    for (var i = 0; i < data.length; i++) {
      var white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02; // brown-ish, soft
      data[i] = last * 3.2;
    }
    var source = audioCtx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    var filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    var tideGain = audioCtx.createGain();
    tideGain.gain.value = 0.5;
    source.connect(filter);
    filter.connect(tideGain);
    tideGain.connect(masterGain);
    source.start();
    // The wash breathes: filter opens and closes on a slow tide cycle.
    var lfo = audioCtx.createOscillator();
    lfo.frequency.value = 0.07;
    var lfoGain = audioCtx.createGain();
    lfoGain.gain.value = 160;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();
  }

  function tone(freq, startOffset, duration, type, volume) {
    if (!audioCtx || muted) return;
    var t0 = audioCtx.currentTime + startOffset;
    var osc = audioCtx.createOscillator();
    var gain = audioCtx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(volume || 0.5, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(t0);
    osc.stop(t0 + duration + 0.05);
  }

  var sounds = {
    click: function () { tone(660, 0, 0.08, 'triangle', 0.25); },
    key: function () { tone(880, 0, 0.1, 'triangle', 0.3); tone(1320, 0.07, 0.14, 'sine', 0.25); },
    unlock: function () {
      tone(523.25, 0, 0.16, 'triangle', 0.4);
      tone(659.25, 0.1, 0.16, 'triangle', 0.4);
      tone(783.99, 0.2, 0.3, 'triangle', 0.45);
    },
    denied: function () { tone(196, 0, 0.22, 'sawtooth', 0.18); tone(185, 0.12, 0.26, 'sawtooth', 0.16); },
    splash: function () { tone(320, 0, 0.3, 'sine', 0.3); tone(210, 0.08, 0.4, 'sine', 0.25); },
    escape: function () {
      [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) {
        tone(f, i * 0.14, 0.45, 'triangle', 0.45);
      });
    }
  };

  // React to what the room already shows: lock plates flipping to OPEN,
  // the message line changing, and the win card appearing.
  var knownOpen = {};
  function watchRoom() {
    ['plateKey', 'platePad', 'plateDial'].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      var isOpen = /OPEN/.test(el.textContent);
      if (isOpen && !knownOpen[id]) {
        knownOpen[id] = true;
        sounds.unlock();
        announce(el.textContent.replace(/\s+/g, ' ').trim());
      }
    });
    var win = document.getElementById('win');
    if (win && win.style.display !== 'none' && win.offsetParent !== null && !knownOpen.win) {
      knownOpen.win = true;
      sounds.escape();
    }
  }
  setInterval(watchRoom, 400);

  // ---- screen-reader announcements -----------------------------------------
  var live = document.createElement('div');
  live.setAttribute('aria-live', 'polite');
  live.setAttribute('role', 'status');
  live.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;';
  document.body.appendChild(live);
  var lastAnnounced = '';
  function announce(text) {
    if (!text || text === lastAnnounced) return;
    lastAnnounced = text;
    live.textContent = text;
  }
  var msgEl = document.getElementById('msg');
  if (msgEl && window.MutationObserver) {
    new MutationObserver(function () {
      var text = msgEl.textContent.trim();
      announce(text);
      // The room talks back: a wrong code or a wasted hint lets water in,
      // and the player should hear that cost, not just read it.
      if (/wrong|mistake|surge|faster|lets more|not it|no\./i.test(text)) {
        sounds.denied();
        setTimeout(sounds.splash, 180);
      } else if (/found|picked|took|inside|under|behind/i.test(text)) {
        sounds.key();
      }
    }).observe(msgEl, { childList: true, characterData: true, subtree: true });
  }

  // Under a minute, the timer earns a heartbeat-red pulse (motion permitting).
  var timerEl = document.getElementById('timer');
  if (timerEl && !reducedMotion) {
    setInterval(function () {
      var parts = timerEl.textContent.trim().split(':');
      if (parts.length !== 2) return;
      var left = Number(parts[0]) * 60 + Number(parts[1]);
      timerEl.style.color = left <= 60 && left > 0 ? '#ff9d8a' : '';
      timerEl.style.transform = left <= 60 && left > 0 && left % 2 === 0 ? 'scale(1.12)' : '';
      timerEl.style.display = 'inline-block';
      timerEl.style.transition = 'transform .3s ease, color .3s ease';
    }, 500);
  }

  // ---- visible focus + hover lift for hotspots ------------------------------
  var style = document.createElement('style');
  style.textContent = [
    '[tabindex]:focus-visible, button:focus-visible {',
    '  outline: 3px solid #ffd97a; outline-offset: 2px; border-radius: 6px; }',
    '.hotspot-glow { filter: brightness(1.12) drop-shadow(0 0 10px rgba(255,217,122,.55));',
    '  transition: filter .18s ease; }',
    reducedMotion ? '' : '@keyframes tideShimmer { from { transform: translateX(-2%); } to { transform: translateX(2%); } }'
  ].join('\n');
  document.head.appendChild(style);

  var hotspotIds = ['rug', 'desk', 'clock', 'painting', 'shelf', 'safe', 'plant', 'port', 'teapot'];
  hotspotIds.forEach(function (id) {
    var el = document.getElementById(id);
    if (!el) return;
    el.setAttribute('tabindex', '0');
    el.setAttribute('role', 'button');
    el.addEventListener('mouseenter', function () { el.classList.add('hotspot-glow'); });
    el.addEventListener('mouseleave', function () { el.classList.remove('hotspot-glow'); });
    el.addEventListener('focus', function () { el.classList.add('hotspot-glow'); });
    el.addEventListener('blur', function () { el.classList.remove('hotspot-glow'); });
    el.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        el.click();
      }
    });
  });

  // A gentle shimmer riding on the flood water, unless motion is reduced.
  if (!reducedMotion) {
    var water = document.getElementById('water');
    if (water) water.style.animation = 'tideShimmer 3.2s ease-in-out infinite alternate';
  }

  // ---- pointer + keyboard play ----------------------------------------------
  document.addEventListener('pointerdown', function () { ensureAudio(); }, { passive: true });
  document.addEventListener('click', function (ev) {
    if (!ensureAudio()) return;
    var t = ev.target;
    var text = (t.textContent || '').trim();
    if (/OPEN/.test(text)) return; // unlock chime already covers it
    if (t.closest && t.closest('#padGrid')) sounds.key();
    else if (t.closest && t.closest('#dials')) sounds.click();
    else sounds.click();
  });

  function panelOpen(id) {
    var el = document.getElementById(id);
    return el && el.style.display !== 'none' && el.offsetParent !== null;
  }
  function clickPadButton(label) {
    var grid = document.getElementById('padGrid');
    if (!grid) return false;
    var buttons = grid.querySelectorAll('button');
    for (var i = 0; i < buttons.length; i++) {
      if (buttons[i].textContent.trim() === label) { buttons[i].click(); return true; }
    }
    return false;
  }

  document.addEventListener('keydown', function (ev) {
    ensureAudio();
    if (ev.key === 'm' || ev.key === 'M') {
      muted = !muted;
      if (masterGain) masterGain.gain.value = muted ? 0 : 0.16;
      announce(muted ? 'Sound off.' : 'Sound on.');
      return;
    }
    if (ev.key === 'h' || ev.key === 'H') {
      var hint = document.getElementById('hintBtn');
      if (hint) hint.click();
      return;
    }
    if (panelOpen('padPanel')) {
      if (/^[0-9]$/.test(ev.key)) { clickPadButton(ev.key); ev.preventDefault(); }
      else if (ev.key === 'Enter') { clickPadButton('⏎') || clickPadButton('↵') || clickPadButton('Enter'); ev.preventDefault(); }
      else if (ev.key === 'Backspace' || ev.key === 'Delete') { clickPadButton('C'); ev.preventDefault(); }
    }
    if (ev.key === 'Escape') {
      ['padPanel', 'dialPanel'].forEach(function (id) {
        var el = document.getElementById(id);
        if (!el) return;
        var back = el.querySelector('button');
        var buttons = el.querySelectorAll('button');
        for (var i = 0; i < buttons.length; i++) {
          if (/step back|close|back/i.test(buttons[i].textContent)) { buttons[i].click(); return; }
        }
        if (back) el.style.display = 'none';
      });
    }
  });

  // A small, honest controls note in the corner of the room.
  var note = document.createElement('div');
  note.textContent = 'Keys: 0–9 keypad · H hint · M sound · Esc step back';
  note.style.cssText = [
    'position:absolute', 'right:18px', 'bottom:172px', 'z-index:5',
    'font:12px Georgia, serif', 'letter-spacing:.04em',
    'color:rgba(255,233,184,.92)', 'background:rgba(8,32,44,.72)',
    'border:1px solid rgba(255,217,122,.35)', 'border-radius:999px',
    'padding:4px 10px', 'pointer-events:none'
  ].join(';');
  var wrap = document.getElementById('wrap') || document.body;
  if (getComputedStyle(wrap).position === 'static') wrap.style.position = 'relative';
  wrap.appendChild(note);
})();
