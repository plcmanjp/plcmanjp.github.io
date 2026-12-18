/* Read the existing ladder preview state; never implement a second PLC circuit. */
const preview = document.getElementById("ladderPreview");
const view = document.getElementById("conveyorView");
const status = document.getElementById("conveyorState");
const fallback = document.getElementById("conveyorFallback");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const forced = matchMedia("(forced-colors: active)");
if (preview && view && status && fallback) {
  let visible = false;
  let initializing = false;
  let update = () => {};
  let draw = () => {};
  let suspend = () => {};
  const energized = () => preview.classList.contains("is-y0-on");
  function sync() {
    status.textContent = energized() ? "Y0 ON / 운전" : "Y0 OFF / 정지";
    update();
  }
  sync();
  new MutationObserver(sync).observe(preview, { attributes: true, attributeFilter: ["class"] });

  async function activate() {
    if (initializing || forced.matches) return;
    initializing = true;
    try {
      const T = await import("./vendor/three-r180/three.module.min.js");
      const canvas = document.createElement("canvas");
      canvas.setAttribute("aria-hidden", "true");
      // Probe support without logging a renderer creation error on unsupported browsers.
      const context = canvas.getContext("webgl2", { alpha: false, antialias: true });
      if (!context) throw new Error("WebGL2 unavailable");
      const renderer = new T.WebGLRenderer({ canvas, context, antialias: true });
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
      const scene = new T.Scene();
      const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 50);
      scene.add(new T.HemisphereLight(0xffffff, 0x73808b, 2.2));
      const key = new T.DirectionalLight(0xfff5e5, 2.5);
      key.position.set(-3, 6, 5);
      scene.add(key);
      const group = new T.Group();
      scene.add(group);
      const material = (color, roughness = 0.72) => new T.MeshStandardMaterial({ color, roughness });
      const frame = material(0x94a4a5), rail = material(0x415b65), belt = material(0x2e3e44);
      const slat = material(0x6f868a), motor = material(0x35565e), crate = material(0xe1a35a);
      const baseMaterial = material(0xe1e2da);
      const lamp = material(0x66716c);
      const box = (x, y, z, w, h, d, m, parent = group) => {
        const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), m);
        mesh.position.set(x, y, z);
        parent.add(mesh);
        return mesh;
      };
      box(0, -0.12, 0, 6.9, 0.24, 2.65, baseMaterial);
      for (const x of [-2.65, 0, 2.65]) {
        for (const z of [-0.74, 0.74]) {
          box(x, 0.45, z, 0.16, 0.90, 0.16, frame);
          box(x, 0.06, z, 0.34, 0.10, 0.34, rail);
        }
        box(x, 0.30, 0, 0.14, 0.12, 1.48, frame);
      }
      box(0, 0.98, 0, 5.86, 0.16, 1.28, belt);
      for (const z of [-0.78, 0.78]) box(0, 1.06, z, 6.15, 0.26, 0.13, rail);
      for (const x of [-2.96, 2.96]) {
        const roller = new T.Mesh(new T.CylinderGeometry(0.16, 0.16, 1.34, 16), frame);
        roller.rotation.x = Math.PI / 2;
        roller.position.set(x, 0.98, 0);
        group.add(roller);
      }
      box(2.55, 0.76, 1.02, 0.7, 0.50, 0.52, motor);
      box(2.56, 1.58, -0.95, 0.09, 0.96, 0.09, frame);
      const beacon = new T.Mesh(new T.CylinderGeometry(0.15, 0.15, 0.23, 12), lamp);
      beacon.position.set(2.56, 2.15, -0.95);
      group.add(beacon);
      const marks = [];
      for (let i = 0; i < 24; i++) marks.push(box(0, 1.071, 0, 0.025, 0.018, 1.22, slat));
      const crates = [];
      for (let i = 0; i < 2; i++) {
        const part = new T.Group();
        box(0, 1.40, 0, 0.75, 0.64, 0.73, crate, part);
        box(0, 1.726, 0, 0.14, 0.015, 0.74, frame, part);
        group.add(part);
        crates.push(part);
      }
      let offset = 0, previous = 0, frameId = 0, lost = false;
      let pointerX = 0, pointerY = 0;
      function place() {
        marks.forEach((mark, i) => { mark.position.x = -2.88 + ((i * 0.24 + offset) % 5.76); });
        crates.forEach((part, i) => {
          const x = -2.55 + ((0.8 + i * 2.65 + offset) % 5.10);
          part.position.x = x;
          const scale = Math.min(1, (x + 2.55) / 0.35, (2.55 - x) / 0.35);
          part.scale.set(Math.max(0.01, scale), 1, Math.max(0.01, scale));
        });
      }
      function active() { return visible && !document.hidden && !lost && !forced.matches; }
      function stop() { if (frameId) cancelAnimationFrame(frameId); frameId = 0; previous = 0; }
      function schedule() { if (active() && !frameId) frameId = requestAnimationFrame(render); }
      function render(now) {
        frameId = 0;
        if (!active()) { previous = 0; return; }
        const moving = energized() && !motion.matches;
        if (moving && previous) offset = (offset + Math.min((now - previous) / 1000, 0.05) * 0.9) % 489.6;
        previous = moving ? now : 0;
        place();
        camera.position.set(5.1 + pointerX * 0.6, 5.0 + pointerY * 0.4, 7.5);
        camera.lookAt(0, 0.91, 0);
        renderer.render(scene, camera);
        if (moving) schedule();
      }
      function resize() {
        const w = view.clientWidth, h = view.clientHeight;
        if (!w || !h) return;
        const halfHeight = Math.max(2.08, 4.08 * h / w);
        camera.left = -halfHeight * w / h;
        camera.right = halfHeight * w / h;
        camera.top = halfHeight;
        camera.bottom = -halfHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
        schedule();
      }
      function theme() {
        const dark = document.documentElement.dataset.theme === "dark";
        scene.background = new T.Color(dark ? 0x212522 : 0xf1efe9);
        baseMaterial.color.setHex(dark ? 0x424b47 : 0xe1e2da);
        schedule();
      }
      update = () => {
        lamp.color.setHex(energized() ? 0x38c87e : 0x66716c);
        lamp.emissive.setHex(energized() ? 0x147c43 : 0x000000);
        lamp.emissiveIntensity = energized() ? 0.65 : 0;
        if (!energized()) previous = 0;
        schedule();
      };
      draw = () => { resize(); schedule(); };
      suspend = stop;
      new ResizeObserver(resize).observe(view);
      new MutationObserver(theme).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
      view.addEventListener("pointermove", (e) => {
        if (e.pointerType !== "mouse" || motion.matches) return;
        const bounds = view.getBoundingClientRect();
        pointerX = (e.clientX - bounds.left) / bounds.width * 2 - 1;
        pointerY = (e.clientY - bounds.top) / bounds.height * 2 - 1;
        schedule();
      });
      view.addEventListener("pointerleave", () => { pointerX = pointerY = 0; schedule(); });
      motion.addEventListener("change", () => { pointerX = pointerY = 0; stop(); schedule(); });
      canvas.addEventListener("webglcontextlost", (e) => {
        e.preventDefault(); lost = true; stop(); canvas.hidden = true;
        fallback.hidden = false; fallback.textContent = "3D 표시가 중단되었습니다. 위의 래더 회로는 계속 사용할 수 있습니다.";
      });
      canvas.addEventListener("webglcontextrestored", () => {
        lost = false; canvas.hidden = false; fallback.hidden = true; draw();
      });
      view.append(canvas);
      fallback.hidden = true;
      theme(); update(); resize();
    } catch {
      fallback.textContent = "3D를 표시할 수 없는 환경입니다. 위의 래더 회로는 계속 사용할 수 있습니다.";
    }
  }
  function visibility(onScreen) {
    visible = onScreen;
    if (visible && !document.hidden && !forced.matches) { activate(); draw(); }
    else suspend();
  }
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => visibility(entry.isIntersecting), { threshold: 0.05 }).observe(view);
  } else {
    visibility(true);
  }
  document.addEventListener("visibilitychange", () => visibility(visible));
  forced.addEventListener("change", () => visibility(visible));
}
