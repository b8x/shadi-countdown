const root = document.getElementById("openRoot");
const canvas = document.getElementById("openScene");
const guestEl = document.getElementById("openGuest");
const dateEl = document.getElementById("openDate");

if (root && canvas) boot();

async function boot() {
  let THREE;
  try {
    THREE = await import("three");
  } catch (error) {
    console.warn("Opening unavailable", error);
    root.remove();
    return;
  }

  const phrase = window.shadi?.phrase || "You're invited";
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mobile = Math.min(window.innerWidth, window.innerHeight) < 800;
  if (guestEl) guestEl.textContent = phrase;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.75 : 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x2a0612);

  const camera = new THREE.PerspectiveCamera(32, window.innerWidth / window.innerHeight, 0.05, 40);
  camera.position.set(0, 0.0, 4.7);
  const look = new THREE.Vector3(0, -0.08, 0.2);

  scene.add(new THREE.HemisphereLight(0xffe2c0, 0x3a1020, 0.85));
  const sun = new THREE.DirectionalLight(0xfff3dd, 1.35);
  sun.position.set(-1.5, 3.2, 2.4);
  scene.add(sun);

  const mandap = buildMandap(THREE, scene, camera);
  const petalMat = mandap.flowerMat;

  let leftMap;
  let rightMap;
  try {
    [leftMap, rightMap] = await Promise.all([
      loadTexture(THREE, "assets/hand-left.png?v=6"),
      loadTexture(THREE, "assets/hand-right.png?v=6"),
    ]);
  } catch (error) {
    console.warn("Split hands unavailable", error);
    try {
      const both = await loadTexture(THREE, "assets/hands.png?v=4");
      leftMap = rightMap = both;
    } catch (again) {
      console.warn("Hands unavailable", again);
      root.remove();
      return;
    }
  }

  const hands = new THREE.Group();
  const handGeo = new THREE.PlaneGeometry(737 / 1024, 1);
  const leftHand = new THREE.Mesh(handGeo, handMaterial(THREE, leftMap, mobile));
  const rightHand = new THREE.Mesh(handGeo, handMaterial(THREE, rightMap, mobile));
  rightHand.renderOrder = 2;
  rightHand.position.set(0, 0, 0.012);
  const rightPivot = new THREE.Group();
  rightPivot.add(rightHand);
  hands.add(leftHand, rightPivot);
  hands.position.set(0, -0.1, 0.55);
  scene.add(hands);

  const seal = new THREE.Sprite(new THREE.SpriteMaterial({
    map: sealTexture(THREE),
    transparent: true,
    depthWrite: false,
  }));
  seal.scale.set(0.13, 0.13, 1);
  seal.position.set(-0.034, 0.161, 0.04);
  seal.renderOrder = 3;
  hands.add(seal);

  function fitHands() {
    const dist = camera.position.z - hands.position.z;
    const visibleH = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * dist;
    const visibleW = visibleH * camera.aspect;
    const aspect = 737 / 1024;
    let h = visibleH * 0.66;
    let w = h * aspect;
    if (w > visibleW * 0.7) {
      w = visibleW * 0.7;
      h = w / aspect;
    }
    hands.scale.set(h, h, 1);
  }
  fitHands();

  const petals = [];

  document.body.classList.add("has-open");
  root.hidden = false;

  let phase = "wait";
  let running = true;
  let tiltX = 0;
  let tiltY = 0;
  const clock = new THREE.Clock();

  function spawnPetal(pos, velocity) {
    const mesh = new THREE.Sprite(petalMat);
    mesh.position.copy(pos);
    const s = 0.16 + Math.random() * 0.04;
    mesh.scale.set(s, s, 1);
    scene.add(mesh);
    petals.push({
      mesh,
      v: velocity,
      spin: 0,
      life: 4.2 + Math.random() * 1.4,
    });
  }

  function burst(origin, count, speed) {
    for (let i = 0; i < count; i++) {
      const dir = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.65, Math.random() - 0.5).normalize();
      spawnPetal(origin, dir.multiplyScalar(speed * (0.45 + Math.random() * 0.8)));
    }
  }

  function shower() {
    const spots = [-1.55, -1.15, -0.35, 0.35, 1.15, 1.55];
    spots.forEach((x, i) => {
      spawnPetal(
        new THREE.Vector3(x, i % 2 ? 0.42 : 0.18, -0.15),
        new THREE.Vector3(0, -0.06, 0)
      );
    });
  }

  function stepPetals(dt) {
    for (let i = petals.length - 1; i >= 0; i--) {
      const petal = petals[i];
      petal.v.y -= 0.12 * dt;
      petal.mesh.position.addScaledVector(petal.v, dt);
      petal.mesh.material.rotation += petal.spin * dt;
      petal.life -= dt;
      if (petal.life < 0.7) petal.mesh.scale.setScalar(Math.max(petal.life, 0));
      if (petal.life <= 0) {
        scene.remove(petal.mesh);
        petals.splice(i, 1);
      }
    }
  }

  function leave() {
    if (phase === "done") return;
    phase = "done";
    root.classList.add("is-leaving");
    window.shadi?.openInvitation();
    window.setTimeout(() => {
      running = false;
      renderer.dispose();
      root.remove();
      document.body.classList.remove("has-open");
    }, 980);
  }

  function play() {
    if (phase !== "wait") return;
    phase = "open";
    root.classList.add("is-opening");
    window.shadi?.startMusic();
    hands.rotation.set(0, 0, 0);

    if (reduce || typeof gsap === "undefined") {
      window.setTimeout(leave, 700);
      return;
    }

    const origin = new THREE.Vector3();
    seal.getWorldPosition(origin);
    seal.visible = false;
    burst(origin, 6, 0.22);

    const tl = gsap.timeline({ defaults: { ease: "power2.inOut" } });
    tl.to(leftHand.position, { x: -0.48, duration: 1.55 }, 0.12);
    tl.to(leftHand.rotation, { y: 0.16, z: 0.04, duration: 1.55 }, 0.12);
    tl.to(rightPivot.position, { x: 0.48, duration: 1.55 }, 0.12);
    tl.to(rightPivot.rotation, { y: -0.16, z: -0.03, duration: 1.55 }, 0.12);
    tl.call(shower, [], 0.2);
    tl.to([leftHand.material, rightHand.material], { opacity: 0, duration: 0.6 }, 1.7);
    tl.call(leave, [], 2.05);
  }

  canvas.addEventListener("pointermove", (event) => {
    if (phase !== "wait") return;
    const rect = canvas.getBoundingClientRect();
    tiltY = ((event.clientX - rect.left) / rect.width - 0.5) * 0.16;
    tiltX = ((event.clientY - rect.top) / rect.height - 0.5) * -0.08;
  });
  canvas.addEventListener("pointerup", play);
  canvas.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") play();
  });
  canvas.tabIndex = 0;

  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    mandap.fit();
    if (phase === "wait") fitHands();
  });

  function loop() {
    if (!running) return;
    requestAnimationFrame(loop);
    const dt = Math.min(clock.getDelta(), 0.05);
    if (document.hidden) return;
    if (phase === "wait") {
      const t = clock.elapsedTime;
      const bob = Math.sin(t * 1.15) * 0.012;
      hands.position.y = -0.1 + bob;
      hands.rotation.y += (tiltY - hands.rotation.y) * 0.08;
      hands.rotation.x += (tiltX - hands.rotation.x) * 0.08;
      camera.lookAt(look);
    } else {
      camera.lookAt(look);
    }
    stepPetals(dt);
    renderer.render(scene, camera);
  }

  requestAnimationFrame(loop);
}

function loadTexture(THREE, url) {
  return new Promise((resolve, reject) => {
    new THREE.TextureLoader().load(url, resolve, undefined, reject);
  });
}

function handMaterial(THREE, map, mobile) {
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = false;
  map.minFilter = THREE.LinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.anisotropy = 8;
  return new THREE.MeshBasicMaterial({
    map,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

function buildMandap(THREE, scene, camera) {
  const uvVert = "varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }";
  const frame = new THREE.Group();
  frame.position.set(0, -0.02, -0.32);
  scene.add(frame);

  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), silkMaterial(THREE, uvVert));
  backdrop.position.set(0, 0.02, -1.55);
  scene.add(backdrop);

  const gold = goldMaterial(THREE, uvVert);
  const addPillar = (x, z, h) => {
    const group = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, h, 24), gold);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.072, 0.07, 24), gold);
    base.position.y = -h / 2;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.034, 0.05, 24), gold);
    neck.position.y = -h / 2 + 0.07;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.028, 0.07, 24), gold);
    cap.position.y = h / 2;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.01, 8, 22), gold);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = h / 2 - 0.02;
    group.add(shaft, base, neck, cap, ring);
    group.position.set(x, 0.02, z);
    frame.add(group);
    return group;
  };
  addPillar(-1.02, 0.12, 2.22);
  addPillar(1.02, 0.12, 2.22);
  addPillar(-1.18, -0.72, 2.05);
  addPillar(1.18, -0.72, 2.05);

  const arch = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-1.02, 1.05, 0.12),
    new THREE.Vector3(0, 1.24, -0.02),
    new THREE.Vector3(1.02, 1.05, 0.12)
  );
  frame.add(new THREE.Mesh(new THREE.TubeGeometry(arch, 48, 0.016, 8, false), gold));

  const canopy = new THREE.Mesh(archedCloth(THREE, 2.16, 0.3, 0.1), canopyMaterial(THREE, uvVert));
  canopy.position.set(0, 1.16, -0.22);
  canopy.renderOrder = -1;
  frame.add(canopy);

  [-1, 1].forEach((side) => {
    const drape = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 2.45), drapeMaterial(THREE, uvVert, side));
    drape.position.set(side * 1.38, -0.02, -0.28);
    drape.rotation.y = side * -0.42;
    drape.renderOrder = -1;
    frame.add(drape);
  });

  const flowerMat = new THREE.SpriteMaterial({
    map: marigoldTexture(THREE),
    transparent: true,
    depthWrite: false,
  });
  const hang = (points, size) => {
    points.forEach((point, i) => {
      const sprite = new THREE.Sprite(flowerMat);
      sprite.position.copy(point);
      const s = size + (i % 2) * 0.018;
      sprite.scale.set(s, s, 1);
      sprite.renderOrder = 1;
      frame.add(sprite);
    });
  };
  const swag = [];
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    const u = (t - 0.5) * 2;
    swag.push(new THREE.Vector3(-0.9 + 1.8 * t, 0.78 - 0.12 * (1 - u * u), 0.18));
  }
  frame.add(new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(swag), 40, 0.005, 5, false),
    gold
  ));
  hang(swag, 0.095);
  [-0.9, 0.9].forEach((x) => {
    const drop = [];
    for (let i = 0; i < 4; i++) drop.push(new THREE.Vector3(x, 0.7 - i * 0.1, 0.2));
    frame.add(new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(drop), 8, 0.004, 4, false),
      gold
    ));
    hang(drop, 0.075);
  });

  const floor = new THREE.Mesh(new THREE.CircleGeometry(1.85, 80), rangoliMaterial(THREE, uvVert));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -1.14, 0.42);
  floor.renderOrder = -1;
  scene.add(floor);

  const glowMat = new THREE.SpriteMaterial({
    map: softDisc(THREE, "#ffb15a"),
    transparent: true,
    depthWrite: false,
    opacity: 0.7,
  });
  const flameMat = new THREE.SpriteMaterial({
    map: softDisc(THREE, "#ffe7b0"),
    transparent: true,
    depthWrite: false,
  });
  [[-0.78, -1.02, 0.28], [0.78, -1.02, 0.28]].forEach(([x, y, z]) => {
    const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.042, 18, 12), gold);
    bowl.scale.set(1, 0.42, 1);
    bowl.position.set(x, y, z);
    frame.add(bowl);
    const glow = new THREE.Sprite(glowMat);
    glow.position.set(x, y + 0.05, z + 0.02);
    glow.scale.set(0.26, 0.16, 1);
    glow.renderOrder = 1;
    const flame = new THREE.Sprite(flameMat);
    flame.position.set(x, y + 0.07, z + 0.03);
    flame.scale.set(0.045, 0.07, 1);
    flame.renderOrder = 1;
    frame.add(glow, flame);
  });

  function fit() {
    const dist = camera.position.z - frame.position.z;
    const visH = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * dist;
    const visW = visH * camera.aspect;
    frame.scale.setScalar(THREE.MathUtils.clamp((visW * 0.84) / 2.2, 0.7, 1.16));
    const distB = camera.position.z - backdrop.position.z;
    const visHB = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * distB;
    backdrop.scale.set(visHB * camera.aspect * 1.08, visHB * 1.08, 1);
  }
  fit();
  return { flowerMat, fit };
}

function silkMaterial(THREE, vertexShader) {
  return new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader: `
      varying vec2 vUv;
      void main() {
        float pleat = pow(0.5 + 0.5 * sin(vUv.x * 52.0), 1.45);
        vec3 deep = vec3(0.09, 0.016, 0.036);
        vec3 mid = vec3(0.38, 0.07, 0.12);
        vec3 col = mix(deep, mid, 0.22 + 0.7 * pleat);
        col += vec3(0.14, 0.045, 0.03) * smoothstep(0.15, 1.0, vUv.y) * 0.45;
        float glow = exp(-pow((vUv.x - 0.5) * 2.6, 2.0) - pow((vUv.y - 0.46) * 2.1, 2.0));
        col += vec3(0.2, 0.07, 0.04) * glow;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function goldMaterial(THREE, vertexShader) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexShader,
    fragmentShader: `
      varying vec2 vUv;
      void main() {
        float flute = pow(0.55 + 0.45 * sin(vUv.x * 62.832), 1.7);
        vec3 col = mix(vec3(0.38, 0.2, 0.04), vec3(1.0, 0.86, 0.45), flute);
        float band = smoothstep(0.018, 0.0, abs(vUv.y - 0.12))
          + smoothstep(0.018, 0.0, abs(vUv.y - 0.88))
          + smoothstep(0.01, 0.0, abs(vUv.y - 0.5));
        col = mix(col, vec3(1.0, 0.95, 0.72), clamp(band, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function canopyMaterial(THREE, vertexShader) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader,
    fragmentShader: `
      varying vec2 vUv;
      void main() {
        float pleat = pow(0.5 + 0.5 * sin(vUv.x * 40.0), 1.3);
        vec3 col = mix(vec3(0.16, 0.03, 0.055), vec3(0.48, 0.09, 0.15), 0.28 + 0.6 * pleat);
        col *= 0.82 + 0.28 * vUv.y;
        float scallop = 0.08 + 0.04 * sin(vUv.x * 34.0);
        col = mix(col, vec3(0.98, 0.8, 0.42), smoothstep(scallop + 0.055, scallop, vUv.y));
        float side = smoothstep(0.035, 0.0, vUv.x) + smoothstep(0.965, 1.0, vUv.x);
        col = mix(col, vec3(0.98, 0.8, 0.42), clamp(side, 0.0, 1.0));
        float alpha = smoothstep(0.0, 0.02, vUv.y - (scallop - 0.08));
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

function drapeMaterial(THREE, vertexShader, side) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uSide: { value: side } },
    vertexShader,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uSide;
      void main() {
        float pleat = pow(0.5 + 0.5 * sin((vUv.x + 0.15) * 28.0), 1.35);
        vec3 col = mix(vec3(0.12, 0.022, 0.045), vec3(0.46, 0.08, 0.14), 0.25 + 0.7 * pleat);
        col += vec3(0.1, 0.035, 0.025) * vUv.y * 0.35;
        float inner = uSide < 0.0 ? vUv.x : 1.0 - vUv.x;
        float edge = inner - 0.2 * sin(vUv.y * 3.14159);
        col = mix(col, vec3(0.98, 0.8, 0.42), smoothstep(0.075, 0.02, edge));
        col = mix(col, vec3(0.98, 0.8, 0.42), smoothstep(0.04, 0.0, vUv.y));
        gl_FragColor = vec4(col, smoothstep(0.0, 0.03, edge));
      }
    `,
  });
}

function rangoliMaterial(THREE, vertexShader) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader,
    fragmentShader: `
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float a = atan(p.y, p.x);
        float petal = pow(max(cos(a * 8.0), 0.0), 0.55);
        vec3 col = vec3(0.075, 0.014, 0.03);
        col = mix(col, vec3(0.95, 0.74, 0.34), smoothstep(0.01, 0.0, abs(r - 0.78)));
        col = mix(col, vec3(1.0, 0.93, 0.78), smoothstep(0.006, 0.0, abs(r - 0.7)));
        col = mix(col, vec3(1.0, 0.5, 0.12), smoothstep(0.008, 0.0, abs(r - 0.58)));
        float lotus = smoothstep(0.012, 0.0, abs(r - (0.1 + petal * 0.26)));
        float center = smoothstep(0.11, 0.03, r);
        col = mix(col, vec3(0.98, 0.8, 0.4), max(lotus, center));
        col = mix(col, vec3(1.0, 0.93, 0.66), smoothstep(0.035, 0.0, r));
        gl_FragColor = vec4(col, smoothstep(1.0, 0.82, r));
      }
    `,
  });
}

function archedCloth(THREE, width, height, sag) {
  const geo = new THREE.PlaneGeometry(width, height, 32, 6);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const nx = x / (width * 0.5);
    pos.setY(i, y + Math.cos(nx * Math.PI * 0.5) * sag);
    pos.setZ(i, -nx * nx * 0.08);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildCard(THREE, phrase) {
  const W = 1.58;
  const H = 2.16;
  const card = new THREE.Group();
  const painted = { front: null, inside: null, maps: [] };

  function halfMaterial(face, offsetX) {
    const map = (face === "inside" ? painted.inside : painted.front).clone();
    map.colorSpace = THREE.SRGBColorSpace;
    map.repeat.set(0.5, 1);
    map.offset.set(offsetX, 0);
    map.needsUpdate = true;
    painted.maps.push(map);
    return new THREE.MeshStandardMaterial({
      map,
      roughness: face === "inside" ? 0.78 : 0.62,
      metalness: 0.05,
      side: THREE.FrontSide,
    });
  }

  function makeHalf(side) {
    const hinge = new THREE.Group();
    const edge = new THREE.Mesh(
      new THREE.BoxGeometry(W / 2, H, 0.028),
      new THREE.MeshStandardMaterial({ color: 0x4a1020, roughness: 0.82 })
    );
    edge.position.set(side * (W / 4), 0, 0);
    const cover = new THREE.Mesh(
      new THREE.PlaneGeometry(W / 2, H),
      halfMaterial("front", side < 0 ? 0 : 0.5)
    );
    cover.position.set(side * (W / 4), 0, 0.015);
    const inner = new THREE.Mesh(
      new THREE.PlaneGeometry(W / 2, H),
      halfMaterial("inside", side < 0 ? 0.5 : 0)
    );
    inner.position.set(side * (W / 4), 0, -0.015);
    inner.rotation.y = Math.PI;
    hinge.add(edge, cover, inner);
    return hinge;
  }

  function paint(nextPhrase) {
    painted.front = drawCard(THREE, nextPhrase, "front");
    painted.inside = drawCard(THREE, nextPhrase, "inside");
    painted.maps.forEach((map) => {
      map.needsUpdate = true;
    });
  }

  paint(phrase);
  const left = makeHalf(-1);
  const right = makeHalf(1);
  card.add(left, right);
  card.userData.left = left;
  card.userData.right = right;
  card.userData.repaint = (nextPhrase) => {
    paint(nextPhrase);
    left.children[1].material.map.image = painted.front.image;
    left.children[1].material.map.needsUpdate = true;
    right.children[1].material.map.image = painted.front.image;
    right.children[1].material.map.needsUpdate = true;
    left.children[2].material.map.image = painted.inside.image;
    left.children[2].material.map.needsUpdate = true;
    right.children[2].material.map.image = painted.inside.image;
    right.children[2].material.map.needsUpdate = true;
  };
  return card;
}

function drawCard(THREE, phrase, face) {
  const c = document.createElement("canvas");
  c.width = 768;
  c.height = 1024;
  const ctx = c.getContext("2d");
  ctx.fillStyle = face === "front" ? "#4c1024" : "#fff6ea";
  ctx.fillRect(0, 0, 768, 1024);
  ctx.strokeStyle = "#e2b657";
  ctx.lineWidth = 18;
  ctx.strokeRect(28, 28, 712, 968);
  ctx.lineWidth = 2;
  ctx.strokeRect(48, 48, 672, 928);

  ctx.textAlign = "center";
  if (face === "front") {
    ctx.fillStyle = "#ffd56a";
    ctx.font = "600 72px 'Tiro Devanagari Hindi', serif";
    ctx.fillText("शुभ विवाह", 384, 430);
    ctx.font = "500 34px 'Playfair Display', serif";
    ctx.fillStyle = "#fff6ea";
    ctx.fillText("Wedding Squad", 384, 510);
    ctx.beginPath();
    ctx.arc(384, 640, 54, 0, Math.PI * 2);
    ctx.fillStyle = "#9b1b35";
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = "#ffd56a";
    ctx.stroke();
    ctx.fillStyle = "#ffe7a3";
    ctx.font = "64px 'Tiro Devanagari Hindi', serif";
    ctx.fillText("ॐ", 384, 662);
  } else {
    ctx.fillStyle = "#7a1230";
    ctx.font = "600 64px 'Tiro Devanagari Hindi', serif";
    ctx.fillText("शुभ विवाह", 384, 300);
    ctx.fillStyle = "#3d0716";
    ctx.font = "italic 500 46px 'Playfair Display', serif";
    const lines = wrapText(ctx, phrase, 560);
    lines.forEach((line, i) => ctx.fillText(line, 384, 430 + i * 58));
    ctx.fillStyle = "#a86420";
    ctx.font = "600 26px Poppins, sans-serif";
    ctx.fillText("WEDDING SQUAD", 384, 640);
    ctx.fillStyle = "#7a1230";
    ctx.font = "500 40px 'Playfair Display', serif";
    ctx.fillText("15 February 2027", 384, 760);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function wrapText(ctx, text, max) {
  const words = text.split(" ");
  const lines = [];
  let line = "";
  words.forEach((word) => {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > max && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  });
  if (line) lines.push(line);
  return lines;
}

function silkTexture(THREE) {
  const c = document.createElement("canvas");
  c.width = 640;
  c.height = 400;
  const ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, 0, 400);
  g.addColorStop(0, "#14040c");
  g.addColorStop(0.28, "#4a1024");
  g.addColorStop(0.62, "#8d2438");
  g.addColorStop(0.84, "#c46a45");
  g.addColorStop(1, "#e7b06a");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 640, 400);
  ctx.globalAlpha = 0.22;
  for (let x = 40; x < 640; x += 70) {
    const fold = ctx.createLinearGradient(x, 0, x + 50, 0);
    fold.addColorStop(0, "rgba(0,0,0,0)");
    fold.addColorStop(0.5, "rgba(255, 230, 190, 0.55)");
    fold.addColorStop(1, "rgba(40, 0, 10, 0.45)");
    ctx.fillStyle = fold;
    ctx.fillRect(x, 0, 50, 400);
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drapeTexture(THREE) {
  const c = document.createElement("canvas");
  c.width = 180;
  c.height = 420;
  const ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, 180, 0);
  g.addColorStop(0, "#240610");
  g.addColorStop(0.18, "#6e1830");
  g.addColorStop(0.5, "#9a3048");
  g.addColorStop(0.82, "#5c1228");
  g.addColorStop(1, "#1a060e");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 180, 420);
  ctx.strokeStyle = "#e7c56a";
  ctx.lineWidth = 7;
  ctx.strokeRect(16, 10, 148, 400);
  ctx.strokeStyle = "rgba(255, 246, 234, 0.35)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(48, 12);
  ctx.quadraticCurveTo(70, 210, 42, 408);
  ctx.moveTo(132, 12);
  ctx.quadraticCurveTo(110, 210, 138, 408);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function rangoliTexture(THREE) {
  const c = document.createElement("canvas");
  c.width = 640;
  c.height = 420;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#2a0c16";
  ctx.fillRect(0, 0, 640, 420);
  ctx.translate(320, 250);
  [150, 112, 74, 40].forEach((radius, i) => {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.strokeStyle = i % 2 ? "#fff1cc" : "#e7b34a";
    ctx.lineWidth = i === 0 ? 8 : 4;
    ctx.stroke();
  });
  ctx.fillStyle = "#ff8a2a";
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ctx.beginPath();
    ctx.ellipse(Math.cos(a) * 112, Math.sin(a) * 112, 14, 7, a, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function marigoldTexture(THREE) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const ctx = c.getContext("2d");
  ctx.translate(128, 128);
  for (let i = 0; i < 16; i++) {
    ctx.rotate(Math.PI / 8);
    ctx.fillStyle = i % 2 ? "#ff6a12" : "#ffb03a";
    ctx.beginPath();
    ctx.ellipse(0, 44, 22, 52, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#ffe7a3";
  ctx.beginPath();
  ctx.arc(0, 0, 18, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function petalTexture(THREE) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const ctx = c.getContext("2d");
  ctx.translate(128, 140);
  ctx.fillStyle = "#ff9a2f";
  ctx.beginPath();
  ctx.ellipse(0, 0, 52, 92, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffe08a";
  ctx.beginPath();
  ctx.ellipse(0, -12, 24, 48, 0, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function sealTexture(THREE) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(110, 100, 10, 128, 128, 108);
  g.addColorStop(0, "#ff8d9a");
  g.addColorStop(0.45, "#9b1b35");
  g.addColorStop(1, "rgba(74, 10, 24, 0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(128, 128, 108, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#ffd56a";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(128, 128, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#ffe7a3";
  ctx.font = "96px 'Tiro Devanagari Hindi', serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("ॐ", 128, 136);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function softDisc(THREE, color) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
  g.addColorStop(0, color);
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
