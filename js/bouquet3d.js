/* ══════════════════════════════════════════
   BOUQUET 3D — Gerçekçi zambak & gül buketi
   Three.js ile tamamen kodla üretilir (hiç görsel dosyası yok).
   - Beyaz güller: 7 katmanlı, spiral dizilmiş, kenarı hafif pembe taç yapraklar
   - Pembe lilyumlar: geriye kıvrılan 6 taç yaprak, koyu benekler, başçıklar, dişicik
   - Kır çiçeği (gypsophila), gül ve zambak yaprakları, sargı kağıdı, saten kurdele
   - Açılma animasyonu (morph), hafif salınım, fareyle/dokunuşla hafif dönüş
   WebGL yoksa sayfadaki eski SVG buket görünmeye devam eder.
   ══════════════════════════════════════════ */
(function () {
  const container = document.getElementById('bouquetContainer');
  const canvas = document.getElementById('bouquet3d');
  if (!container || !canvas) return;

  /* WebGL desteği yoksa SVG yedeği kalır */
  try {
    const t = document.createElement('canvas');
    if (!(t.getContext('webgl2') || t.getContext('webgl'))) return;
  } catch (e) { return; }

  Promise.all([
    import('three'),
    import('three/addons/environments/RoomEnvironment.js'),
    import('three/addons/utils/BufferGeometryUtils.js')
  ]).then(([THREE, envMod, bgu]) => {
    init(THREE, envMod.RoomEnvironment, bgu.mergeGeometries);
  }).catch(err => {
    console.warn('3D buket yüklenemedi, SVG buket kullanılıyor.', err);
  });

  function init(THREE, RoomEnvironment, mergeGeometries) {
    /* ───────── Yardımcılar ───────── */
    const PI = Math.PI, TAU = PI * 2;
    const deg = d => d * PI / 180;
    const lerp = (a, b, t) => a + (b - a) * t;
    const clamp01 = x => Math.max(0, Math.min(1, x));
    const sm = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
    const V = (x, y, z) => new THREE.Vector3(x, y, z);

    function mulberry32(a) {
      return function () {
        a |= 0; a = a + 0x6D2B79F5 | 0;
        let t = Math.imul(a ^ a >>> 15, 1 | a);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
      };
    }
    const rng = mulberry32(20241214);
    const rr = (a, b) => a + (b - a) * rng();

    /* Izgara yüzey oluşturucu — iki durum (kapalı/açık) için morph destekli */
    class SurfaceBuilder {
      constructor() { this.p = []; this.m = []; this.uv = []; this.c = []; this.idx = []; this.n = 0; }
      grid(nu, nv, fnA, fnB, colFn) {
        const base = this.n, o = { x: 0, y: 0, z: 0 }, col = { r: 1, g: 1, b: 1 };
        for (let j = 0; j <= nv; j++) {
          for (let i = 0; i <= nu; i++) {
            const u = -1 + 2 * i / nu, v = j / nv;
            fnA(u, v, o); this.p.push(o.x, o.y, o.z);
            if (fnB) { fnB(u, v, o); this.m.push(o.x, o.y, o.z); }
            this.uv.push(i / nu, v);
            if (colFn) { colFn(u, v, col); this.c.push(col.r, col.g, col.b); }
          }
        }
        for (let j = 0; j < nv; j++) {
          for (let i = 0; i < nu; i++) {
            const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
            this.idx.push(a, b, d, a, d, c);
          }
        }
        this.n += (nu + 1) * (nv + 1);
      }
      build() {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
        if (this.c.length) g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
        g.setIndex(this.idx);
        g.computeVertexNormals();
        if (this.m.length) {
          const t = new THREE.BufferGeometry();
          const mp = new THREE.Float32BufferAttribute(this.m, 3);
          t.setAttribute('position', mp); t.setIndex(this.idx); t.computeVertexNormals();
          g.morphAttributes.position = [mp];
          g.morphAttributes.normal = [t.getAttribute('normal')];
          t.dispose();
        }
        g.computeBoundingSphere();
        return g;
      }
    }

    /* Bir taç yaprağın orta çizgisi: açı profiline göre tabandan uca entegre edilir */
    function centerline(L, r0, alphaFn) {
      const M = 60, r = [r0], h = [0], a = [alphaFn(0)];
      for (let k = 0; k < M; k++) {
        const v = (k + 0.5) / M, al = alphaFn(v);
        r.push(r[k] + Math.sin(al) * L / M);
        h.push(h[k] + Math.cos(al) * L / M);
        a.push(alphaFn((k + 1) / M));
      }
      return function (v, out) {
        const f = clamp01(v) * M, k = Math.min(M - 1, Math.floor(f)), t = f - k;
        out.r = lerp(r[k], r[k + 1], t); out.h = lerp(h[k], h[k + 1], t); out.a = lerp(a[k], a[k + 1], t);
      };
    }

    /* Kanvas dokuları */
    function canvasTex(w, h, draw, srgb) {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      draw(c.getContext('2d'), w, h);
      const t = new THREE.CanvasTexture(c);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 4;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    }
    const texRng = mulberry32(77);

    /* Gül yaprağı damar kabartması (tabandan uca ince çizgiler) */
    const petalBump = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 140; i++) {
        const x = texRng() * w, a = 0.05 + texRng() * 0.12;
        g.strokeStyle = texRng() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`;
        g.lineWidth = 0.6 + texRng() * 1.4;
        g.beginPath(); g.moveTo(x, h);
        g.bezierCurveTo(x + (texRng() - .5) * 18, h * .66, x + (texRng() - .5) * 18, h * .33, x + (texRng() - .5) * 26, 0);
        g.stroke();
      }
      for (let i = 0; i < 4000; i++) {
        g.fillStyle = `rgba(${texRng() > .5 ? 255 : 0},${texRng() > .5 ? 255 : 0},${texRng() > .5 ? 255 : 0},0.04)`;
        g.fillRect(texRng() * w, texRng() * h, 1.5, 1.5);
      }
    });

    /* Lilyum taç yaprağı rengi: ortası koyu pembe, kenarları açık pembe-beyaz, koyu benekler */
    const lilyMap = canvasTex(256, 512, (g, w, h) => {
      g.fillStyle = '#fdf1f4'; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y++) {
        const v = 1 - y / h;                                   // 0 = taban, 1 = uç
        const inten = (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, v * 1.15))) * (1 - Math.pow(Math.max(0, v - 0.55) / 0.45, 1.6) * 0.85);
        const half = w * (0.18 + 0.3 * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.1)));
        const gr = g.createLinearGradient(w / 2 - half, 0, w / 2 + half, 0);
        gr.addColorStop(0, 'rgba(232,140,172,0)');
        gr.addColorStop(0.3, `rgba(222,92,138,${0.75 * inten})`);
        gr.addColorStop(0.5, `rgba(205,58,112,${0.95 * inten})`);
        gr.addColorStop(0.7, `rgba(222,92,138,${0.75 * inten})`);
        gr.addColorStop(1, 'rgba(232,140,172,0)');
        g.fillStyle = gr; g.fillRect(w / 2 - half, y, half * 2, 1);
      }
      const grd = g.createLinearGradient(0, h, 0, h * 0.35);
      grd.addColorStop(0, 'rgba(175,195,90,0.9)');
      grd.addColorStop(0.3, 'rgba(225,210,120,0.35)');
      grd.addColorStop(1, 'rgba(230,235,200,0)');
      g.save(); g.beginPath();
      g.moveTo(w * .5, h); g.bezierCurveTo(w * .35, h * .9, w * .44, h * .75, w * .5, h * .62);
      g.bezierCurveTo(w * .56, h * .75, w * .65, h * .9, w * .5, h); g.fillStyle = grd; g.fill(); g.restore();
      g.strokeStyle = 'rgba(190,60,110,0.22)'; g.lineWidth = 1;
      for (let i = 0; i < 16; i++) {
        const x = w * (0.08 + 0.84 * i / 15);
        g.beginPath(); g.moveTo(w * .5 + (x - w * .5) * .2, h); g.quadraticCurveTo(x, h * .5, w * .5 + (x - w * .5) * .4, 0); g.stroke();
      }
      for (let i = 0; i < 70; i++) {
        const y = h * (0.42 + texRng() * 0.46), x = w * .5 + (texRng() - .5) * w * .5 * (1 - (y / h - .42));
        const r = 1.2 + texRng() * 3;
        g.fillStyle = `rgba(${120 + texRng() * 30},${15 + texRng() * 15},${55 + texRng() * 20},${0.55 + texRng() * 0.35})`;
        g.beginPath(); g.ellipse(x, y, r * .8, r * 1.3, 0, 0, TAU); g.fill();
      }
      const eg = g.createLinearGradient(0, 0, w, 0);
      eg.addColorStop(0, 'rgba(255,250,252,0.85)'); eg.addColorStop(.14, 'rgba(255,250,252,0)');
      eg.addColorStop(.86, 'rgba(255,250,252,0)'); eg.addColorStop(1, 'rgba(255,250,252,0.85)');
      g.fillStyle = eg; g.fillRect(0, 0, w, h);
    }, true);
    lilyMap.wrapS = lilyMap.wrapT = THREE.ClampToEdgeWrapping;

    /* Yaprak damarları (orta damar + yan damarlar) */
    const leafBump = canvasTex(256, 512, (g, w, h) => {
      g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 5;
      g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, 0); g.stroke();
      g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,0.3)';
      for (let i = 0; i < 11; i++) {
        const y = h * (0.95 - i * 0.085);
        g.beginPath(); g.moveTo(w / 2, y); g.quadraticCurveTo(w * .3, y - h * .05, 0, y - h * .12); g.stroke();
        g.beginPath(); g.moveTo(w / 2, y); g.quadraticCurveTo(w * .7, y - h * .05, w, y - h * .12); g.stroke();
      }
      for (let i = 0; i < 3000; i++) {
        g.fillStyle = `rgba(0,0,0,0.05)`; g.fillRect(texRng() * w, texRng() * h, 2, 2);
      }
    });

    /* Buruşuk kağıt dokusu */
    const paperBump = canvasTex(512, 512, (g, w, h) => {
      g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 70; i++) {
        const x = texRng() * w, y = texRng() * h, a = texRng() * PI, l = 60 + texRng() * 220;
        g.strokeStyle = `rgba(255,255,255,${0.05 + texRng() * 0.1})`; g.lineWidth = 1 + texRng() * 2;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
        g.strokeStyle = `rgba(0,0,0,${0.05 + texRng() * 0.1})`;
        g.beginPath(); g.moveTo(x + 2, y + 2); g.lineTo(x + 2 + Math.cos(a) * l, y + 2 + Math.sin(a) * l); g.stroke();
      }
      for (let i = 0; i < 20000; i++) {
        g.fillStyle = `rgba(${texRng() > .5 ? '255,255,255' : '0,0,0'},0.05)`;
        g.fillRect(texRng() * w, texRng() * h, 1, 1 + texRng() * 3);
      }
    });

    /* ───────── Malzemeler ───────── */
    const M = {
      rose: new THREE.MeshPhysicalMaterial({
        vertexColors: true, roughness: 0.6, sheen: 0.55, sheenRoughness: 0.45,
        sheenColor: new THREE.Color('#fff0f2'), side: THREE.DoubleSide,
        bumpMap: petalBump, bumpScale: 0.3
      }),
      lily: new THREE.MeshPhysicalMaterial({
        map: lilyMap, roughness: 0.42, sheen: 0.7, sheenRoughness: 0.5, sheenColor: new THREE.Color('#ffd6e2'),
        clearcoat: 0.18, clearcoatRoughness: 0.45, side: THREE.DoubleSide,
        bumpMap: petalBump, bumpScale: 0.35
      }),
      bud: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.45, clearcoat: 0.25, sheen: 0.4, sheenColor: new THREE.Color('#eef5d8') }),
      leaf: new THREE.MeshPhysicalMaterial({
        vertexColors: true, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.35,
        side: THREE.DoubleSide, bumpMap: leafBump, bumpScale: 1.2
      }),
      sepal: new THREE.MeshStandardMaterial({ color: '#3f6a2b', roughness: 0.6, side: THREE.DoubleSide }),
      stem: new THREE.MeshStandardMaterial({ color: '#3e6b2c', roughness: 0.55 }),
      stemCut: new THREE.MeshStandardMaterial({ color: '#b9cf8e', roughness: 0.8 }),
      filament: new THREE.MeshStandardMaterial({ color: '#f0cfd8', roughness: 0.5 }),
      anther: new THREE.MeshStandardMaterial({ color: '#6e2a0e', roughness: 0.95, bumpMap: paperBump, bumpScale: 3 }),
      stigma: new THREE.MeshPhysicalMaterial({ color: '#9bb556', roughness: 0.35, clearcoat: 0.6 }),
      gyp: new THREE.MeshStandardMaterial({ color: '#f5f1e8', roughness: 0.85 }),
      twig: new THREE.MeshStandardMaterial({ color: '#7d9a5e', roughness: 0.7 }),
      paperDark: new THREE.MeshStandardMaterial({ color: '#b4707f', roughness: 0.62, side: THREE.DoubleSide, bumpMap: paperBump, bumpScale: 2.2 }),
      paperIvory: new THREE.MeshStandardMaterial({ color: '#f7dfe3', roughness: 0.9, side: THREE.DoubleSide, bumpMap: paperBump, bumpScale: 2.5 }),
      ribbon: new THREE.MeshPhysicalMaterial({
        color: '#e0a99a', roughness: 0.3, metalness: 0.2, sheen: 1, sheenColor: new THREE.Color('#ffdccf'),
        sheenRoughness: 0.3, clearcoat: 0.3, side: THREE.DoubleSide
      })
    };

    /* ───────── GÜL ───────── */
    const ROSE_COUNTS = [3, 3, 4, 5, 5, 5, 6];
    function roseGeometry(size, seed, layersUsed) {
      const R = mulberry32(seed);
      const B = new SurfaceBuilder();
      const layers = ROSE_COUNTS.slice(0, layersUsed || ROSE_COUNTS.length);
      const N = layers.length;
      const main = new THREE.Color('#fbf6ee'), dark = new THREE.Color('#ddd2b0'), edge = new THREE.Color('#fffaf3');
      const tint = new THREE.Color('#f6d9dc');   // kıvrık kenarlarda çok hafif pembe
      for (let i = 0; i < N; i++) {
        const s = N === 1 ? 0 : i / (ROSE_COUNTS.length - 1);
        const cnt = layers[i], off = i * 2.39996 + R() * 0.6;
        for (let j = 0; j < cnt; j++) {
          const P = {
            phi: off + j * TAU / cnt + (R() - 0.5) * 0.35,
            L: size * (0.36 + 0.66 * s) * (0.92 + R() * 0.16),
            W: size * (0.29 + 0.33 * s) * (0.9 + R() * 0.2),
            r0: size * (0.015 + 0.08 * s),
            h0: size * (0.3 * Math.pow(1 - s, 1.3) - 0.06 * s),
            wav: R() * 6, br: 0.88 + R() * 0.22, s
          };
          const open = {
            a0: deg(3 + 24 * Math.pow(s, 1.3) + R() * 4), a1: deg(6 + 44 * Math.pow(s, 1.5) + R() * 6),
            rf: deg(4 + 46 * s * s), Rc: size * (0.12 + 0.42 * s), roll: 0.24 * Math.pow(s, 1.3), k: 1
          };
          const closed = {
            a0: open.a0 * 0.3, a1: open.a1 * 0.2 + deg(2), rf: 0, Rc: size * (0.1 + 0.32 * s), roll: 0, k: 0.3
          };
          for (const st of [open, closed]) {
            st.cl = centerline(P.L, P.r0, v => st.a0 + (st.a1 - st.a0) * Math.pow(v, 1.6) + st.rf * sm(0.68, 1, v));
          }
          const C = { r: 0, h: 0, a: 0 };
          const pt = st => (u, v, o) => {
            const vv = v * (1 - 0.15 * u * u);
            const hw = P.W * (0.16 + 0.84 * Math.pow(Math.sin(PI * Math.min(1, vv * 0.64)), 0.75));
            const x = u * hw, th = x / st.Rc;
            let xl = st.Rc * Math.sin(th), zin = st.Rc * (1 - Math.cos(th));
            const er = st.roll * P.L * Math.pow(sm(0.45, 1, Math.abs(u)), 2) * sm(0.3, 1, vv);
            zin -= er; xl += Math.sign(u) * er * 0.4;
            zin += 0.03 * P.L * Math.sin(u * 2.7 + P.wav) * vv * vv * vv * st.k;
            st.cl(vv, C);
            const ca = Math.cos(C.a), sa = Math.sin(C.a), cp = Math.cos(P.phi), sp = Math.sin(P.phi);
            const rad = C.r - zin * ca;
            o.x = rad * cp - xl * sp;
            o.z = rad * sp + xl * cp;
            o.y = P.h0 + C.h + zin * sa;
          };
          const col = (u, v, c) => {
            const vv = v * (1 - 0.15 * u * u);
            /* sahte ortam kapatma: yaprağın dibi ve iç katmanlar koyu, açıkta kalan kenar parlak */
            let k = lerp(0.4, 1, sm(0.0, 0.7, vv)) * (0.7 + 0.3 * s) * P.br;
            k += 0.25 * sm(0.88, 1, vv) * (1 - 0.5 * s);
            const e = 0.25 * sm(0.85, 1, vv) * (1 - s);
            c.r = lerp(lerp(dark.r, main.r, Math.min(k, 1)), edge.r, e) * (1 + Math.max(0, k - 1) * 0.6);
            c.g = lerp(lerp(dark.g, main.g, Math.min(k, 1)), edge.g, e) * (1 + Math.max(0, k - 1) * 0.6);
            c.b = lerp(lerp(dark.b, main.b, Math.min(k, 1)), edge.b, e) * (1 + Math.max(0, k - 1) * 0.6);
            const t = 0.5 * Math.pow(sm(0.45, 1, Math.abs(u)), 2) * sm(0.35, 1, vv) * s + 0.12 * sm(0.5, 1, vv) * s;
            c.r = lerp(c.r, tint.r, t); c.g = lerp(c.g, tint.g, t); c.b = lerp(c.b, tint.b, t);
          };
          B.grid(16, 20, pt(closed), pt(open), col);
          // dikkat: temel (A) = kapalı, morph (B) = açık
        }
      }
      return B.build();
    }

    /* Ortam kapatma (AO) pişirme: gülü küçük bir voksel ızgarasına döker, her noktadan
       yukarı doğru koni içinde ışın yürütüp "gökyüzünü görme" oranını hesaplar.
       Böylece yaprak aralarındaki derin boşluklar gerçekçi şekilde kararır. */
    const AO_DIRS = (() => {
      const d = [], n = 14;
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n, th = Math.acos(1 - t * (1 - Math.cos(deg(72)))), ph = i * 2.39996;
        d.push([Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph), Math.cos(th)]);
      }
      return d;
    })();
    function bakeAO(geo, strength, minV) {
      const P = (geo.morphAttributes.position && geo.morphAttributes.position[0]) || geo.getAttribute('position');
      const col = geo.getAttribute('color'), idx = geo.getIndex().array, A = P.array;
      let mnx = 1e9, mny = 1e9, mnz = 1e9, mxx = -1e9, mxy = -1e9, mxz = -1e9;
      for (let i = 0; i < A.length; i += 3) {
        mnx = Math.min(mnx, A[i]); mxx = Math.max(mxx, A[i]); mny = Math.min(mny, A[i + 1]);
        mxy = Math.max(mxy, A[i + 1]); mnz = Math.min(mnz, A[i + 2]); mxz = Math.max(mxz, A[i + 2]);
      }
      const ext = Math.max(mxx - mnx, mxy - mny, mxz - mnz), cell = ext / 44;
      const nx = Math.ceil((mxx - mnx) / cell) + 2, ny = Math.ceil((mxy - mny) / cell) + 2, nz = Math.ceil((mxz - mnz) / cell) + 2;
      const grid = new Uint8Array(nx * ny * nz);
      const mark = (x, y, z) => {
        const i = Math.floor((x - mnx) / cell), j = Math.floor((y - mny) / cell), k = Math.floor((z - mnz) / cell);
        grid[i + nx * (j + ny * k)] = 1;
      };
      for (let t = 0; t < idx.length; t += 3) {
        const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
        for (let s1 = 0; s1 <= 4; s1++) for (let s2 = 0; s2 <= 4 - s1; s2++) {
          const w1 = s1 / 4, w2 = s2 / 4, w0 = 1 - w1 - w2;
          mark(A[a] * w0 + A[b] * w1 + A[c] * w2, A[a + 1] * w0 + A[b + 1] * w1 + A[c + 1] * w2, A[a + 2] * w0 + A[b + 2] * w1 + A[c + 2] * w2);
        }
      }
      const step = cell * 0.85, maxSteps = Math.ceil(ext * 0.7 / step);
      for (let v = 0; v < A.length / 3; v++) {
        const px = A[v * 3], py = A[v * 3 + 1], pz = A[v * 3 + 2];
        let vis = 0, wsum = 0;
        for (const d of AO_DIRS) {
          let hit = false;
          for (let k = 2; k < maxSteps && !hit; k++) {
            const x = px + d[0] * step * k, y = py + d[1] * step * k, z = pz + d[2] * step * k;
            const i = Math.floor((x - mnx) / cell), j = Math.floor((y - mny) / cell), kk = Math.floor((z - mnz) / cell);
            if (i < 0 || j < 0 || kk < 0 || i >= nx || j >= ny || kk >= nz) break;
            if (grid[i + nx * (j + ny * kk)]) hit = true;
          }
          vis += hit ? 0 : d[3]; wsum += d[3];
        }
        const ao = lerp(minV, 1, Math.pow(vis / wsum, strength));
        /* gölgeler gri değil, sıcak pembemsi kararsın */
        col.setXYZ(v, col.getX(v) * (ao + (1 - ao) * 0.22), col.getY(v) * ao, col.getZ(v) * (ao + (1 - ao) * 0.1));
      }
      col.needsUpdate = true;
    }

    function sepalGeometry(size) {
      const B = new SurfaceBuilder();
      for (let j = 0; j < 5; j++) {
        const phi = j * TAU / 5 + 0.3, L = size * 0.55, W = size * 0.07;
        const cl = centerline(L, size * 0.06, v => deg(95) + deg(70) * v * v);
        const C = { r: 0, h: 0, a: 0 };
        const f = (u, v, o) => {
          const hw = W * Math.pow(1 - v, 0.9) * (0.4 + 0.6 * Math.sin(PI * Math.min(1, v * 2 + 0.2)));
          const x = u * hw; cl(v, C);
          const ca = Math.cos(C.a), sa = Math.sin(C.a), zin = -x * x * 6;
          const rad = C.r - zin * ca;
          o.x = rad * Math.cos(phi) - x * Math.sin(phi);
          o.z = rad * Math.sin(phi) + x * Math.cos(phi);
          o.y = -size * 0.04 + C.h + zin * sa;
        };
        B.grid(4, 8, f, null, null);
      }
      return B.build();
    }

    function makeRose(size, seed, bud) {
      const g = new THREE.Group();
      const geo = roseGeometry(size, seed, bud ? 4 : 7);
      bakeAO(geo, 0.75, bud ? 0.55 : 0.38);
      const mesh = new THREE.Mesh(geo, M.rose);
      mesh.castShadow = mesh.receiveShadow = true;
      g.add(mesh);
      const sep = new THREE.Mesh(sepalGeometry(size), M.sepal); sep.castShadow = true; g.add(sep);
      const hip = new THREE.Mesh(new THREE.SphereGeometry(size * 0.12, 16, 12), M.stem);
      hip.scale.set(1, 1.1, 1); hip.position.y = -size * 0.1; g.add(hip);
      g.userData = { morphMesh: mesh, openTo: bud ? 0.2 : 1 };
      return g;
    }

    /* ───────── ZAMBAK ───────── */
    function lilyGeometry(L, seed) {
      const R = mulberry32(seed);
      const B = new SurfaceBuilder();
      for (let j = 0; j < 6; j++) {
        const outer = j % 2 === 0;
        const P = {
          phi: j * TAU / 6 + (R() - 0.5) * 0.12,
          L: L * (outer ? 1.0 : 0.97) * (0.96 + R() * 0.08),
          W: L * (outer ? 0.16 : 0.22),
          r0: L * 0.03, h0: outer ? -L * 0.015 : 0, seed: R() * 10
        };
        const open = { a0: deg(outer ? 22 : 18), a1: deg(outer ? 128 : 120) + (R() - .5) * 0.2, Rc: L * 8, q: 1, ruf: 1 };
        const closed = { a0: deg(2), a1: deg(5), Rc: L * 0.11, q: 0, ruf: 0 };
        for (const st of [open, closed]) {
          st.cl = centerline(P.L, P.r0, v => st.a0 + (st.a1 - st.a0) * Math.pow(sm(0.08, 1, v), 1.25));
        }
        const C = { r: 0, h: 0, a: 0 };
        const pt = st => (u, v, o) => {
          const hw = P.W * (0.16 * (1 - v) + 0.9 * Math.pow(Math.sin(PI * Math.pow(v, 0.8)), 0.9));
          const x = u * hw, th = x / st.Rc;
          let xl = st.Rc * Math.sin(th), zin = st.Rc * (1 - Math.cos(th));
          zin += st.q * lerp(2.6, -2.2, sm(0.35, 0.95, v)) * x * x / P.L;
          zin -= st.q * 0.02 * P.L * Math.exp(-u * u / 0.03) * (1 - v);
          zin += st.ruf * 0.028 * P.L * Math.sin(v * 17 + P.seed) * sm(0.55, 1, Math.abs(u)) * sm(0.25, 0.85, v);
          st.cl(v, C);
          const ca = Math.cos(C.a), sa = Math.sin(C.a), cp = Math.cos(P.phi), sp = Math.sin(P.phi);
          const rad = C.r - zin * ca;
          o.x = rad * cp - xl * sp; o.z = rad * sp + xl * cp; o.y = P.h0 + C.h + zin * sa;
        };
        B.grid(10, 22, pt(closed), pt(open), null);
      }
      return B.build();
    }

    function makeLily(L, seed, openTo) {
      const g = new THREE.Group();
      const mesh = new THREE.Mesh(lilyGeometry(L, seed), M.lily);
      mesh.castShadow = mesh.receiveShadow = true;
      g.add(mesh);
      /* Erkek organlar ve dişicik */
      const sex = new THREE.Group();
      const fil = [];
      const anthers = new THREE.Group();
      for (let k = 0; k < 6; k++) {
        const phi = k * TAU / 6 + 0.5 + (rng() - .5) * 0.3, rad = L * (0.3 + rng() * 0.05), hgt = L * (0.5 + rng() * 0.06);
        const cp = Math.cos(phi), sp = Math.sin(phi);
        const curve = new THREE.CatmullRomCurve3([
          V(0, 0.02 * L, 0), V(cp * rad * .3, hgt * .45, sp * rad * .3), V(cp * rad * .75, hgt * .85, sp * rad * .75), V(cp * rad, hgt, sp * rad)
        ]);
        fil.push(new THREE.TubeGeometry(curve, 16, L * 0.009, 5, false));
        const an = new THREE.Mesh(new THREE.CapsuleGeometry(L * 0.016, L * 0.085, 4, 8), M.anther);
        an.position.set(cp * rad, hgt + L * 0.012, sp * rad);
        an.rotation.order = 'YXZ';
        an.rotation.y = -phi; an.rotation.z = PI / 2 + (rng() - .5) * 0.5;
        an.castShadow = true;
        anthers.add(an);
      }
      const pcurve = new THREE.CatmullRomCurve3([V(0, 0, 0), V(0.03 * L, 0.3 * L, 0.01 * L), V(0.07 * L, 0.6 * L, 0.03 * L)]);
      fil.push(new THREE.TubeGeometry(pcurve, 16, L * 0.014, 6, false));
      const fm = new THREE.Mesh(mergeGeometries(fil), M.filament); fm.castShadow = true;
      sex.add(fm, anthers);
      for (let k = 0; k < 3; k++) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(L * 0.024, 10, 8), M.stigma);
        s.position.set(0.07 * L + Math.cos(k * TAU / 3) * L * 0.018, 0.61 * L, 0.03 * L + Math.sin(k * TAU / 3) * L * 0.018);
        sex.add(s);
      }
      g.add(sex);
      const base = new THREE.Mesh(new THREE.SphereGeometry(L * 0.06, 14, 10), M.stem);
      base.scale.set(1, 1.6, 1); base.position.y = -L * 0.06; g.add(base);
      g.userData = { morphMesh: mesh, openTo: openTo || 1, sex };
      return g;
    }

    function makeLilyBud(L) {
      const B = new SurfaceBuilder();
      const cBase = new THREE.Color('#5d7a30'), cTip = new THREE.Color('#e7a9bf');
      const f = (u, v, o) => {
        const th = (u + 1) * PI;
        const prof = Math.pow(Math.sin(PI * Math.pow(v, 0.72)), 0.85) * (1 - 0.15 * v);
        const ridge = 1 + 0.08 * Math.abs(Math.cos(3 * th));
        const r = L * 0.13 * prof * ridge + L * 0.02 * (1 - v);
        const bend = L * 0.08 * v * v;
        o.x = r * Math.cos(th) + bend; o.z = r * Math.sin(th); o.y = v * L;
      };
      const col = (u, v, c) => { const t = sm(0.1, 0.8, v); c.r = lerp(cBase.r, cTip.r, t); c.g = lerp(cBase.g, cTip.g, t); c.b = lerp(cBase.b, cTip.b, t); };
      B.grid(36, 24, f, null, col);
      const m = new THREE.Mesh(B.build(), M.bud); m.castShadow = m.receiveShadow = true;
      const g = new THREE.Group(); g.add(m);
      g.userData = { openTo: 0 };
      return g;
    }

    /* ───────── YAPRAKLAR ───────── */
    const leafDark = new THREE.Color('#203f17'), leafMid = new THREE.Color('#2f5a22'), leafRib = new THREE.Color('#6d9a4c');
    function leafletGeometry(len, wid, opts) {
      const B = new SurfaceBuilder();
      const serr = opts.serr || 0, fold = opts.fold || 0.25, arch = opts.arch || 0.2, tw = opts.twist || 0;
      const f = (u, v, o) => {
        const saw = serr ? 1 + serr * (1 - 2 * Math.abs((v * 14) % 1 - 0.5)) * sm(0.05, 0.3, v) : 1;
        const hw = wid * Math.pow(Math.sin(PI * Math.pow(v, opts.shape || 0.75)), 0.9) * saw;
        const x = u * hw;
        const y = v * len;
        let z = fold * Math.abs(x) + arch * len * v * v + 0.02 * len * Math.sin(v * 9 + u) * Math.abs(u);
        const a = tw * v;
        o.x = x * Math.cos(a) - z * Math.sin(a) * 0.3; o.y = y; o.z = z + x * Math.sin(a);
      };
      const col = (u, v, c) => {
        const rib = Math.exp(-u * u / 0.006) * (1 - v * 0.6);
        const k = sm(0, 0.3, v) * (1 - 0.3 * sm(0.8, 1, v));
        c.r = lerp(lerp(leafDark.r, leafMid.r, k), leafRib.r, rib);
        c.g = lerp(lerp(leafDark.g, leafMid.g, k), leafRib.g, rib);
        c.b = lerp(lerp(leafDark.b, leafMid.b, k), leafRib.b, rib);
      };
      B.grid(8, 16, f, null, col);
      return B.build();
    }

    /* Yaprağı verilen noktaya, verilen yöne ve yüzey normaline göre yerleştir */
    function placeMatrix(pos, dir, faceHint) {
      const y = dir.clone().normalize();
      let z = faceHint.clone().sub(y.clone().multiplyScalar(faceHint.dot(y))).normalize();
      const x = new THREE.Vector3().crossVectors(y, z).normalize();
      z = new THREE.Vector3().crossVectors(x, y).normalize();
      const m = new THREE.Matrix4().makeBasis(x, y, z); m.setPosition(pos);
      return m;
    }

    /* Gül yaprağı demeti: sap + 5 yaprakçık */
    function roseLeafSpray(pos, dir, face, scale) {
      const parts = [];
      const base = placeMatrix(pos, dir, face);
      const petLen = 0.42 * scale;
      const pc = new THREE.CatmullRomCurve3([V(0, 0, 0), V(0, petLen * .5, 0.02 * scale), V(0, petLen, 0.05 * scale)]);
      const pet = new THREE.TubeGeometry(pc, 8, 0.008 * scale, 5, false); pet.applyMatrix4(base);
      const leaves = [];
      const add = (t, ang, len, wid) => {
        const g = leafletGeometry(len, wid, { serr: 0.07, fold: 0.3, arch: 0.18, shape: 0.7, twist: (rng() - .5) * .4 });
        const m = new THREE.Matrix4().makeRotationZ(ang);
        const pp = pc.getPoint(t);
        m.setPosition(pp);
        g.applyMatrix4(new THREE.Matrix4().makeRotationX(-0.25));
        g.applyMatrix4(m); g.applyMatrix4(base); leaves.push(g);
      };
      add(1, 0, 0.36 * scale, 0.11 * scale);
      add(0.72, 1.0, 0.27 * scale, 0.085 * scale); add(0.72, -1.0, 0.27 * scale, 0.085 * scale);
      add(0.42, 1.15, 0.21 * scale, 0.07 * scale); add(0.42, -1.15, 0.21 * scale, 0.07 * scale);
      return { stems: [pet], leaves };
    }

    function longLeaf(pos, dir, face, len) {
      const g = leafletGeometry(len, len * 0.11, { fold: 0.15, arch: 0.35, shape: 0.6, twist: (rng() - .5) * 0.8 });
      g.applyMatrix4(placeMatrix(pos, dir, face));
      return g;
    }

    /* ───────── KIR ÇİÇEĞİ (Gypsophila) ───────── */
    function gypsophila(sprays, count) {
      const twigs = [], floretM = [];
      const tmp = new THREE.Object3D();
      for (const sp of sprays) {
        const O = sp.o, d = sp.d.clone().normalize();
        const len = sp.len;
        const side = new THREE.Vector3().crossVectors(d, V(0, 0, 1)).normalize();
        const up2 = new THREE.Vector3().crossVectors(side, d).normalize();
        const main = new THREE.CatmullRomCurve3([O, O.clone().addScaledVector(d, len * .5).addScaledVector(side, len * .05), O.clone().addScaledVector(d, len)]);
        twigs.push(new THREE.TubeGeometry(main, 10, 0.006, 4, false));
        const nb = 5 + Math.floor(rng() * 4);
        for (let b = 0; b < nb; b++) {
          const t = 0.45 + 0.55 * b / nb;
          const s = main.getPoint(t);
          const a = rng() * TAU, spread = 0.6 + rng() * 0.5;
          const bd = d.clone().addScaledVector(side, Math.cos(a) * spread).addScaledVector(up2, Math.sin(a) * spread).normalize();
          const bl = len * (0.22 + rng() * 0.2);
          const e = s.clone().addScaledVector(bd, bl);
          const bc = new THREE.CatmullRomCurve3([s, s.clone().addScaledVector(bd, bl * .5).addScaledVector(d, bl * .15), e]);
          twigs.push(new THREE.TubeGeometry(bc, 6, 0.004, 3, false));
          const nf = 5 + Math.floor(rng() * 7);
          for (let f = 0; f < nf; f++) {
            const fa = rng() * TAU, fr = rng() * 0.055;
            const p = e.clone().addScaledVector(side, Math.cos(fa) * fr).addScaledVector(up2, Math.sin(fa) * fr).addScaledVector(bd, rng() * 0.04 - 0.01);
            const sc = 0.012 + rng() * 0.009;
            tmp.position.copy(p); tmp.rotation.set(rng() * 3, rng() * 3, rng() * 3); tmp.scale.set(sc, sc * 0.7, sc);
            tmp.updateMatrix(); floretM.push(tmp.matrix.clone());
          }
        }
      }
      const g = new THREE.Group();
      const tw = new THREE.Mesh(mergeGeometries(twigs), M.twig); g.add(tw);
      const inst = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), M.gyp, floretM.length);
      floretM.forEach((m, i) => inst.setMatrixAt(i, m));
      const cA = new THREE.Color('#fbf8f1'), cB = new THREE.Color('#e9e2d2');
      for (let i = 0; i < floretM.length; i++) inst.setColorAt(i, rng() > .5 ? cA : cB);
      inst.castShadow = true; inst.receiveShadow = true;
      g.add(inst);
      return g;
    }

    /* ───────── SARGI KAĞIDI ───────── */
    function paperSheet(o) {
      const B = new SurfaceBuilder();
      const f = (a, b, out) => {
        const bb = lerp(o.b0 || -0.12, 1, b);
        const up = Math.max(0, bb), dn = Math.max(0, -bb);
        let r = o.rTie + (o.rTop - o.rTie) * Math.pow(up, 0.85) + dn * 0.6;
        const pl = 1 - Math.abs(Math.sin((a * o.pleats + o.ph) * PI / 2));
        r *= 1 + o.pleatAmp * (0.35 + 0.65 * up) * (pl - 0.5);
        r += o.flare * Math.pow(sm(0.72, 1, up), 2);
        const th = o.c + a * o.span;
        let y = o.yTie + (o.yTop - o.yTie) * bb;
        y += Math.pow(up, 3) * o.edge * Math.sin(a * 5.3 + o.ph * 3) - o.droop * Math.pow(sm(0.8, 1, up), 2);
        y -= o.slope * Math.abs(a) * up * up;
        out.x = r * Math.sin(th); out.z = r * Math.cos(th); out.y = y;
      };
      B.grid(48, 26, f, null, null);
      const m = new THREE.Mesh(B.build(), o.mat);
      m.castShadow = m.receiveShadow = true;
      return m;
    }

    /* Kurdele şeridi: bir eğri boyunca, verilen genişlik yönüyle */
    function ribbonStrip(points, widthFn, width) {
      const curve = new THREE.CatmullRomCurve3(points);
      const N = 60, pos = [], uv = [], idx = [];
      for (let i = 0; i <= N; i++) {
        const t = i / N, p = curve.getPoint(t), wdir = widthFn(t, curve.getTangent(t)).normalize();
        pos.push(p.x + wdir.x * width / 2, p.y + wdir.y * width / 2, p.z + wdir.z * width / 2);
        pos.push(p.x - wdir.x * width / 2, p.y - wdir.y * width / 2, p.z - wdir.z * width / 2);
        uv.push(t, 0, t, 1);
        if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx); g.computeVertexNormals();
      return g;
    }

    /* ═════════ SAHNE ═════════ */
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.38;

    const camera = new THREE.PerspectiveCamera(30, 3 / 4, 0.1, 50);
    const camTarget = V(0, 1.55, 0);
    camera.position.set(0, 2.6, 8.7);
    camera.lookAt(camTarget);

    /* Işıklar: sıcak ana ışık + altın arka kontur + soğuk dolgu */
    const key = new THREE.DirectionalLight('#fff1ea', 2.5);
    key.position.set(-3.2, 5.8, 4.2);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -2.4, right: 2.4, top: 3.0, bottom: -1.2, near: 2, far: 14 });
    key.shadow.bias = -0.0008; key.shadow.normalBias = 0.05;
    scene.add(key);
    const rim = new THREE.DirectionalLight('#ffc4d2', 2.4); rim.position.set(3.5, 3.5, -4.5); scene.add(rim);
    const rim2 = new THREE.DirectionalLight('#ffd9e3', 1.2); rim2.position.set(-4, 2, -3); scene.add(rim2);
    const fill = new THREE.DirectionalLight('#c4cfff', 0.45); fill.position.set(4, 1, 4); scene.add(fill);
    scene.add(new THREE.HemisphereLight('#fff0f4', '#2a1420', 0.4));

    const root = new THREE.Group();       // fare ile hafif dönüş
    const bouquet = new THREE.Group();    // salınım
    root.add(bouquet); scene.add(root);

    /* Çiçek yerleşimi (dünya birimi; bağlama noktası = 0,0,0) */
    /* Güller ve lilyumlar iç içe, dama tahtası gibi karışık dizilir.
       t: tür, p: konum, s: boyut, d: açılma gecikmesi (sn), f: kameraya dönüklük, o: lilyum açıklığı */
    const LAYOUT = [
      /* ön sıra */
      { t: 'rose', p: [-0.95, 1.86, 0.55], s: 0.36, d: 0.9, f: 0.55 },
      { t: 'lily', p: [-0.36, 1.98, 0.86], s: 0.6, d: 1.0, f: 0.65 },
      { t: 'rose', p: [0.26, 1.82, 0.82], s: 0.37, d: 1.1, f: 0.6 },
      { t: 'lily', p: [0.86, 2.0, 0.6], s: 0.58, d: 1.2, f: 0.6 },
      { t: 'rose', p: [1.42, 1.96, 0.12], s: 0.32, d: 0.8, f: 0.35 },
      { t: 'rose', p: [-1.5, 2.08, 0.12], s: 0.32, d: 0.85, f: 0.35 },
      /* orta sıra */
      { t: 'lily', p: [-1.18, 2.42, 0.0], s: 0.6, d: 0.7, f: 0.35 },
      { t: 'rose', p: [-0.6, 2.32, 0.38], s: 0.36, d: 0.5, f: 0.5 },
      { t: 'lily', p: [0.02, 2.6, 0.22], s: 0.72, d: 0.15, f: 0.6 },
      { t: 'rose', p: [0.6, 2.3, 0.42], s: 0.37, d: 0.55, f: 0.5 },
      { t: 'lily', p: [1.16, 2.45, -0.08], s: 0.6, d: 0.6, f: 0.35 },
      /* arka sıra */
      { t: 'rose', p: [-0.85, 2.9, -0.42], s: 0.33, d: 0.45, f: 0.35 },
      { t: 'lily', p: [-0.3, 3.12, -0.58], s: 0.58, d: 0.4, f: 0.3 },
      { t: 'rose', p: [0.3, 2.98, -0.45], s: 0.33, d: 0.65, f: 0.35 },
      { t: 'lily', p: [0.85, 3.08, -0.6], s: 0.56, d: 0.5, f: 0.3 },
      /* tepe: yarı açık lilyum ve tomurcuklar */
      { t: 'lily', p: [0.05, 3.48, -0.88], s: 0.52, d: 0.3, f: 0.15, o: 0.5 },
      { t: 'lilyBud', p: [-1.05, 3.32, -0.82], s: 0.58, d: 0.3, f: 0.05 },
      { t: 'lilyBud', p: [1.25, 3.22, -0.78], s: 0.5, d: 0.4, f: 0.05 },
      { t: 'roseBud', p: [1.62, 2.68, -0.4], s: 0.25, d: 1.3, f: 0.2 },
      { t: 'roseBud', p: [-1.64, 2.78, -0.4], s: 0.24, d: 1.4, f: 0.2 }
    ];
    const TIE = 0.5;
    const domeC = V(0, 1.2, -0.9), camDir = V(0, 0.35, 1).normalize();
    const flowers = [], stemGeos = [], stemEnds = [];
    let seed = 11;

    LAYOUT.forEach(it => {
      const pos = V(...it.p);
      const dir = pos.clone().sub(domeC).normalize().lerp(camDir, it.f).normalize();
      let head;
      if (it.t === 'rose') head = makeRose(it.s, seed += 7, false);
      else if (it.t === 'roseBud') head = makeRose(it.s, seed += 7, true);
      else if (it.t === 'lily') head = makeLily(it.s, seed += 7, it.o);
      else head = makeLilyBud(it.s);
      const pivot = new THREE.Group();
      pivot.position.copy(pos);
      pivot.quaternion.setFromUnitVectors(V(0, 1, 0), dir);
      pivot.rotateY(rr(0, TAU));
      const sway = new THREE.Group();
      sway.add(head); pivot.add(sway); bouquet.add(pivot);
      flowers.push({ head, sway, delay: it.d, type: it.t, ph: rr(0, TAU) });

      /* Sap: çiçek tabanından bağlama noktasına, oradan aşağı */
      const base = pos.clone().addScaledVector(dir, -0.08);
      const mid = base.clone().lerp(V(0, TIE + 0.9, 0), 0.5).addScaledVector(dir, -0.15);
      const below = V(it.p[0] * 0.12 + rr(-.03, .03), TIE - 1.05 - rr(0, 0.25), it.p[2] * 0.08);
      const curve = new THREE.CatmullRomCurve3([base, mid, V(it.p[0] * 0.05, TIE + 0.02, it.p[2] * 0.05), below]);
      const rad = it.t.startsWith('lily') ? 0.026 : 0.021;
      stemGeos.push(new THREE.TubeGeometry(curve, 40, rad, 7, false));
      stemEnds.push({ p: below, t: curve.getTangent(1), r: rad });
    });
    /* Fazladan saplar (demet dolgunluğu için) */
    for (let i = 0; i < 6; i++) {
      const a = rr(0, TAU), top = V(Math.cos(a) * 0.35, TIE + 1.0, Math.sin(a) * 0.3 - 0.2);
      const below = V(Math.cos(a) * 0.1, TIE - 1.05 - rr(0, .22), Math.sin(a) * 0.07);
      const curve = new THREE.CatmullRomCurve3([top, V(Math.cos(a) * 0.05, TIE + 0.02, Math.sin(a) * 0.05), below]);
      stemGeos.push(new THREE.TubeGeometry(curve, 24, 0.021, 7, false));
      stemEnds.push({ p: below, t: curve.getTangent(1), r: 0.021 });
    }
    const stems = new THREE.Mesh(mergeGeometries(stemGeos), M.stem);
    stems.castShadow = stems.receiveShadow = true;
    bouquet.add(stems);
    /* Kesik sap uçları */
    const cutGeos = stemEnds.map(e => {
      const c = new THREE.CircleGeometry(e.r * 1.25, 10);
      c.applyMatrix4(new THREE.Matrix4().makeRotationX(-PI / 2));
      c.applyMatrix4(new THREE.Matrix4().makeRotationZ(0.5));
      c.applyMatrix4(placeMatrix(e.p, e.t.clone().negate(), V(0, 0, 1)).multiply(new THREE.Matrix4().makeRotationX(PI)));
      return c;
    });
    bouquet.add(new THREE.Mesh(mergeGeometries(cutGeos), M.stemCut));

    /* Yapraklar */
    const leafGeos = [], petioles = [];
    const LEAVES = [
      [-1.35, 1.7, 0.25, -1, 0.15, 0.6], [1.4, 1.55, 0.2, 1, 0.05, 0.55], [-0.95, 1.45, 0.75, -0.5, -0.1, 0.9],
      [0.85, 1.35, 0.85, 0.5, -0.15, 0.9], [-1.05, 2.45, -0.6, -0.7, 0.5, -0.2], [1.05, 2.75, -0.7, 0.6, 0.6, -0.3],
      [0.2, 1.45, 1.05, 0.15, -0.3, 1], [-0.25, 2.1, 0.2, -0.3, 0.6, 0.8], [0.3, 2.05, 0.15, 0.4, 0.6, 0.8], [-1.5, 2.25, -0.2, -1, 0.3, 0.1], [1.55, 2.0, -0.1, 1, 0.2, 0.1]
    ];
    LEAVES.forEach((l, i) => {
      const pos = V(l[0] * 1.05, l[1] + 0.25, l[2]);
      const dir = V(l[3], l[4], l[5]).normalize();
      const sp = roseLeafSpray(pos, dir, V(0, 0.8, 0.6), i % 3 === 0 ? 1.0 : 0.85);
      petioles.push(...sp.stems); leafGeos.push(...sp.leaves);
    });
    [[-0.1, 2.6, -0.9, -0.15, 1, -0.1, 1.1], [0.85, 2.5, -0.85, 0.35, 1, -0.2, 1.0], [-1.35, 2.3, -0.5, -1, 0.8, -0.1, 0.85], [1.45, 2.2, -0.45, 1, 0.7, 0, 0.8]].forEach(l => {
      leafGeos.push(longLeaf(V(l[0], l[1], l[2]), V(l[3], l[4], l[5]), V(0, 0, 1), l[6]));
    });
    const leaves = new THREE.Mesh(mergeGeometries(leafGeos), M.leaf);
    leaves.castShadow = leaves.receiveShadow = true;
    bouquet.add(leaves);
    bouquet.add(new THREE.Mesh(mergeGeometries(petioles), M.stem));

    /* Kır çiçekleri */
    const gypSprays = [
      { o: V(-1.0, 1.9, 0.2), d: V(-1, 0.7, 0.5), len: 0.7 }, { o: V(1.0, 1.9, 0.2), d: V(1, 0.7, 0.5), len: 0.7 },
      { o: V(-0.2, 2.2, -0.4), d: V(-0.25, 1, 0.1), len: 1.15 }, { o: V(0.3, 2.2, -0.4), d: V(0.4, 1, 0), len: 1.1 },
      { o: V(0.0, 1.75, 0.5), d: V(0.05, 0.35, 1), len: 0.55 }, { o: V(-0.58, 1.8, 0.45), d: V(-0.3, 0.5, 1), len: 0.6 },
      { o: V(0.58, 1.8, 0.45), d: V(0.35, 0.5, 1), len: 0.6 }, { o: V(-1.2, 2.3, -0.4), d: V(-1, 1, -0.2), len: 0.75 },
      { o: V(1.2, 2.25, -0.4), d: V(1, 1, -0.3), len: 0.75 }, { o: V(-0.35, 2.35, -0.2), d: V(-0.4, 1, 0.3), len: 0.7 }
    ];
    const gyp = gypsophila(gypSprays);
    bouquet.add(gyp);

    /* Sargı kağıtları: arkada siyah + fildişi katman, önde siyah katmanlar */
    const sheets = [
      { c: PI, span: 1.8, rTie: 0.2, rTop: 1.75, yTie: TIE + 0.05, yTop: 3.35, pleats: 7, pleatAmp: 0.18, ph: 0.3, flare: 0.14, edge: 0.12, droop: 0.05, slope: 0.25, mat: M.paperDark },
      { c: PI - 1.05, span: 1.0, rTie: 0.19, rTop: 1.75, yTie: TIE + 0.05, yTop: 2.85, pleats: 4, pleatAmp: 0.16, ph: 0.1, flare: 0.12, edge: 0.1, droop: 0.04, slope: 0.2, mat: M.paperIvory },
      { c: PI + 1.05, span: 1.0, rTie: 0.19, rTop: 1.75, yTie: TIE + 0.05, yTop: 2.8, pleats: 4, pleatAmp: 0.16, ph: 0.7, flare: 0.12, edge: 0.1, droop: 0.04, slope: 0.2, mat: M.paperIvory },
      { c: -1.3, span: 0.72, rTie: 0.2, rTop: 1.62, yTie: TIE + 0.05, yTop: 2.2, pleats: 3, pleatAmp: 0.14, ph: 0.4, flare: 0.12, edge: 0.07, droop: 0.04, slope: 0.1, mat: M.paperIvory },
      { c: 1.3, span: 0.72, rTie: 0.2, rTop: 1.62, yTie: TIE + 0.05, yTop: 2.15, pleats: 3, pleatAmp: 0.14, ph: 0.9, flare: 0.12, edge: 0.07, droop: 0.04, slope: 0.1, mat: M.paperIvory },
      { c: -0.6, span: 0.85, rTie: 0.22, rTop: 1.5, yTie: TIE + 0.05, yTop: 1.8, pleats: 4, pleatAmp: 0.13, ph: 0.2, flare: 0.14, edge: 0.06, droop: 0.05, slope: 0.1, mat: M.paperDark },
      { c: 0.6, span: 0.85, rTie: 0.22, rTop: 1.5, yTie: TIE + 0.05, yTop: 1.76, pleats: 4, pleatAmp: 0.13, ph: 0.6, flare: 0.14, edge: 0.06, droop: 0.05, slope: 0.1, mat: M.paperDark }
    ];
    const paper = new THREE.Group();
    sheets.forEach((s, i) => { const m = paperSheet(s); m.renderOrder = i; paper.add(m); });
    bouquet.add(paper);

    /* Saten kurdele: bağlama bandı, fiyonk, iki kuyruk */
    const ribbonGeos = [];
    const bandPts = []; for (let i = 0; i <= 24; i++) { const a = i / 24 * TAU; bandPts.push(V(Math.sin(a) * 0.245, 0.02 + Math.sin(a * 2) * 0.005, Math.cos(a) * 0.245)); }
    ribbonGeos.push(ribbonStrip(bandPts, () => V(0, 1, 0), 0.13));
    const knot = V(0, 0.02, 0.27);
    const loop = s => [knot, V(s * 0.2, 0.12, 0.38), V(s * 0.46, 0.13, 0.34), V(s * 0.52, 0.03, 0.3), V(s * 0.4, -0.06, 0.33), V(s * 0.16, -0.02, 0.36), knot.clone().add(V(0, -0.01, 0.01))];
    [-1, 1].forEach(s => {
      ribbonGeos.push(ribbonStrip(loop(s), (t, tg) => new THREE.Vector3().crossVectors(tg, V(s * 0.25, 0.25, 1)).normalize().lerp(V(0, 0, 1), 0.35), 0.11));
      const tail = [knot, V(s * 0.08, -0.25, 0.34), V(s * 0.02, -0.55, 0.36), V(s * 0.12, -0.85, 0.33), V(s * 0.1, -1.05, 0.3)];
      ribbonGeos.push(ribbonStrip(tail, (t) => V(Math.cos(t * 2.4 + (s > 0 ? 0.3 : 0)), 0.15, Math.sin(t * 2.4) * 0.6 * s), 0.11));
    });
    const kp = []; for (let i = 0; i <= 12; i++) { const a = i / 12 * TAU; kp.push(V(Math.sin(a) * 0.05, 0.02 + Math.cos(a) * 0.055, 0.28 + Math.cos(a) * 0.02)); }
    ribbonGeos.push(ribbonStrip(kp, () => V(1, 0, 0), 0.08));
    const ribbon = new THREE.Mesh(mergeGeometries(ribbonGeos), M.ribbon);
    ribbon.position.y = TIE;
    ribbon.castShadow = ribbon.receiveShadow = true;
    bouquet.add(ribbon);

    bouquet.position.y = -0.05;

    /* ═════════ BOYUT + KADRAJ ═════════
       Buketin tamamı (açılmış hâli dahil) her ekran oranında kenarlardan kesilmeden sığsın diye
       kamera uzaklığı sınır kutusuna göre otomatik ayarlanır. */
    const fitBox = new THREE.Box3().setFromObject(bouquet, true);
    fitBox.expandByScalar(0.08);   // açılmış lilyum yaprakları için küçük pay
    function fitCamera() {
      const halfW = Math.max(-fitBox.min.x, fitBox.max.x) * 1.08;   // dönüş payı
      const cy = (fitBox.max.y + fitBox.min.y) / 2, halfH = (fitBox.max.y - fitBox.min.y) / 2 * 1.06;
      const tv = Math.tan(deg(camera.fov / 2)), th = tv * camera.aspect;
      const d = Math.max(halfH / tv, halfW / th) + fitBox.max.z * 0.35;
      camera.position.set(0, cy + d * 0.09, d);
      camTarget.set(0, cy, 0);
      camera.lookAt(camTarget);
    }
    function resize() {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.updateProjectionMatrix();
      fitCamera();
    }
    new ResizeObserver(resize).observe(canvas);
    resize();

    /* ═════════ ETKİLEŞİM ═════════ */
    const ptr = { x: 0, y: 0, tx: 0, ty: 0 };
    container.addEventListener('pointermove', e => {
      const r = canvas.getBoundingClientRect();
      ptr.tx = ((e.clientX - r.left) / r.width - 0.5) * 2;
      ptr.ty = ((e.clientY - r.top) / r.height - 0.5) * 2;
    });
    container.addEventListener('pointerleave', () => { ptr.tx = 0; ptr.ty = 0; });

    /* ═════════ ANİMASYON ═════════ */
    const easeOut = t => 1 - Math.pow(1 - t, 3);
    const easeInOut = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    let startT = null, visible = false, running = false;
    const clock = new THREE.Clock();
    const BLOOM = 3.2;

    function setState(time) {
      const t = startT === null ? -1 : time - startT;
      flowers.forEach(f => {
        const p = clamp01((t - f.delay) / BLOOM);
        const sc = lerp(0.001, 1, easeOut(clamp01((t - f.delay) / 1.1)));
        f.head.scale.setScalar(Math.max(0.001, lerp(0.45, 1, easeOut(p)) * Math.min(1, sc * 1.6)));
        const ud = f.head.userData;
        if (ud.morphMesh) ud.morphMesh.morphTargetInfluences[0] = easeInOut(p) * ud.openTo;
        if (ud.sex) ud.sex.scale.setScalar(Math.max(0.001, easeOut(clamp01((t - f.delay - BLOOM * 0.55) / 1.4))));
        f.sway.rotation.set(Math.sin(time * 0.9 + f.ph) * 0.025, 0, Math.cos(time * 0.7 + f.ph) * 0.025);
      });
      const gp = easeOut(clamp01((t - 1.2) / 2));
      gyp.scale.setScalar(Math.max(0.001, gp));
      leaves.scale.setScalar(Math.max(0.001, lerp(0.6, 1, easeOut(clamp01(t / 1.6)))));
      bouquet.rotation.z = Math.sin(time * 0.5) * 0.012;
      bouquet.rotation.x = Math.sin(time * 0.37) * 0.008;
      return t;
    }

    function frame() {
      if (!running) return;
      const time = clock.getElapsedTime();
      ptr.x += (ptr.tx - ptr.x) * 0.05; ptr.y += (ptr.ty - ptr.y) * 0.05;
      root.rotation.y = ptr.x * 0.22 + Math.sin(time * 0.25) * 0.05;
      root.rotation.x = ptr.y * 0.06;
      const t = setState(time);
      /* Açılma bittiyse gölgeyi her karede değil, ara ara güncelle (performans) */
      renderer.shadowMap.autoUpdate = t < 6 || (Math.floor(time * 60) % 3 === 0);
      renderer.shadowMap.needsUpdate = renderer.shadowMap.autoUpdate;
      renderer.render(scene, camera);
      requestAnimationFrame(frame);
    }
    function setRunning(on) {
      if (on && !running) { running = true; requestAnimationFrame(frame); }
      else if (!on) running = false;
    }

    /* İlk kare: çiçekler kapalı */
    setState(0);
    renderer.render(scene, camera);
    container.classList.add('is-3d');

    new IntersectionObserver(es => {
      es.forEach(e => {
        visible = e.isIntersecting;
        if (visible && startT === null) startT = clock.getElapsedTime() + 0.4;
        setRunning(visible && !document.hidden);
      });
    }, { threshold: 0.1 }).observe(container);
    document.addEventListener('visibilitychange', () => setRunning(visible && !document.hidden));

    /* Test/ekran görüntüsü için: buketi anında tamamen açık göster */
    window.__bouquetSnap = (sec) => { startT = clock.getElapsedTime() - (sec || 20); };
    window.__bouquetCam = (x, y, z, tx, ty, tz) => { camera.position.set(x, y, z); camTarget.set(tx, ty, tz); camera.lookAt(camTarget); };
    window.__bouquetBox = fitBox;
    window.__bouquetReady = true;
  }
})();
