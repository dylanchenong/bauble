/* ============================================================
   Bauble — the night edition's motion.

   Libraries (vendored in assets/vendor, no third-party requests):
   GSAP + ScrollTrigger + SplitText for choreography, Lenis for
   smooth scrolling. Everything here degrades: without GSAP the page
   is fully readable, and under Reduce Motion the sky is a still
   frame, the flip is a crossfade and nothing floats.
   ============================================================ */
(function () {
  'use strict';

  var html = document.documentElement;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia('(pointer: fine)').matches;
  var hasGsap = !!(window.gsap && window.ScrollTrigger);
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var yearEl = $('#year');
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  if (hasGsap) {
    gsap.registerPlugin(ScrollTrigger);
    if (window.SplitText) gsap.registerPlugin(SplitText);
  }

  /* ----------------------------------------------------------
     1. The sky — a fixed canvas of stars in three depths, with
        parallax, twinkle, meteors, and a warp the hero scrubs.
     ---------------------------------------------------------- */
  var Sky = (function () {
    var cv = $('#sky');
    if (!cv) return { setWarp: function () {} };
    var ctx = cv.getContext('2d');
    var W = 0, H = 0, dpr = 1, stars = [], meteors = [];
    var warp = 0, warpTarget = 0, mx = 0, my = 0, tmx = 0, tmy = 0;
    var nextMeteor = 2500, running = true, last = 0;
    var TINTS = ['rgb(255,255,255)', 'rgb(255,255,255)', 'rgb(191,211,255)', 'rgb(255,236,190)', 'rgb(214,200,255)'];
    var seenY = -1, sizedW = 0;

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      // Phones fire resize whenever the address bar slides: only ever grow the
      // canvas then, and keep the same stars instead of dealing a new sky.
      var sameWidth = window.innerWidth === sizedW;
      if (sameWidth && !finePointer && window.innerHeight <= H) return;
      W = sizedW = window.innerWidth;
      H = window.innerHeight;
      cv.style.height = finePointer ? '' : H + 'px';
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (sameWidth && !finePointer) { if (reduce) draw(0); return; }
      var n = Math.min(760, Math.round((W * H) / 2300));
      stars = [];
      for (var i = 0; i < n; i++) {
        var z = Math.pow(Math.random(), 2.2); // most stars far away
        stars.push({
          x: Math.random() * W,
          y: Math.random() * H * 1.6,
          z: z,
          r: 0.35 + z * 1.5,
          a: 0.35 + z * 0.65,
          tw: Math.random() * Math.PI * 2,
          ts: 0.6 + Math.random() * 2.4,
          c: TINTS[(Math.random() * TINTS.length) | 0]
        });
      }
      if (reduce) draw(0);
    }

    function spark(x, y, r, a, c) {
      // the app's four-point glint, for the nearest, brightest stars
      ctx.globalAlpha = a;
      ctx.fillStyle = c;
      ctx.beginPath();
      for (var i = 0; i < 8; i++) {
        var an = i * Math.PI / 4 - Math.PI / 2, rr = i % 2 ? r * 0.22 : r;
        ctx.lineTo(x + Math.cos(an) * rr, y + Math.sin(an) * rr);
      }
      ctx.closePath();
      ctx.fill();
    }

    function draw(t) {
      ctx.clearRect(0, 0, W, H);
      warp += (warpTarget - warp) * 0.08;
      mx += (tmx - mx) * 0.05;
      my += (tmy - my) * 0.05;
      var sy = window.scrollY || 0;
      var cx = W / 2, cy = H * 0.46;
      var span = H * 1.6;
      ctx.lineCap = 'round';

      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        var depth = 0.15 + s.z * 0.85;
        var y = s.y - sy * depth * 0.22 + my * depth * 14;
        y = ((y % span) + span) % span - H * 0.3;
        if (y < -10 || y > H + 10) continue;
        var x = s.x + mx * depth * 18;
        var tw = reduce ? 1 : 0.6 + 0.4 * Math.sin(t * 0.001 * s.ts + s.tw);
        var alpha = s.a * tw;

        if (warp > 0.02) {
          var dx = x - cx, dy = y - cy;
          var k = 1 + warp * depth * 0.9;
          var x2 = cx + dx * k, y2 = cy + dy * k;
          var len = warp * depth * 0.35;
          ctx.globalAlpha = Math.min(1, alpha * (1 + warp));
          ctx.strokeStyle = s.c;
          ctx.lineWidth = s.r * (1 + warp * 0.6);
          ctx.beginPath();
          ctx.moveTo(x2, y2);
          ctx.lineTo(x2 + dx * len, y2 + dy * len);
          ctx.stroke();
        } else if (s.z > 0.9) {
          spark(x, y, s.r * 3.2, alpha, s.c);
        } else {
          ctx.globalAlpha = alpha;
          ctx.fillStyle = s.c;
          ctx.fillRect(x - s.r / 2, y - s.r / 2, s.r, s.r);
        }
      }

      // meteors (after Magic UI's Meteors): a head and a fading tail
      if (!reduce) {
        if (t > nextMeteor && warp < 0.1) {
          meteors.push({ x: Math.random() * W * 0.9 + W * 0.2, y: Math.random() * H * 0.45 - 40, v: 0.9 + Math.random() * 0.7, life: 0 });
          nextMeteor = t + 2600 + Math.random() * 5200;
        }
        for (var m = meteors.length - 1; m >= 0; m--) {
          var mt = meteors[m];
          mt.life += 16;
          mt.x -= 7 * mt.v;
          mt.y += 3.4 * mt.v;
          var fade = Math.max(0, 1 - mt.life / 1300);
          var g = ctx.createLinearGradient(mt.x, mt.y, mt.x + 150, mt.y - 72);
          g.addColorStop(0, 'rgba(255,240,200,' + (0.9 * fade) + ')');
          g.addColorStop(1, 'rgba(191,211,255,0)');
          ctx.globalAlpha = 1;
          ctx.strokeStyle = g;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(mt.x, mt.y);
          ctx.lineTo(mt.x + 150, mt.y - 72);
          ctx.stroke();
          if (fade <= 0) meteors.splice(m, 1);
        }
      }
      ctx.globalAlpha = 1;
    }

    function loop(t) {
      if (!running) return;
      // Full rate while anything travels; a slow twinkle only needs 30fps.
      var y = window.scrollY || 0;
      var moving = y !== seenY || meteors.length || warp > 0.01 || warpTarget > 0.01 ||
        Math.abs(tmx - mx) > 0.004 || Math.abs(tmy - my) > 0.004;
      if (t - last > (moving ? 12 : 30)) { draw(t); last = t; seenY = y; }
      requestAnimationFrame(loop);
    }

    window.addEventListener('resize', resize);
    resize();
    if (!reduce) {
      requestAnimationFrame(loop);
      document.addEventListener('visibilitychange', function () {
        running = !document.hidden;
        if (running) requestAnimationFrame(loop);
      });
      if (finePointer) {
        window.addEventListener('pointermove', function (e) {
          tmx = (e.clientX / W - 0.5) * -2;
          tmy = (e.clientY / H - 0.5) * -2;
        }, { passive: true });
      }
    } else {
      window.addEventListener('scroll', function () { requestAnimationFrame(function () { draw(0); }); }, { passive: true });
    }
    return { setWarp: function (v) { warpTarget = reduce ? 0 : v; } };
  })();

  /* ----------------------------------------------------------
     1b. Live art: an animated SVG in an <img> repaints at the
         screen's full rate and can't be told not to. Inlined (in a
         shadow root, so ids can't collide) we hold its clock and step
         it at 20fps, only while it is on screen. Its cycles run for
         seconds, and the bobbing is CSS, still at full rate.
     ---------------------------------------------------------- */
  var liveArt = (function () {
    var FRAME = 50, arts = [], timer = 0;
    function step() {
      var now = performance.now() / 1000;
      arts.forEach(function (a) { if (a.on) a.svg.setCurrentTime(now - a.t0); });
    }
    function sync() {
      var want = !document.hidden && arts.some(function (a) { return a.on; });
      if (want && !timer) timer = setInterval(step, FRAME);
      if (!want && timer) { clearInterval(timer); timer = 0; }
    }
    document.addEventListener('visibilitychange', sync);
    return function (img, url) {
      if (!img.attachShadow || !window.fetch) { img.src = url; return; }
      fetch(url).then(function (r) { if (!r.ok) throw r.status; return r.text(); }).then(function (text) {
        var svg = document.importNode(new DOMParser().parseFromString(text, 'image/svg+xml').documentElement, true);
        if (!svg.setCurrentTime) return;
        svg.setAttribute('style', 'display:block;width:100%;height:100%');
        var title = svg.querySelector('title');
        if (title) title.remove(); // browsers show it as a tooltip once inlined
        var host = document.createElement('span');
        host.className = 'live-art';
        host.setAttribute('aria-hidden', 'true');
        host.attachShadow({ mode: 'open' }).appendChild(svg);
        img.replaceWith(host);
        svg.pauseAnimations();
        var art = { svg: svg, on: false, t0: performance.now() / 1000 };
        arts.push(art);
        new IntersectionObserver(function (en) { art.on = en[en.length - 1].isIntersecting; sync(); }).observe(host);
      }).catch(function () {}); // the still image simply stays
    };
  })();

  // The hero's moon (once its entrance is over) and the closing moonrise
  // (once it is near) get the same treatment.
  if (!reduce && window.IntersectionObserver) {
    window.addEventListener('load', function () {
      var heroImg = $('#companion img');
      if (heroImg) setTimeout(function () { liveArt(heroImg, heroImg.getAttribute('src')); }, 3000);
    });
    var riseImg = $('#moonrise img');
    if (riseImg) {
      var riseIO = new IntersectionObserver(function (en) {
        if (!en[en.length - 1].isIntersecting) return;
        riseIO.disconnect();
        liveArt(riseImg, riseImg.getAttribute('src'));
      }, { rootMargin: '600px 0px' });
      riseIO.observe($('.moonrise'));
    }
  }

  /* ----------------------------------------------------------
     2. Smooth scroll (Lenis), wired to ScrollTrigger
     ---------------------------------------------------------- */
  var lenis = null;
  if (!reduce && window.Lenis && hasGsap) {
    lenis = new Lenis({ duration: 1.15, smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(function (time) { lenis.raf(time * 1000); });
    gsap.ticker.lagSmoothing(0);

    // The in-app browser sheet locks the body; hold the page still too.
    new MutationObserver(function () {
      if (document.body.classList.contains('iab-locked')) lenis.stop(); else lenis.start();
    }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }

  // In-page links glide, and still move focus for keyboard users.
  $$('a[href^="#"]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      var id = a.getAttribute('href');
      if (id.length < 2) return;
      var target = document.getElementById(id.slice(1));
      if (!target) return;
      e.preventDefault();
      if (lenis) lenis.scrollTo(target, { offset: id === '#top' ? 0 : -60 });
      else target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
      history.replaceState(null, '', id);
    });
  });

  /* ----------------------------------------------------------
     3. Nav: glass thickens on scroll, hides going down, links
        light up for the section in view
     ---------------------------------------------------------- */
  var nav = $('#nav');
  var lastY = 0;
  function onScrollNav() {
    var y = window.scrollY;
    nav.classList.toggle('scrolled', y > 40);
    nav.classList.toggle('hidden', y > 700 && y > lastY + 4);
    if (y < lastY - 4 || y < 700) nav.classList.remove('hidden');
    lastY = y;
  }
  window.addEventListener('scroll', onScrollNav, { passive: true });
  onScrollNav();
  nav.addEventListener('focusin', function () { nav.classList.remove('hidden'); });

  var navLinks = $$('.nav-links a');
  var sectionsForNav = navLinks.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); }).filter(Boolean);
  var navIO = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (!en.isIntersecting) return;
      navLinks.forEach(function (a) { a.classList.toggle('active', a.getAttribute('href') === '#' + en.target.id); });
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  sectionsForNav.forEach(function (s) { navIO.observe(s); });

  /* ----------------------------------------------------------
     4. The thirty, drifting past — cloned once for a seamless loop
     ---------------------------------------------------------- */
  var belt = $('#beltTrack');
  if (belt) {
    $$('.belt-item', belt).forEach(function (item) {
      var c = item.cloneNode(true);
      c.setAttribute('aria-hidden', 'true');
      belt.appendChild(c);
    });
  }

  /* ----------------------------------------------------------
     5. The loop: four steps, one phone, scenes switched by
        whichever step is mid-screen
     ---------------------------------------------------------- */
  var device = $('#device');
  var steps = $$('.loop-step');
  var currentScene = '1';
  var Scenes = { enter: {}, leave: {} };

  function setScene(n) {
    if (n === currentScene) return;
    if (Scenes.leave[currentScene]) Scenes.leave[currentScene]();
    currentScene = n;
    device.setAttribute('data-scene', n);
    steps.forEach(function (s) { s.classList.toggle('is-active', s.getAttribute('data-step') === n); });
    if (Scenes.enter[n]) Scenes.enter[n]();
  }
  if (device && steps.length) {
    steps[0].classList.add('is-active');
    var narrow = window.matchMedia('(max-width: 900px)').matches;
    var stepIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) setScene(en.target.getAttribute('data-step')); });
    }, { rootMargin: narrow ? '-62% 0px -22% 0px' : '-48% 0px -48% 0px' });
    steps.forEach(function (s) { stepIO.observe(s); });
  }

  // Scene 2 — the flight: a warp field, a clock in time-lapse, coins
  (function () {
    var cv = $('#warp');
    if (!cv) return;
    var ctx = cv.getContext('2d');
    var clock = $('#flightClock'), coins = $('#flightCoins'), where = $('#flightWhere');
    var LINES = ['Leaving Home’s bubble.', 'Past the Belt Moon, holding course.', 'Through the lavender drift.', 'The Full Moon is getting closer.'];
    var pts = [], raf = 0, timer = 0, w = 0, h = 0, start = 0;
    function size() {
      var r = cv.getBoundingClientRect();
      var d = Math.min(window.devicePixelRatio || 1, 2);
      w = r.width || 294; h = r.height || 636;
      cv.width = w * d; cv.height = h * d;
      ctx.setTransform(d, 0, 0, d, 0, 0);
      pts = [];
      for (var i = 0; i < 260; i++) pts.push({ x: (Math.random() - 0.5) * w * 2, y: (Math.random() - 0.5) * h * 2, z: Math.random() * w, pz: 0 });
    }
    function frame() {
      ctx.fillStyle = 'rgba(6, 11, 28, 0.55)';
      ctx.fillRect(0, 0, w, h);
      var cx = w / 2, cy = h * 0.44;
      for (var i = 0; i < pts.length; i++) {
        var p = pts[i];
        p.pz = p.z;
        p.z -= 6;
        if (p.z < 1) { p.x = (Math.random() - 0.5) * w * 2; p.y = (Math.random() - 0.5) * h * 2; p.z = w; p.pz = w; }
        var sx = cx + (p.x / p.z) * 120, sy = cy + (p.y / p.z) * 120;
        var px = cx + (p.x / p.pz) * 120, py = cy + (p.y / p.pz) * 120;
        var a = 1 - p.z / w;
        ctx.strokeStyle = 'rgba(' + (i % 5 ? '210,222,255' : '255,226,160') + ',' + a + ')';
        ctx.lineWidth = a * 2.2;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(sx, sy); ctx.stroke();
      }
      raf = requestAnimationFrame(frame);
    }
    function tick() {
      // a 25-minute flight in time-lapse: thirty seconds pass each second
      var elapsed = Math.floor((Date.now() - start) / 1000 * 30) + 1;
      var left = Math.max(0, 25 * 60 - elapsed);
      clock.textContent = Math.floor(left / 60) + ':' + ('0' + (left % 60)).slice(-2);
      coins.textContent = '+' + Math.floor(elapsed / 60);
      where.textContent = LINES[Math.min(LINES.length - 1, Math.floor(elapsed / 150) % LINES.length)];
    }
    Scenes.enter['2'] = function () {
      size();
      start = Date.now();
      tick();
      if (reduce) { frame(); cancelAnimationFrame(raf); return; }
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(frame);
      clearInterval(timer);
      timer = setInterval(tick, 100);
    };
    Scenes.leave['2'] = function () { cancelAnimationFrame(raf); clearInterval(timer); };
  })();

  // Scene 3 — the fact card: pick the right answer, stamp COLLECTED, repeat
  (function () {
    var flip = $('#cardFlip'), correct = $('#correctChoice');
    if (!flip) return;
    var timers = [];
    function clear() { timers.forEach(clearTimeout); timers = []; }
    function reset() { flip.classList.remove('flipped'); correct.classList.remove('correct-picked'); }
    function cycle() {
      reset();
      timers.push(setTimeout(function () { correct.classList.add('correct-picked'); }, 900));
      timers.push(setTimeout(function () { flip.classList.add('flipped'); }, 1800));
      if (!reduce) timers.push(setTimeout(cycle, 7600));
    }
    Scenes.enter['3'] = function () { clear(); cycle(); };
    Scenes.leave['3'] = function () { clear(); setTimeout(reset, 600); };
  })();

  /* ----------------------------------------------------------
     6. The night sky field: animated pieces where the screen can
        carry them, a constellation between, depth on scroll
     ---------------------------------------------------------- */
  var field = $('#skyField');
  if (field) {
    var pieces = $$('.piece', field);
    if (!reduce && window.innerWidth > 700) {
      var upIO = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (!en.isIntersecting) return;
          $$('[data-anim]', field).forEach(function (p) {
            liveArt($('img', p), p.getAttribute('data-anim'));
          });
          upIO.disconnect();
        });
      }, { rootMargin: '400px 0px' });
      upIO.observe(field);
    }

    var svg = $('#constellation');
    var LINKS = [[8, 0, 6], [0, 1, 7], [2, 9, 3], [2, 4, 11], [4, 5, 10]];
    function drawConstellation() {
      var fr = field.getBoundingClientRect();
      var pos = pieces.map(function (p) {
        var r = p.getBoundingClientRect();
        return [r.left - fr.left + r.width / 2, r.top - fr.top + r.height / 2];
      });
      svg.setAttribute('viewBox', '0 0 ' + fr.width + ' ' + fr.height);
      svg.innerHTML = LINKS.map(function (chain) {
        return '<path d="M' + chain.map(function (i) { return pos[i].join(' '); }).join(' L') + '"/>';
      }).join('');
    }
    drawConstellation();
    window.addEventListener('resize', drawConstellation);

    if (hasGsap && !reduce) {
      gsap.set(pieces, { xPercent: -50, yPercent: -50, x: 0, y: 0 });
      pieces.forEach(function (p, i) {
        var depth = 0.4 + ((i * 37) % 10) / 10;
        gsap.fromTo(p, { y: 90 * depth }, {
          y: -90 * depth, ease: 'none',
          scrollTrigger: { trigger: field, start: 'top bottom', end: 'bottom top', scrub: true }
        });
        gsap.from($('.pf', p), {
          opacity: 0, scale: 0.2, duration: 1.2, ease: 'back.out(1.8)', delay: (i % 7) * 0.08,
          scrollTrigger: { trigger: field, start: 'top 75%' }
        });
      });
      if (finePointer) {
        var movers = pieces.map(function (p, i) { return { fn: gsap.quickTo(p, 'x', { duration: 1.2, ease: 'power3' }), d: 10 + (i % 5) * 7 }; });
        field.addEventListener('pointermove', function (e) {
          var r = field.getBoundingClientRect();
          var nx = (e.clientX - r.left) / r.width - 0.5;
          movers.forEach(function (m) { m.fn(nx * -m.d); });
        });
      }
      gsap.from('.sky-observatory .dome', { y: 80, duration: 1.2, ease: 'expo.out', scrollTrigger: { trigger: '.sky-observatory', start: 'top 95%' } });
    }
  }

  /* ----------------------------------------------------------
     7. The bento's small motions
     ---------------------------------------------------------- */
  var rain = $('#coinRain');
  if (rain && !reduce) {
    for (var c = 0; c < 14; c++) {
      var coin = document.createElement('i');
      coin.className = 'coin';
      coin.style.left = (58 + Math.random() * 40) + '%';
      coin.style.setProperty('--d', (5 + Math.random() * 6) + 's');
      coin.style.setProperty('--dl', (-Math.random() * 10) + 's');
      coin.style.transform = 'scale(' + (0.6 + Math.random() * 0.8) + ')';
      rain.appendChild(coin);
    }
  }
  var diff = $('#diffMeter');
  if (diff && !reduce) {
    var dIdx = 1, dOpts = $$('span', diff);
    setInterval(function () {
      dIdx = (dIdx + 1) % dOpts.length;
      dOpts.forEach(function (o, i) { o.classList.toggle('on', i === dIdx); });
    }, 2200);
  }

  /* ----------------------------------------------------------
     8. Pointer effects: spotlight cards, 3D tilt, magnetic CTAs
        (after Aceternity's Card Spotlight and Magic UI's patterns)
     ---------------------------------------------------------- */
  if (finePointer) {
    document.addEventListener('pointermove', function (e) {
      var card = e.target.closest && e.target.closest('.spot');
      if (!card) return;
      var r = card.getBoundingClientRect();
      card.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      card.style.setProperty('--my', (e.clientY - r.top) + 'px');
    }, { passive: true });

    if (hasGsap && !reduce) {
      $$('.tilt').forEach(function (el) {
        var rx = gsap.quickTo(el, 'rotationX', { duration: 0.6, ease: 'power3' });
        var ry = gsap.quickTo(el, 'rotationY', { duration: 0.6, ease: 'power3' });
        gsap.set(el, { transformPerspective: 900 });
        el.addEventListener('pointermove', function (e) {
          var r = el.getBoundingClientRect();
          ry(((e.clientX - r.left) / r.width - 0.5) * 12);
          rx(((e.clientY - r.top) / r.height - 0.5) * -12);
        });
        el.addEventListener('pointerleave', function () { rx(0); ry(0); });
      });

      $$('.magnetic').forEach(function (el) {
        var qx = gsap.quickTo(el, 'x', { duration: 0.5, ease: 'power3' });
        var qy = gsap.quickTo(el, 'y', { duration: 0.5, ease: 'power3' });
        el.addEventListener('pointermove', function (e) {
          var r = el.getBoundingClientRect();
          qx((e.clientX - r.left - r.width / 2) * 0.28);
          qy((e.clientY - r.top - r.height / 2) * 0.28);
        });
        el.addEventListener('pointerleave', function () {
          gsap.to(el, { x: 0, y: 0, duration: 0.9, ease: 'elastic.out(1, 0.4)' });
        });
      });

      // the companion turns toward the pointer
      var comp = $('#companion');
      if (comp) {
        var cX = gsap.quickTo(comp, 'rotationY', { duration: 1.2, ease: 'power3' });
        var cY = gsap.quickTo(comp, 'rotationX', { duration: 1.2, ease: 'power3' });
        window.addEventListener('pointermove', function (e) {
          cX((e.clientX / window.innerWidth - 0.5) * 22);
          cY((e.clientY / window.innerHeight - 0.5) * -22);
        }, { passive: true });
      }
    }
  }

  /* ----------------------------------------------------------
     9. A real card to answer
     ---------------------------------------------------------- */
  (function () {
    var card = $('#quizCard'), out = $('#quizResult');
    if (!card) return;
    var opts = $$('.quiz-opt', card);
    var WHY = 'Retinal disparity and convergence are binocular cues: both depend on comparing input from two eyes to judge depth.';
    function reset() {
      opts.forEach(function (o) { o.disabled = false; o.classList.remove('is-right', 'is-wrong', 'is-dim'); });
      card.classList.remove('collected');
      out.classList.remove('show');
      out.innerHTML = '';
      opts[0].focus();
    }
    opts.forEach(function (o) {
      o.addEventListener('click', function () {
        var right = o.hasAttribute('data-right');
        opts.forEach(function (x) {
          x.disabled = true;
          if (x.hasAttribute('data-right')) x.classList.add('is-right');
          else if (x !== o) x.classList.add('is-dim');
        });
        if (right) {
          card.classList.add('collected');
          out.innerHTML = '<strong>Collected &middot; +5 coins.</strong> ' + WHY;
        } else {
          o.classList.add('is-wrong');
          out.innerHTML = '<strong>Not quite.</strong> ' + WHY + ' In the app, you’d draw a fresh card now.';
        }
        var again = document.createElement('button');
        again.type = 'button';
        again.className = 'again';
        again.textContent = 'Draw again';
        again.addEventListener('click', reset);
        out.appendChild(document.createElement('br'));
        out.appendChild(again);
        out.classList.add('show');
      });
    });
  })();

  /* ----------------------------------------------------------
     10. Choreography (GSAP): the hero's arrival, liftoff on
         scroll, headings rising word by word, sections revealing
     ---------------------------------------------------------- */
  if (!hasGsap || reduce) {
    html.classList.remove('intro');
    return;
  }

  // Split only once the faces are in, so words are measured in Fraunces.
  // Wait for that one face only: the hero is invisible until this runs.
  var facesReady = document.fonts && document.fonts.load
    ? document.fonts.load('600 60px Fraunces').catch(function () {}) : Promise.resolve();
  Promise.race([facesReady, new Promise(function (r) { setTimeout(r, 1000); })]).then(choreograph);

  function choreograph() {
  // the hero
  var title = $('#heroTitle');
  var intro = gsap.timeline({ defaults: { ease: 'expo.out' } });
  gsap.set('[data-intro]', { opacity: 0, y: 34 });
  gsap.set('#orbitStage', { y: 0, scale: 0.7 });
  html.classList.remove('intro');

  if (title && window.SplitText) {
    var em = $('em', title);
    var plain = document.createElement('span');
    while (title.firstChild && title.firstChild !== em) plain.appendChild(title.firstChild);
    title.insertBefore(plain, em);
    var split = new SplitText(plain, { type: 'words,chars', mask: 'words', wordsClass: 'split' });
    intro.from(split.chars, { yPercent: 120, rotate: 10, duration: 1.3, stagger: 0.022 }, 0.15);
    intro.from(em, { opacity: 0, filter: 'blur(14px)', scale: 0.92, duration: 1.6, transformOrigin: '0% 70%' }, 0.55);
  }
  intro.to('#orbitStage', { opacity: 1, scale: 1, duration: 2.2, ease: 'expo.out' }, 0.1);
  intro.to('.hero-copy [data-intro]', { opacity: 1, y: 0, duration: 1.2, stagger: 0.1 }, 0.35);

  // liftoff: the hero drifts away as the stars stretch into a warp
  gsap.timeline({
    scrollTrigger: {
      trigger: '.hero', start: 'top top', end: 'bottom top', scrub: 0.6,
      onUpdate: function (self) { Sky.setWarp(Math.sin(Math.min(1, self.progress * 1.25) * Math.PI) * 1.1); },
      onLeave: function () { Sky.setWarp(0); },
      onLeaveBack: function () { Sky.setWarp(0); }
    }
  })
    .to('.hero-copy', { y: -120, opacity: 0, ease: 'none' }, 0)
    .to('#companion', { scale: 1.5, y: -60, ease: 'none' }, 0)
    .to('.orbit-stage .orbit, .orbit-stage .orbiter', { scale: 1.6, opacity: 0, ease: 'none' }, 0)
    .to('.hero-scroll', { opacity: 0, ease: 'none' }, 0);

  // headings that rise word by word
  // (all below the fold, so these can wait for every face)
  if (window.SplitText) {
    (document.fonts ? document.fonts.ready : Promise.resolve()).then(function () {
    $$('.split-words').forEach(function (h) {
      var s = new SplitText(h, { type: 'words', mask: 'words', wordsClass: 'split' });
      gsap.from(s.words, {
        yPercent: 110, duration: 1.1, ease: 'expo.out', stagger: 0.05,
        scrollTrigger: { trigger: h, start: 'top 86%' }
      });
    });
    });
  }

  // everything else fades up in batches
  gsap.set('[data-reveal]', { opacity: 0, y: 44 });
  ScrollTrigger.batch('[data-reveal]', {
    start: 'top 88%',
    onEnter: function (batch) {
      gsap.to(batch, { opacity: 1, y: 0, duration: 1.1, ease: 'expo.out', stagger: 0.09, overwrite: true });
    }
  });

  // numbers count up
  $$('[data-count]').forEach(function (el) {
    var to = +el.getAttribute('data-count');
    if (!to) return;
    var o = { v: 0 };
    gsap.to(o, {
      v: to, duration: 1.8, ease: 'power3.out',
      scrollTrigger: { trigger: el, start: 'top 90%' },
      onUpdate: function () { el.textContent = Math.round(o.v).toLocaleString('en-US'); }
    });
  });

  // the device arrives from depth
  gsap.from('#device', {
    y: 120, rotateX: 18, scale: 0.9, opacity: 0, duration: 1.4, ease: 'expo.out',
    scrollTrigger: { trigger: '.loop', start: 'top 70%' }
  });

  // the closing moonrise
  gsap.fromTo('#moonrise', { y: 260, scale: 0.8 }, {
    y: 0, scale: 1, ease: 'none',
    scrollTrigger: { trigger: '.closing', start: 'top bottom', end: 'bottom bottom', scrub: true }
  });

  // the belt leans with scroll speed
  var beltEl = $('.belt');
  if (beltEl) {
    var skew = gsap.quickTo(beltEl, 'skewX', { duration: 0.6, ease: 'power3' });
    ScrollTrigger.create({
      onUpdate: function (self) { skew(gsap.utils.clamp(-6, 6, self.getVelocity() / -300)); }
    });
  }

  ScrollTrigger.refresh();
  window.addEventListener('load', function () { ScrollTrigger.refresh(); });
  }
})();
