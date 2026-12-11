/* =========================================================
   SFONDO 3D INTERATTIVO (test)
   Un "terreno" di punti in prospettiva che ondeggia piano.
   - il mouse inclina la camera e solleva una collinetta di punti
     dove si trova il cursore
   - lo scorrimento della pagina fa avanzare le onde
   Compare solo dietro agli elementi elencati in DOVE.
   Per toglierlo: elimina la riga <script src="js/sfondo-3d.js">
   dall'HTML.
   ========================================================= */

(function () {
  /* ----- Dove mostrarlo (selettori CSS) ----- */
  const DOVE = ['#chi-sono', '#footer'];

  /* ----- Manopole ----- */
  const OPZIONI = {
    passo: 0.12,          // distanza fra i punti (più piccolo = più punti, più fitti)
    larghezza: 10,        // metà larghezza del terreno
    profonditaVicino: -5, // bordo vicino
    profonditaLontano: 15,// bordo lontano (orizzonte)
    altezzaOnde: 0.45,    // quanto sono alte le onde
    velocita: 0.35,       // velocità delle onde
    dimensionePunti: 0.008, // grandezza dei punti
    raggioMouse: 160,     // raggio dell'effetto attorno al cursore (px)
    forzaMouse: 1.3,      // quanto si alza la collinetta sotto il cursore
    opacitaMax: 0.6,      // luminosità massima dei punti (0-1)
    colore: [31, 122, 140],       // colore di base (Dark Cyan)
    coloreMouse: [244, 240, 237], // colore vicino al cursore (bianco caldo)
  };

  const fermo = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DIST = 8;

  /* Griglia di punti (condivisa) */
  const punti = [];
  for (let z = OPZIONI.profonditaVicino; z <= OPZIONI.profonditaLontano; z += OPZIONI.passo) {
    for (let x = -OPZIONI.larghezza; x <= OPZIONI.larghezza; x += OPZIONI.passo) {
      punti.push(x, z);
    }
  }

  /* Colori precalcolati (sfumatura base -> mouse) */
  const PASSI_COLORE = 12;
  const colori = [];
  for (let i = 0; i <= PASSI_COLORE; i++) {
    const k = i / PASSI_COLORE;
    const c = OPZIONI.colore.map((v, j) => Math.round(v + (OPZIONI.coloreMouse[j] - v) * k));
    colori.push(`rgb(${c[0]},${c[1]},${c[2]})`);
  }

  function onda(x, z, t) {
    return OPZIONI.altezzaOnde * (
      Math.sin(x * 0.45 + t) * Math.cos(z * 0.38 + t * 0.8) +
      0.5 * Math.sin((x + z) * 0.27 - t * 1.3) +
      0.25 * Math.cos(Math.hypot(x, z - 6) * 0.7 - t * 1.6)
    );
  }

  /* Mouse: posizione sulla finestra */
  const mouse = { cx: -9999, cy: -9999, presente: false };
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    mouse.cx = e.clientX;
    mouse.cy = e.clientY;
    mouse.presente = true;
  }, { passive: true });
  document.addEventListener('pointerleave', () => { mouse.presente = false; });
  window.addEventListener('blur', () => { mouse.presente = false; });

  function creaSfondo(el) {
    const stile = getComputedStyle(el);
    if (stile.position === 'static') el.style.position = 'relative';
    el.style.isolation = 'isolate';
    el.style.overflow = 'hidden';

    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    Object.assign(canvas.style, {
      position: 'absolute', inset: '0', width: '100%', height: '100%',
      zIndex: '-1', pointerEvents: 'none', display: 'block',
    });
    el.prepend(canvas);
    const ctx = canvas.getContext('2d');

    let L = 0, A = 0;
    function ridimensiona() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      L = el.clientWidth;
      A = el.clientHeight;
      canvas.width = Math.round(L * dpr);
      canvas.height = Math.round(A * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    ridimensiona();
    new ResizeObserver(ridimensiona).observe(el);

    const cam = { yaw: 0, pitch: 0.36, attivo: 0 };

    function disegna(ms) {
      const t = (ms / 1000) * OPZIONI.velocita + window.scrollY * 0.0025;

      // mouse relativo a questo riquadro
      const r = el.getBoundingClientRect();
      const mx = mouse.cx - r.left, my = mouse.cy - r.top;
      const dentro = mouse.presente && mx >= 0 && mx <= L && my >= 0 && my <= A;
      const nx = dentro ? mx / L : 0.5, ny = dentro ? my / A : 0.5;

      cam.yaw += ((nx - 0.5) * 0.45 - cam.yaw) * 0.05;
      cam.pitch += ((0.36 + (ny - 0.5) * 0.14) - cam.pitch) * 0.05;
      cam.attivo += ((dentro ? 1 : 0) - cam.attivo) * 0.08;

      const cyw = Math.cos(cam.yaw), syw = Math.sin(cam.yaw);
      const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
      const f = Math.max(L * 0.5, A * 0.95);
      const ox = L / 2, oy = A * 0.4;
      const r2 = OPZIONI.raggioMouse * OPZIONI.raggioMouse;
      const zFar = DIST + OPZIONI.profonditaLontano;
      const margine = 40;

      ctx.clearRect(0, 0, L, A);
      let ultimoColore = -1;

      for (let i = 0; i < punti.length; i += 2) {
        const x = punti[i], z = punti[i + 1];

        // rotazione attorno all'asse verticale (yaw)
        const xr = x * cyw - z * syw;
        const zr = x * syw + z * cyw;

        // scarta subito i punti fuori dal riquadro (proiezione a terreno piatto)
        let zz = zr * cp + DIST;
        if (zz < 0.4) continue;
        let s = f / zz;
        let sx = ox + xr * s;
        if (sx < -margine || sx > L + margine) continue;

        let y = onda(x, z, t);
        let yy = y * cp + zr * sp;
        zz = -y * sp + zr * cp + DIST;
        if (zz < 0.4) continue;
        s = f / zz;
        sx = ox + xr * s;
        let sy = oy - yy * s;

        let vicino = 0;
        if (cam.attivo > 0.01) {
          const dx = sx - mx, dy = sy - my;
          const d2 = dx * dx + dy * dy;
          if (d2 < r2 * 4) {
            vicino = Math.exp(-d2 / r2) * cam.attivo;
            // solleva il punto e riproietta
            y += vicino * OPZIONI.forzaMouse;
            yy = y * cp + zr * sp;
            zz = -y * sp + zr * cp + DIST;
            if (zz < 0.4) continue;
            s = f / zz;
            sx = ox + xr * s;
            sy = oy - yy * s;
          }
        }

        if (sx < -4 || sx > L + 4 || sy < -4 || sy > A + 4) continue;

        // nebbia: i punti lontani svaniscono
        const nebbia = Math.max(0, 1 - (zz - 2) / (zFar - 2));
        const luce = 0.35 + 0.65 * Math.min(1, (y / OPZIONI.altezzaOnde + 1.5) / 3);
        const alpha = OPZIONI.opacitaMax * nebbia * nebbia * luce + vicino * 0.5;
        if (alpha < 0.02) continue;

        const c = Math.min(PASSI_COLORE, Math.round(vicino * PASSI_COLORE * 1.4));
        if (c !== ultimoColore) { ctx.fillStyle = colori[c]; ultimoColore = c; }
        ctx.globalAlpha = Math.min(1, alpha);

        const dim = Math.max(0.5, s * OPZIONI.dimensionePunti) * (1 + vicino * 0.6);
        ctx.fillRect(sx - dim / 2, sy - dim / 2, dim, dim);
      }
      ctx.globalAlpha = 1;
    }

    return { el, disegna, visibile: false };
  }

  const sfondi = DOVE
    .map((sel) => document.querySelector(sel))
    .filter(Boolean)
    .map(creaSfondo);
  if (!sfondi.length) return;

  if (fermo) {
    const tutti = () => sfondi.forEach((s) => s.disegna(0));
    tutti();
    window.addEventListener('resize', tutti);
    return;
  }

  // anima solo i riquadri visibili sullo schermo
  const osservatore = new IntersectionObserver((voci) => {
    voci.forEach((v) => {
      const s = sfondi.find((x) => x.el === v.target);
      if (s) s.visibile = v.isIntersecting;
    });
  });
  sfondi.forEach((s) => osservatore.observe(s.el));

  function ciclo(ms) {
    if (!document.hidden) sfondi.forEach((s) => { if (s.visibile) s.disegna(ms); });
    requestAnimationFrame(ciclo);
  }
  requestAnimationFrame(ciclo);
})();
