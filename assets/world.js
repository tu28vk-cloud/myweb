/* 3D journey: a camera flies through floating gold, obsidian and film-frame objects as the page scrolls. */
(() => {
  const canvas = document.getElementById("stage");
  if (!canvas || !window.THREE) return;
  const T = THREE;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const small = matchMedia("(max-width: 760px)").matches;

  let renderer;
  try { renderer = new T.WebGLRenderer({ canvas, antialias: !small, alpha: true, powerPreference: small ? "default" : "high-performance" }); }
  catch (e) { return; }
  renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.25 : 1.75));
  renderer.outputEncoding = T.sRGBEncoding;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new T.Scene();
  scene.fog = new T.FogExp2(0x0b0a09, 0.055);
  const cam = new T.PerspectiveCamera(42, 1, 0.1, 120);

  /* studio reflections baked into small images (matcaps): same look, no heavy setup on the visitor's device */
  const loader = new T.TextureLoader();
  let pending = 3, started = false;
  const loaded = () => { if (--pending === 0) start(); };
  const mat = f => { const t = loader.load(`assets/mc-${f}.jpg`, loaded, undefined, loaded); t.encoding = T.sRGBEncoding; const m = new T.MeshMatcapMaterial({ matcap: t }); m.toneMapped = false; return m; };
  const gold = mat("gold"), goldRough = mat("gold-rough"), obsidian = mat("obsidian");
  const wire = new T.MeshBasicMaterial({ color: 0xd2b98e, wireframe: true, transparent: true, opacity: 0.35 });

  const things = [];
  const add = (mesh, x, y, z, spin = 0.2, bob = 0.3) => { mesh.position.set(x, y, z); mesh.userData = { spin, bob, y, ph: Math.random() * 6.28, rx: Math.random() * 0.4 }; scene.add(mesh); things.push(mesh); return mesh; };

  /* hero centrepiece: a large gold ring with an obsidian orb inside */
  const hero = new T.Group();
  hero.add(new T.Mesh(new T.TorusGeometry(1.6, 0.075, 48, 200), gold));
  const inner = new T.Mesh(new T.TorusGeometry(1.25, 0.02, 16, 160), goldRough); inner.rotation.x = 1.2; hero.add(inner);
  hero.add(new T.Mesh(new T.SphereGeometry(0.62, 64, 64), obsidian));
  if (small) hero.scale.setScalar(0.72);
  add(hero, small ? 0.2 : -3.1, small ? 2.2 : 0.3, -2, 0.12, 0.12);

  /* film frames carrying each work's colours (or poster) */
  const frameGeo = new T.BoxGeometry(1, 1, 0.04);
  const frames = [];
  const buildFrames = works => {
    frames.forEach(f => scene.remove(f)); frames.length = 0;
    (works.length ? works : [{}, {}, {}, {}, {}, {}]).slice(0, small ? 0 : 5).forEach((w, i) => {
      const vert = w.ratio === "9:16", grp = new T.Group();
      const face = new T.Mesh(new T.PlaneGeometry(vert ? 1.1 : 2.4, vert ? 1.95 : 1.35), obsidian);
      const back = new T.Mesh(frameGeo, goldRough); back.scale.set((vert ? 1.1 : 2.4) + 0.08, (vert ? 1.95 : 1.35) + 0.08, 1); back.position.z = -0.03;
      grp.add(back, face);
      const side = i % 2 ? 1 : -1;
      grp.rotation.y = -side * 0.5;
      add(grp, side * (4.6 + Math.random() * 1.5), (Math.random() - 0.5) * 2.5, -12 - i * 13, 0, 0.18);
      grp.userData.spin = 0; frames.push(grp);
    });
  };
  buildFrames(window.__works || []);
  addEventListener("works-ready", () => buildFrames(window.__works || []));

  /* scattered objects along the path */
  const shapes = [
    () => new T.Mesh(new T.TorusGeometry(0.7, 0.05, 24, 120), gold),
    () => new T.Mesh(new T.IcosahedronGeometry(0.8, 1), wire),
    () => new T.Mesh(new T.SphereGeometry(0.45, 48, 48), obsidian),
    () => new T.Mesh(new T.TorusKnotGeometry(0.45, 0.12, 160, 24), gold),
    () => new T.Mesh(new T.OctahedronGeometry(0.55), goldRough),
    () => new T.Mesh(new T.CylinderGeometry(0.5, 0.5, 0.06, 64), obsidian)
  ];
  const N = small ? 10 : 22, L = 78;
  for (let i = 0; i < N; i++) {
    const m = shapes[i % shapes.length]();
    const side = Math.random() > 0.5 ? 1 : -1;
    const s = 0.6 + Math.random() * 0.9; m.scale.setScalar(s);
    m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    add(m, side * ((small ? 1.8 : 3.2) + Math.random() * 3.5), (Math.random() - 0.5) * 4.5, -10 - (i / N) * (L - 6) - Math.random() * 3, 0.15 + Math.random() * 0.3, 0.25);
  }

  /* golden dust */
  const P = small ? 500 : 1400, pos = new Float32Array(P * 3);
  for (let i = 0; i < P; i++) { pos[i * 3] = (Math.random() - 0.5) * 22; pos[i * 3 + 1] = (Math.random() - 0.5) * 12; pos[i * 3 + 2] = 4 - Math.random() * (L + 14); }
  const dustGeo = new T.BufferGeometry(); dustGeo.setAttribute("position", new T.BufferAttribute(pos, 3));
  const dust = new T.Points(dustGeo, new T.PointsMaterial({ color: 0xe6cfa3, size: 0.035, transparent: true, opacity: 0.7, depthWrite: false }));
  scene.add(dust);

  /* scroll + pointer drive the camera */
  let target = 0, prog = 0, mx = 0, my = 0, sx = 0, sy = 0;
  const readScroll = () => { const max = document.documentElement.scrollHeight - innerHeight; target = max > 0 ? scrollY / max : 0; };
  addEventListener("scroll", readScroll, { passive: true });
  addEventListener("pointermove", e => { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; }, { passive: true });
  const resize = () => { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); readScroll(); };
  addEventListener("resize", resize); resize();

  let last = performance.now(), running = true;
  document.addEventListener("visibilitychange", () => { running = !document.hidden; if (running && started) { last = performance.now(); requestAnimationFrame(frame); } });

  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const t = now / 1000;
    prog += (target - prog) * (calm ? 1 : Math.min(1, dt * 3.2));
    sx += (mx - sx) * Math.min(1, dt * 2.5); sy += (my - sy) * Math.min(1, dt * 2.5);

    const z = 6 - prog * L;
    cam.position.set(Math.sin(prog * Math.PI * 3) * 0.9 + sx * 0.8, Math.cos(prog * Math.PI * 2) * 0.35 - sy * 0.5, z);
    cam.lookAt(Math.sin(prog * Math.PI * 3 + 0.6) * 0.6, 0, z - 8);
    cam.rotation.z += Math.sin(prog * Math.PI * 2) * 0.04;

    if (!calm) for (const m of things) {
      const u = m.userData;
      m.rotation.y += u.spin * dt; m.rotation.x += u.spin * 0.4 * dt;
      m.position.y = u.y + Math.sin(t * 0.6 + u.ph) * u.bob;
    }
    frames.forEach(f => { const d = f.position.z - cam.position.z; f.rotation.y = (f.position.x > 0 ? 1 : -1) * -Math.max(0.15, Math.min(0.7, -d * 0.06)); });
    dust.rotation.y = t * 0.01;

    renderer.render(scene, cam);
    requestAnimationFrame(frame);
  }
  /* first frame drawn → the live scene fades in over the still image */
  function start() {
    if (started) return; started = true;
    requestAnimationFrame(now => { last = now; frame(now); document.documentElement.classList.add("w3d"); });
  }
})();
