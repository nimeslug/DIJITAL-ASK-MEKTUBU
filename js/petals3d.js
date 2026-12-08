/* ══════════════════════════════════════════
   PETALS 3D — "Buketini Kabul Et" deyince süzülen gerçek taç yaprakları
   - Butonun olduğu yerden pembe lilyum ve beyaz gül yaprakları havaya saçılır,
     ardından ekranın üstünden yenileri dönerek, savrularak süzülür.
   - Three.js, buket ile aynı adresten yüklenir (tarayıcı önbelleğinden gelir).
   - Kullanım: window.startPetalRain(butonElementi) → Promise
   ══════════════════════════════════════════ */
(function () {
  let running = false;

  window.startPetalRain = function (originEl) {
    if (running) return Promise.resolve();
    try {
      const t = document.createElement('canvas');
      if (!(t.getContext('webgl2') || t.getContext('webgl'))) return Promise.reject(new Error('WebGL yok'));
    } catch (e) { return Promise.reject(e); }
    running = true;
    return import('three').then(THREE => rain(THREE, originEl)).catch(err => { running = false; throw err; });
  };

  function rain(THREE, originEl) {
    const PI = Math.PI, TAU = PI * 2;
    const lerp = (a, b, t) => a + (b - a) * t;
    const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const rnd = (a, b) => a + Math.random() * (b - a);

    /* Tam ekran şeffaf tuval */
    const canvas = document.createElement('canvas');
    canvas.className = 'petal-canvas';
    document.body.appendChild(canvas);

    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
    camera.position.set(0, 0, 10);
    scene.add(new THREE.HemisphereLight('#fff3f6', '#5a2a3a', 1.4));
    const sun = new THREE.DirectionalLight('#fff1ea', 2.2); sun.position.set(-3, 5, 6); scene.add(sun);
    const back = new THREE.DirectionalLight('#ffc4d2', 1.2); back.position.set(3, -2, -5); scene.add(back);

    /* Görünen alanın yarı genişlik/yüksekliği (z = 0 düzleminde) */
    let halfH = 1, halfW = 1;
    function resize() {
      const w = window.innerWidth, h = window.innerHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.updateProjectionMatrix();
      halfH = Math.tan(camera.fov * PI / 360) * camera.position.z; halfW = halfH * camera.aspect;
    }
    resize(); window.addEventListener('resize', resize);

    /* Yaprak geometrisi: kıvrık, hafif çanak bir yüzey; renkler köşe renkleriyle */
    function petalGeometry(kind) {
      const nu = 10, nv = kind === 'lily' ? 18 : 12;
      const pos = [], col = [], idx = [];
      const c = new THREE.Color();
      const rose = { base: new THREE.Color('#e6dcc2'), body: new THREE.Color('#fbf6ee'), edge: new THREE.Color('#f7dde1') };
      const lily = { mid: new THREE.Color('#cf3a74'), pink: new THREE.Color('#ee8fb0'), edge: new THREE.Color('#fdeef3'), throat: new THREE.Color('#c9cf7a') };
      for (let j = 0; j <= nv; j++) {
        for (let i = 0; i <= nu; i++) {
          const u = -1 + 2 * i / nu, v = j / nv;
          let x, y, z;
          if (kind === 'lily') {
            const hw = 0.2 * (0.15 * (1 - v) + Math.pow(Math.sin(PI * Math.pow(v, 0.8)), 0.9));
            x = u * hw; y = v - 0.5;
            z = 1.6 * x * x - 0.25 * v * v * v + 0.025 * Math.sin(v * 15) * Math.abs(u);  // çanak + uçta geriye kıvrılma
            const a = Math.abs(u);
            c.copy(lily.mid).lerp(lily.pink, sm(0.0, 0.55, a)).lerp(lily.edge, sm(0.5, 1, a));
            c.lerp(lily.edge, 0.6 * sm(0.75, 1, v));
            c.lerp(lily.throat, 0.7 * (1 - sm(0, 0.18, v)) * (1 - a));
          } else {
            const vv = v * (1 - 0.15 * u * u);
            const hw = 0.42 * (0.22 + 0.78 * Math.pow(Math.sin(PI * Math.min(1, vv * 0.66)), 0.75));
            x = u * hw; y = vv - 0.5;
            z = 0.9 * x * x + 0.18 * vv * vv - 0.12 * Math.pow(sm(0.5, 1, Math.abs(u)), 2) * vv;  // çanak + kıvrık kenar
            c.copy(rose.base).lerp(rose.body, sm(0, 0.4, vv)).lerp(rose.edge, 0.8 * sm(0.7, 1, vv) * (0.4 + 0.6 * Math.abs(u)));
          }
          pos.push(x, y, z); col.push(c.r, c.g, c.b);
        }
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const a = j * (nu + 1) + i, b = a + 1, cc = a + nu + 1, d = cc + 1;
        idx.push(a, b, d, a, d, cc);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(idx); g.computeVertexNormals();
      return g;
    }

    const mat = new THREE.MeshPhysicalMaterial({
      vertexColors: true, side: THREE.DoubleSide, roughness: 0.55,
      sheen: 0.6, sheenColor: new THREE.Color('#ffe6ee'), transparent: true, opacity: 1
    });

    /* Butonun ekrandaki yeri → 3D dünyadaki nokta */
    let origin = new THREE.Vector3(0, -halfH * 0.3, 0);
    if (originEl) {
      const r = originEl.getBoundingClientRect();
      const nx = ((r.left + r.width / 2) / window.innerWidth) * 2 - 1;
      const ny = -(((r.top + r.height / 2) / window.innerHeight) * 2 - 1);
      origin.set(nx * halfW, ny * halfH, 0);
    }

    const ROSE_N = 110, LILY_N = 80, BURST = 0.35;   // BURST: patlamayla saçılan yaprak oranı
    const groups = [];
    [['rose', ROSE_N], ['lily', LILY_N]].forEach(([kind, n]) => {
      const mesh = new THREE.InstancedMesh(petalGeometry(kind), mat, n);
      mesh.frustumCulled = false;
      const P = [];
      for (let i = 0; i < n; i++) {
        const burst = Math.random() < BURST;
        const p = {
          pos: new THREE.Vector3(), vel: new THREE.Vector3(),
          rot: new THREE.Euler(rnd(0, TAU), rnd(0, TAU), rnd(0, TAU)),
          spin: new THREE.Vector3(rnd(-2.2, 2.2), rnd(-1.6, 1.6), rnd(-2.6, 2.6)),
          sway: rnd(0.4, 1.1), freq: rnd(0.7, 1.6), ph: rnd(0, TAU),
          scale: kind === 'lily' ? rnd(0.55, 0.85) : rnd(0.38, 0.6),
          delay: burst ? rnd(0, 0.25) : rnd(0.3, 7.5), started: false
        };
        if (burst) {
          p.pos.copy(origin).add(new THREE.Vector3(rnd(-0.3, 0.3), rnd(-0.1, 0.1), rnd(-0.5, 0.5)));
          const a = rnd(PI * 0.15, PI * 0.85), sp = rnd(3.5, 7.5);
          p.vel.set(Math.cos(a) * sp, Math.sin(a) * sp, rnd(-1.5, 2.5));
        } else {
          p.pos.set(rnd(-halfW * 1.1, halfW * 1.1), halfH + rnd(0.6, 2.5), rnd(-3.5, 3));
          p.vel.set(rnd(-0.3, 0.3), rnd(-0.9, -0.4), 0);
        }
        P.push(p);
      }
      groups.push({ mesh, P });
      scene.add(mesh);
    });

    const dummy = new THREE.Object3D();
    const clock = new THREE.Clock();
    const G = -2.4, DRAG = 1.9, END = 15;
    let fade = 1;

    function step() {
      const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
      let alive = 0;
      groups.forEach(({ mesh, P }) => {
        P.forEach((p, i) => {
          if (t < p.delay) { dummy.scale.setScalar(0.0001); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); alive++; return; }
          /* yerçekimi + hava direnci → yapraklar yavaşça süzülür */
          p.vel.y += G * dt;
          p.vel.multiplyScalar(1 - DRAG * dt * 0.5);
          if (p.vel.y < -1.6) p.vel.y = -1.6;
          p.pos.addScaledVector(p.vel, dt);
          p.pos.x += Math.sin(t * p.freq + p.ph) * p.sway * dt;          // savrulma
          p.pos.z += Math.cos(t * p.freq * 0.7 + p.ph) * 0.4 * dt;
          p.rot.x += p.spin.x * dt; p.rot.y += p.spin.y * dt;
          p.rot.z += p.spin.z * dt + Math.sin(t * p.freq + p.ph) * 0.02;
          dummy.position.copy(p.pos); dummy.rotation.copy(p.rot);
          const grow = Math.min(1, (t - p.delay) * 4);
          dummy.scale.setScalar(p.scale * grow);
          dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
          if (p.pos.y > -halfH - 1.5) alive++;
        });
        mesh.instanceMatrix.needsUpdate = true;
      });
      if (t > END) fade = Math.max(0, fade - dt * 0.8);
      canvas.style.opacity = fade;
      renderer.render(scene, camera);
      if ((alive > 0 || t < 2) && fade > 0) requestAnimationFrame(step);
      else cleanup();
    }
    function cleanup() {
      window.removeEventListener('resize', resize);
      groups.forEach(({ mesh }) => mesh.geometry.dispose());
      mat.dispose(); renderer.dispose();
      canvas.remove(); running = false;
    }
    requestAnimationFrame(step);
  }
})();
