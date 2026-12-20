import * as THREE from 'three';

/* ============================================================
   VOICE ADVENTURE 3D
   ============================================================ */

/* ---------- ASSET PATHS ---------- */
const PATH = {
    ground: 'assets/textures/ground.jpg',
    bgm: 'assets/sounds/background.mp3',
    jumpSfx: 'assets/sounds/jump.mp3',
    overSfx: 'assets/sounds/gameover.mp3',
};

/* ---------- SETTINGS ---------- */
const LANE_W = 2.4;
const START_SPEED = 11;
const MAX_SPEED = 28;
const GRAVITY = -34;
const JUMP_VELOCITY = 12;          // airtime ~0.7s
const SEG_LEN = 40;
const SEG_COUNT = 6;
const MAX_LIVES = 3;

/* ---------- UI ---------- */
const $ = (id) => document.getElementById(id);
const ui = {
    status: $('status'),
    score: $('score'),
    coins: $('coins'),
    lives: $('lives'),
    heard: $('heard'),
    overlay: $('overlay'),
    overlayTitle: $('overlay-title'),
    overlayText: $('overlay-text'),
    startBtn: $('start-btn'),
    pauseBtn: $('pause-btn'),
    micBtn: $('mic-btn'),
    jumpBtn: $('jump-btn'),
    langBtn: $('lang-btn'),
};

/* ============================================================
   RENDERER, SCENE, CAMERA, LIGHTS
   ============================================================ */
const container = $('game-container');
const FOG_COLOR = 0xdcecf7;

const scene = new THREE.Scene();
scene.background = new THREE.Color(FOG_COLOR);
scene.fog = new THREE.Fog(FOG_COLOR, 35, 160);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 500);
camera.position.set(0, 3.3, 8);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
container.appendChild(renderer.domElement);
const MAX_ANISO = renderer.capabilities.getMaxAnisotropy();

scene.add(new THREE.HemisphereLight(0xcfe8ff, 0x55703f, 0.85));

const sun = new THREE.DirectionalLight(0xfff1d6, 2.4);
sun.position.set(12, 22, 10);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -16;
sun.shadow.camera.right = 16;
sun.shadow.camera.top = 16;
sun.shadow.camera.bottom = -16;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 70;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
scene.add(sun);
scene.add(sun.target);

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

/* ============================================================
   SKY (gradient dome + sun glow + clouds)
   ============================================================ */
function skyTexture() {
    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 256;
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, '#2f78cf');
    grad.addColorStop(0.35, '#6fb1ea');
    grad.addColorStop(0.5, '#dcecf7');
    grad.addColorStop(1.0, '#dcecf7');
    g.fillStyle = grad;
    g.fillRect(0, 0, 16, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
}
const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(300, 24, 16),
    new THREE.MeshBasicMaterial({ map: skyTexture(), side: THREE.BackSide, fog: false, depthWrite: false })
);
skyDome.renderOrder = -2;
scene.add(skyDome);

function glowTexture(inner, outer) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, inner);
    grad.addColorStop(1, outer);
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
}
const sunGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
        map: glowTexture('rgba(255,250,225,1)', 'rgba(255,230,160,0)'),
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
        transparent: true,
    })
);
sunGlow.scale.set(90, 90, 1);
scene.add(sunGlow);

const cloudTex = glowTexture('rgba(255,255,255,0.9)', 'rgba(255,255,255,0)');
const clouds = [];
for (let i = 0; i < 10; i++) {
    const s = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: cloudTex, transparent: true, opacity: 0.75, depthWrite: false, fog: false })
    );
    s.scale.set(60 + Math.random() * 50, 20 + Math.random() * 12, 1);
    s.userData.off = new THREE.Vector3(-220 + Math.random() * 440, 50 + Math.random() * 50, -140 - Math.random() * 100);
    scene.add(s);
    clouds.push(s);
}

/* ============================================================
   TEXTURES + MATERIALS
   ============================================================ */
const texLoader = new THREE.TextureLoader();

const grassMat = new THREE.MeshStandardMaterial({ color: 0x5a8f3c, roughness: 1 });
texLoader.load(
    PATH.ground,
    (tex) => {
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.repeat.set(12, 8);
        tex.anisotropy = MAX_ANISO;
        grassMat.map = tex;
        grassMat.color.set(0xffffff);
        grassMat.needsUpdate = true;
    },
    undefined,
    () => console.warn('ground.jpg nahi mili - simple green ground use ho raha hai')
);

function asphaltTexture() {
    const S = 256;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    g.fillStyle = '#3b3e45';
    g.fillRect(0, 0, S, S);
    const img = g.getImageData(0, 0, S, S);
    for (let i = 0; i < img.data.length; i += 4) {
        const n = (Math.random() - 0.5) * 38;
        img.data[i] += n;
        img.data[i + 1] += n;
        img.data[i + 2] += n;
    }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.repeat.set(2, SEG_LEN / 6);
    t.anisotropy = MAX_ANISO;
    return t;
}

function woodTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#a7743d';
    g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 128; i += 16) {
        g.fillStyle = i % 32 ? '#9a6a37' : '#b07f48';
        g.fillRect(0, i, 128, 15);
        g.fillStyle = 'rgba(0,0,0,0.35)';
        g.fillRect(0, i + 15, 128, 1);
    }
    g.strokeStyle = '#5b3a1a';
    g.lineWidth = 8;
    g.strokeRect(4, 4, 120, 120);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
}

function stripeTexture() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 32;
    const g = c.getContext('2d');
    for (let i = 0; i < 8; i++) {
        g.fillStyle = i % 2 ? '#ffffff' : '#e53935';
        g.fillRect(i * 16, 0, 16, 32);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
}

function containerTexture(color) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = color;
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = 'rgba(0,0,0,0.25)';
    for (let i = 0; i < 128; i += 10) g.fillRect(i, 0, 3, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
}

const roadMat = new THREE.MeshStandardMaterial({ map: asphaltTexture(), roughness: 0.92 });
const lineMat = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.6 });
const curbMat = new THREE.MeshStandardMaterial({ color: 0x9a9a9a, roughness: 0.9 });
const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5d4037, roughness: 1 });
const leafMats = [0x2e7d32, 0x388e3c, 0x1f6b2a].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, flatShading: true })
);
const bushMat = new THREE.MeshStandardMaterial({ color: 0x3f8f3a, roughness: 1, flatShading: true });
const rockMat = new THREE.MeshStandardMaterial({ color: 0x8b8b88, roughness: 1, flatShading: true });
const hillMat = new THREE.MeshStandardMaterial({ color: 0x6a9a5c, roughness: 1, flatShading: true });
const fenceMat = new THREE.MeshStandardMaterial({ color: 0x8d6e4a, roughness: 1 });

/* ============================================================
   WORLD (infinite road segments)
   ============================================================ */
const roadWidth = LANE_W * 3 + 1;
const segments = [];

const geo = {
    road: new THREE.PlaneGeometry(roadWidth, SEG_LEN),
    grass: new THREE.PlaneGeometry(60, SEG_LEN),
    dash: new THREE.BoxGeometry(0.14, 0.02, 2),
    edgeLine: new THREE.BoxGeometry(0.12, 0.02, SEG_LEN),
    curb: new THREE.BoxGeometry(0.5, 0.16, SEG_LEN),
    trunk: new THREE.CylinderGeometry(0.2, 0.3, 1.8, 8),
    cone1: new THREE.ConeGeometry(1.7, 2.3, 8),
    cone2: new THREE.ConeGeometry(1.35, 2.1, 8),
    cone3: new THREE.ConeGeometry(0.95, 1.9, 8),
    bush: new THREE.IcosahedronGeometry(0.7, 0),
    rock: new THREE.DodecahedronGeometry(0.6, 0),
    hill: new THREE.SphereGeometry(1, 16, 10),
    post: new THREE.BoxGeometry(0.14, 1.1, 0.14),
    rail: new THREE.BoxGeometry(0.07, 0.09, SEG_LEN),
};

function makeSegment(index) {
    const g = new THREE.Group();

    const road = new THREE.Mesh(geo.road, roadMat);
    road.rotation.x = -Math.PI / 2;
    road.receiveShadow = true;
    g.add(road);

    for (const side of [-1, 1]) {
        const grass = new THREE.Mesh(geo.grass, grassMat);
        grass.rotation.x = -Math.PI / 2;
        grass.position.set(side * (roadWidth / 2 + 30), -0.02, 0);
        grass.receiveShadow = true;
        g.add(grass);

        const curb = new THREE.Mesh(geo.curb, curbMat);
        curb.position.set(side * (roadWidth / 2 + 0.25), 0.08, 0);
        curb.receiveShadow = true;
        curb.castShadow = true;
        g.add(curb);

        const edge = new THREE.Mesh(geo.edgeLine, lineMat);
        edge.position.set(side * (roadWidth / 2 - 0.3), 0.011, 0);
        g.add(edge);

        // fence
        const fx = side * (roadWidth / 2 + 1.3);
        for (let i = 0; i < 8; i++) {
            const p = new THREE.Mesh(geo.post, fenceMat);
            p.position.set(fx, 0.55, -SEG_LEN / 2 + 2.5 + i * 5);
            p.castShadow = true;
            g.add(p);
        }
        for (const ry of [0.9, 0.5]) {
            const r = new THREE.Mesh(geo.rail, fenceMat);
            r.position.set(fx, ry, 0);
            g.add(r);
        }

        // door ke pahad
        const hill = new THREE.Mesh(geo.hill, hillMat);
        hill.scale.set(26 + Math.random() * 18, 7 + Math.random() * 9, 26 + Math.random() * 10);
        hill.position.set(side * (roadWidth / 2 + 55 + Math.random() * 35), -2, (Math.random() - 0.5) * SEG_LEN);
        g.add(hill);
    }

    // lane dashes
    for (const lx of [-LANE_W / 2, LANE_W / 2]) {
        for (let i = 0; i < 8; i++) {
            const dash = new THREE.Mesh(geo.dash, lineMat);
            dash.position.set(lx, 0.011, -SEG_LEN / 2 + 2.5 + i * 5);
            g.add(dash);
        }
    }

    // trees
    for (let i = 0; i < 9; i++) {
        const side = Math.random() < 0.5 ? -1 : 1;
        const tree = new THREE.Group();
        const trunk = new THREE.Mesh(geo.trunk, trunkMat);
        trunk.position.y = 0.9;
        trunk.castShadow = true;
        const lm = leafMats[Math.floor(Math.random() * leafMats.length)];
        const c1 = new THREE.Mesh(geo.cone1, lm);
        c1.position.y = 2.5;
        const c2 = new THREE.Mesh(geo.cone2, lm);
        c2.position.y = 3.7;
        const c3 = new THREE.Mesh(geo.cone3, lm);
        c3.position.y = 4.8;
        [c1, c2, c3].forEach((m) => (m.castShadow = true));
        tree.add(trunk, c1, c2, c3);
        tree.position.set(
            side * (roadWidth / 2 + 3.5 + Math.random() * 16),
            0,
            -SEG_LEN / 2 + Math.random() * SEG_LEN
        );
        const s = 0.8 + Math.random() * 0.8;
        tree.scale.set(s, s, s);
        tree.rotation.y = Math.random() * 6.28;
        g.add(tree);
    }

    // bushes + rocks
    for (let i = 0; i < 7; i++) {
        const side = Math.random() < 0.5 ? -1 : 1;
        const isRock = Math.random() < 0.4;
        const m = new THREE.Mesh(isRock ? geo.rock : geo.bush, isRock ? rockMat : bushMat);
        const s = 0.6 + Math.random() * 0.9;
        m.scale.set(s * (1 + Math.random() * 0.5), s * (isRock ? 0.6 : 0.9), s);
        m.position.set(
            side * (roadWidth / 2 + 2.2 + Math.random() * 8),
            0.25 * s,
            -SEG_LEN / 2 + Math.random() * SEG_LEN
        );
        m.rotation.y = Math.random() * 6.28;
        m.castShadow = true;
        m.receiveShadow = true;
        g.add(m);
    }

    g.position.z = -index * SEG_LEN;
    scene.add(g);
    return g;
}

for (let i = 0; i < SEG_COUNT; i++) segments.push(makeSegment(i - 1));

/* ============================================================
   GAME STATE
   ============================================================ */
const state = {
    mode: 'ready',        // ready | playing | paused | over
    running: false,
    lane: 0,
    x: 0,
    y: 0,
    vy: 0,
    z: 0,
    speed: START_SPEED,
    distance: 0,
    coins: 0,
    lives: MAX_LIVES,
    invulnerable: 0,
    shake: 0,
};

/* ============================================================
   GIRL CHARACTER (code se bani, animated)
   Aage ki taraf = -Z
   ============================================================ */
const skinMat = new THREE.MeshStandardMaterial({ color: 0xf0c4a0, roughness: 0.65 });
const shirtMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
const shortsMat = new THREE.MeshStandardMaterial({ color: 0x3d6fb0, roughness: 0.9 });
const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf5f5f5, roughness: 0.6 });
const hairMat = new THREE.MeshStandardMaterial({ color: 0x2a1a12, roughness: 0.55 });
const eyeMat = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.3 });
const lipMat = new THREE.MeshStandardMaterial({ color: 0xc2575f, roughness: 0.5 });

function shadowed(mesh) {
    mesh.castShadow = true;
    return mesh;
}

// pivot (upar) se neeche latka hua capsule
function limb(r, len, mat) {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.001, len - 2 * r), 4, 10), mat);
    m.position.y = -len / 2;
    return shadowed(m);
}

function buildGirl() {
    const rig = new THREE.Group();
    const hips = new THREE.Group();
    hips.position.y = 0.97;
    rig.add(hips);

    // pelvis (shorts)
    const pelvis = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.2, 14), shortsMat));
    hips.add(pelvis);

    // spine / torso
    const spine = new THREE.Group();
    spine.position.y = 0.08;
    hips.add(spine);

    const waist = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.2, 12), skinMat));
    waist.position.y = 0.08;
    const chest = shadowed(new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.1, 4, 12), shirtMat));
    chest.position.y = 0.3;
    chest.scale.set(1, 1, 0.75);
    const neck = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.1, 8), skinMat));
    neck.position.y = 0.54;
    spine.add(waist, chest, neck);

    // head
    const head = new THREE.Group();
    head.position.y = 0.63;
    spine.add(head);

    const face = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.115, 20, 16), skinMat));
    face.scale.set(0.95, 1.08, 1);
    const hairTop = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 16), hairMat));
    hairTop.position.set(0, 0.035, 0.02);
    const hairBack = shadowed(new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.18, 4, 12), hairMat));
    hairBack.position.set(0, -0.07, 0.07);
    hairBack.scale.set(1, 1, 0.65);
    head.add(face, hairTop, hairBack);

    for (const sx of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), eyeMat);
        eye.position.set(sx * 0.04, 0.0, -0.108);
        head.add(eye);
    }
    const lips = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), lipMat);
    lips.scale.set(1.5, 0.5, 0.6);
    lips.position.set(0, -0.055, -0.108);
    head.add(lips);

    // ponytail
    const tail = new THREE.Group();
    tail.position.set(0, 0.07, 0.1);
    const tailMesh = limb(0.05, 0.45, hairMat);
    tail.add(tailMesh);
    head.add(tail);

    // arms
    const arms = {};
    for (const [name, sx] of [['L', -1], ['R', 1]]) {
        const shoulder = new THREE.Group();
        shoulder.position.set(sx * 0.2, 0.46, 0);
        const sleeve = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), shirtMat));
        shoulder.add(sleeve);
        shoulder.add(limb(0.042, 0.3, skinMat));
        const elbow = new THREE.Group();
        elbow.position.y = -0.3;
        elbow.add(limb(0.036, 0.28, skinMat));
        const hand = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), skinMat));
        hand.position.y = -0.3;
        elbow.add(hand);
        shoulder.add(elbow);
        spine.add(shoulder);
        arms[name] = { shoulder, elbow, side: sx };
    }

    // legs
    const legs = {};
    for (const [name, sx] of [['L', -1], ['R', 1]]) {
        const hip = new THREE.Group();
        hip.position.set(sx * 0.1, -0.05, 0);
        hip.add(limb(0.065, 0.46, skinMat));
        const shortsLeg = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.09, 0.2, 12), shortsMat));
        shortsLeg.position.y = -0.08;
        hip.add(shortsLeg);
        const knee = new THREE.Group();
        knee.position.y = -0.46;
        knee.add(limb(0.05, 0.46, skinMat));
        const shoe = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.09, 0.25), shoeMat));
        shoe.position.set(0, -0.415, -0.04);
        knee.add(shoe);
        hip.add(knee);
        hips.add(hip);
        legs[name] = { hip, knee };
    }

    return { rig, hips, spine, head, tail, arms, legs };
}

const girl = buildGirl();
const player = new THREE.Group();
player.add(girl.rig);
scene.add(player);

// current pose (smooth blend ke liye)
const pose = {
    thighL: 0, thighR: 0, kneeL: 0, kneeR: 0,
    armL: 0, armR: 0, elbowL: 0.15, elbowR: 0.15,
    lean: 0, bob: 0, tail: -0.4, tailZ: 0,
};
let runPhase = 0;

function poseTargets(anim, p, t) {
    const T = {
        thighL: 0, thighR: 0, kneeL: 0.05, kneeR: 0.05,
        armL: 0.05, armR: 0.05, elbowL: 0.15, elbowR: 0.15,
        lean: 0, bob: Math.sin(t * 2) * 0.004, tail: -0.35, tailZ: Math.sin(t * 1.5) * 0.04,
    };
    if (anim === 'run') {
        const q = p + Math.PI;
        T.thighL = Math.sin(p) * 0.8;
        T.thighR = Math.sin(q) * 0.8;
        T.kneeL = 0.15 + 1.0 * Math.max(0, Math.cos(p));
        T.kneeR = 0.15 + 1.0 * Math.max(0, Math.cos(q));
        T.armL = -Math.sin(p) * 1.0;
        T.armR = -Math.sin(q) * 1.0;
        T.elbowL = 1.15;
        T.elbowR = 1.15;
        T.lean = -0.2;
        T.bob = -0.11 * Math.sin(p) * Math.sin(p) + 0.02;
        T.tail = -0.75 + Math.sin(p * 2 + 1) * 0.2;
        T.tailZ = Math.sin(p) * 0.18;
    } else if (anim === 'jump') {
        T.thighL = 1.15;
        T.kneeL = 1.2;
        T.thighR = -0.3;
        T.kneeR = 0.9;
        T.armL = 2.3;
        T.armR = 2.3;
        T.elbowL = 0.3;
        T.elbowR = 0.3;
        T.lean = -0.08;
        T.bob = 0;
        T.tail = -1.0;
        T.tailZ = 0;
    }
    return T;
}

function animateGirl(dt, anim, speed, time) {
    if (anim === 'run') runPhase += dt * (9 + speed * 0.4);
    const T = poseTargets(anim, runPhase, time);
    const k = Math.min(1, dt * 20);
    for (const key in T) pose[key] += (T[key] - pose[key]) * k;

    girl.legs.L.hip.rotation.x = pose.thighL;
    girl.legs.R.hip.rotation.x = pose.thighR;
    girl.legs.L.knee.rotation.x = -pose.kneeL;
    girl.legs.R.knee.rotation.x = -pose.kneeR;

    girl.arms.L.shoulder.rotation.x = pose.armL;
    girl.arms.R.shoulder.rotation.x = pose.armR;
    girl.arms.L.shoulder.rotation.z = -0.12;
    girl.arms.R.shoulder.rotation.z = 0.12;
    girl.arms.L.elbow.rotation.x = pose.elbowL;
    girl.arms.R.elbow.rotation.x = pose.elbowR;

    girl.spine.rotation.x = pose.lean;
    girl.hips.position.y = 0.97 + pose.bob;
    girl.tail.rotation.x = pose.tail;
    girl.tail.rotation.z = pose.tailZ;
}

/* ============================================================
   AUDIO
   ============================================================ */
const bgm = new Audio(PATH.bgm);
bgm.loop = true;
bgm.volume = 0.25;
const sfxJump = new Audio(PATH.jumpSfx);
sfxJump.volume = 0.8;
const sfxOver = new Audio(PATH.overSfx);
sfxOver.volume = 0.9;
let muted = false;

function playSfx(a) {
    if (muted) return;
    try {
        a.currentTime = 0;
        a.play().catch(() => {});
    } catch (_) { /* ignore */ }
}
function playBgm() {
    if (muted) return;
    bgm.play().catch(() => {});
}

let actx = null;
function coinPing() {
    if (muted) return;
    try {
        actx = actx || new (window.AudioContext || window.webkitAudioContext)();
        const t = actx.currentTime;
        const o = actx.createOscillator();
        const g = actx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(900, t);
        o.frequency.exponentialRampToValueAtTime(1500, t + 0.08);
        g.gain.setValueAtTime(0.15, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        o.connect(g);
        g.connect(actx.destination);
        o.start(t);
        o.stop(t + 0.2);
    } catch (_) { /* ignore */ }
}

function toggleMute() {
    muted = !muted;
    bgm.muted = muted;
    if (!muted && state.mode === 'playing') playBgm();
    ui.status.textContent = muted ? 'Sound OFF (M dabao)' : 'Sound ON';
}

/* ============================================================
   COINS & OBSTACLES
   ============================================================ */
const things = [];  // { mesh, type, hit, h, depth }

const barrierMat = new THREE.MeshStandardMaterial({ map: stripeTexture(), roughness: 0.7 });
const postMat = new THREE.MeshStandardMaterial({ color: 0x555555, roughness: 0.8 });
const crateMat = new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.9 });
const containerMats = [containerTexture('#c0392b'), containerTexture('#2471a3'), containerTexture('#27ae60')].map(
    (t) => new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, metalness: 0.3 })
);
const coinMat = new THREE.MeshStandardMaterial({
    color: 0xffc928,
    metalness: 0.85,
    roughness: 0.25,
    emissive: 0x6a4300,
    emissiveIntensity: 0.6,
});

const barrierGeo = new THREE.BoxGeometry(LANE_W * 0.85, 0.8, 0.4);
const barPostGeo = new THREE.BoxGeometry(0.15, 0.8, 0.15);
const crateGeo = new THREE.BoxGeometry(1.3, 1.0, 1.3);
const boxGeo = new THREE.BoxGeometry(LANE_W * 0.8, 2.5, 3.6);
const coinGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.1, 24);
const coinRimGeo = new THREE.TorusGeometry(0.4, 0.05, 8, 24);

function addThing(mesh, type, h, depth) {
    scene.add(mesh);
    things.push({ mesh, type, hit: false, h, depth });
}

function spawnObstacle(lane, z) {
    const r = Math.random();
    const g = new THREE.Group();
    let h, depth;

    if (r < 0.5) {            // low barrier (jump karo)
        const bar = new THREE.Mesh(barrierGeo, barrierMat);
        bar.position.y = 0.4;
        bar.castShadow = true;
        g.add(bar);
        for (const sx of [-1, 1]) {
            const p = new THREE.Mesh(barPostGeo, postMat);
            p.position.set(sx * LANE_W * 0.4, 0.4, 0);
            p.castShadow = true;
            g.add(p);
        }
        h = 0.8;
        depth = 0.4;
    } else if (r < 0.78) {    // wooden crate (jump karo)
        const c = new THREE.Mesh(crateGeo, crateMat);
        c.position.y = 0.5;
        c.castShadow = true;
        c.receiveShadow = true;
        g.add(c);
        h = 1.0;
        depth = 1.3;
    } else {                  // container (jump nahi hoga - lane badlo)
        const c = new THREE.Mesh(boxGeo, containerMats[Math.floor(Math.random() * containerMats.length)]);
        c.position.y = 1.25;
        c.castShadow = true;
        c.receiveShadow = true;
        g.add(c);
        h = 2.5;
        depth = 3.6;
    }
    g.position.set(lane * LANE_W, 0, z);
    addThing(g, 'obstacle', h, depth);
    return h;
}

function spawnCoin(lane, z, y = 0.9) {
    const g = new THREE.Group();
    const c = new THREE.Mesh(coinGeo, coinMat);
    c.rotation.x = Math.PI / 2;
    const rim = new THREE.Mesh(coinRimGeo, coinMat);
    c.castShadow = true;
    g.add(c, rim);
    g.position.set(lane * LANE_W, y, z);
    addThing(g, 'coin', 0, 0);
}

let nextSpawnZ = -35;

function spawnRow(z) {
    const lanes = [-1, 0, 1];
    if (Math.random() < 0.58) {
        const free = lanes[Math.floor(Math.random() * 3)];
        const blocked = lanes.filter((l) => l !== free).sort(() => Math.random() - 0.5);
        const count = Math.random() < 0.4 ? 2 : 1;
        let lowSingle = false;
        for (let i = 0; i < count; i++) {
            const h = spawnObstacle(blocked[i], z);
            if (count === 1 && h < 1.1) lowSingle = true;
        }
        if (Math.random() < 0.6) spawnCoin(free, z);
        // obstacle ke upar coin arc (jump karke lo)
        if (lowSingle && Math.random() < 0.6) {
            spawnCoin(blocked[0], z + 1.2, 1.6);
            spawnCoin(blocked[0], z, 2.0);
            spawnCoin(blocked[0], z - 1.2, 1.6);
        }
    } else {
        const lane = lanes[Math.floor(Math.random() * 3)];
        for (let i = 0; i < 6; i++) spawnCoin(lane, z - i * 2);
    }
}

function clearThings() {
    for (const t of things) scene.remove(t.mesh);
    things.length = 0;
}

/* ============================================================
   ACTIONS
   ============================================================ */
function jump() {
    if (state.mode !== 'playing') return;
    if (state.y <= 0.001) {
        state.vy = JUMP_VELOCITY;
        playSfx(sfxJump);
    }
}
function moveLeft() {
    if (state.mode !== 'playing') return;
    state.lane = Math.max(-1, state.lane - 1);
}
function moveRight() {
    if (state.mode !== 'playing') return;
    state.lane = Math.min(1, state.lane + 1);
}
function setRunning(v) {
    state.running = v;
    if (state.mode === 'playing') {
        ui.status.textContent = v ? 'Running 🏃' : 'Stopped - bolo "run"';
    }
}

function runCmd() {
    if (state.mode === 'over' || state.mode === 'ready') {
        startGame();
        return;
    }

    if (state.mode === 'paused') {
        togglePause();
    }

    setRunning(true);
}

function stopCmd() {
    if (state.mode === 'playing') {
        setRunning(false);
    }
}


/* ============================================================
   VOICE CONTROL (Web Speech API)
   ============================================================ */
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null;
let micOn = false;
let voiceLang = 'en-IN';
let handled = {};

const COMMANDS = [
    { re: /\b(restart|again|replay)\b|दोबारा|फिर से/, fn: () => (state.mode === 'over' ? startGame() : null) },
    { re: /\b(jump|jum|up|kood|kudo|koodo)\b|कूद|कुद|ऊपर/, fn: jump },
    { re: /\b(left|lift)\b|लेफ्ट|बाएं|बायें|बाया/, fn: moveLeft },
    { re: /\b(right|write)\b|राइट|दाएं|दायें|दाहिने/, fn: moveRight },
    { re: /\b(stop|halt|wait|ruko|ruk)\b|रुको|रुक|ठहरो/, fn: stopCmd },
    { re: /\b(run|start|go|play|resume)\b|भाग|दौड़|दौड|चलो|शुरू/, fn: runCmd },
];

function handleSpeech(text) {
    for (const c of COMMANDS) {
        if (c.re.test(text)) {
            c.fn();
            return true;
        }
    }
    return false;
}

function setupRecognition() {
    if (!SpeechRecognition) {
        ui.heard.textContent = '⚠ Voice support nahi hai - Chrome use karo';
        ui.micBtn.disabled = true;
        return;
    }
    recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = voiceLang;

    recognition.onstart = () => {
        handled = {};
        ui.micBtn.classList.add('on');
        ui.heard.textContent = '🎤 Listening... bolo: run / jump / left / right / stop';
    };

    recognition.onresult = (e) => {
        for (let i = e.resultIndex; i < e.results.length; i++) {
            const t = e.results[i][0].transcript.toLowerCase().trim();
            const prev = handled[i] || '';
            const fresh = t.startsWith(prev) ? t.slice(prev.length) : t;
            handled[i] = t;
            if (fresh.trim()) {
                ui.heard.textContent = '🎤 "' + t + '"';
                handleSpeech(fresh);
            }
        }
    };

    recognition.onerror = (e) => {
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
            micOn = false;
            ui.micBtn.classList.remove('on');
            ui.heard.textContent = '⚠ Mic permission block hai - browser me allow karo';
        }
    };

    recognition.onend = () => {
        ui.micBtn.classList.remove('on');
        if (micOn) {
            try { recognition.start(); } catch (_) { /* already started */ }
        } else {
            ui.heard.textContent = '🎤 Mic off';
        }
    };
}

function startMic() {
    if (!recognition) return;
    micOn = true;
    recognition.lang = voiceLang;
    try { recognition.start(); } catch (_) { /* already started */ }
}
function stopMic() {
    micOn = false;
    if (recognition) recognition.stop();
}

ui.micBtn.addEventListener('click', () => (micOn ? stopMic() : startMic()));
ui.langBtn.addEventListener('click', () => {
    voiceLang = voiceLang === 'en-IN' ? 'hi-IN' : 'en-IN';
    ui.langBtn.textContent = voiceLang === 'en-IN' ? 'EN' : 'HI';
    if (micOn) {
        stopMic();
        setTimeout(startMic, 400);
    }
});
setupRecognition();


window.addEventListener('keydown', (e) => {
    switch (e.code) {

        case 'Space':
        case 'ArrowUp':
        case 'KeyW':
            e.preventDefault();
            jump();
            break;

        case 'ArrowLeft':
        case 'KeyA':
            moveLeft();
            break;

        case 'ArrowRight':
        case 'KeyD':
            moveRight();
            break;

        case 'ArrowDown':
        case 'KeyS':
            stopCmd();
            break;

        case 'KeyP':
            togglePause();
            break;

        case 'KeyM':
            toggleMute();
            break;

        case 'Enter':
            e.preventDefault();

            if (state.mode === 'over' ||
                state.mode === 'ready') {
                startGame();
            } else if (state.mode === 'paused') {
                togglePause();
            } else if (state.mode === 'playing') {
                setRunning(true);
            }
            break;
    }
});

ui.pauseBtn.addEventListener('click', togglePause);


/* ============================================================
   GAME FLOW
   ============================================================ */
function scoreNow() {
    return Math.floor(state.distance / 5 + state.coins * 10);
}

function updateUI() {
    ui.score.textContent = 'Score: ' + scoreNow();
    ui.coins.textContent = 'Coins: ' + state.coins;
    ui.lives.textContent = 'Lives: ' + '❤'.repeat(Math.max(0, state.lives));
}

function resetGame() {
    clearThings();
    state.lane = 0;
    state.x = 0;
    state.y = 0;
    state.vy = 0;
    state.z = 0;
    state.speed = START_SPEED;
    state.distance = 0;
    state.coins = 0;
    state.lives = MAX_LIVES;
    state.invulnerable = 0;
    state.shake = 0;
    nextSpawnZ = -35;
    segments.forEach((s, i) => (s.position.z = -(i - 1) * SEG_LEN));
    player.visible = true;
    updateUI();
}

function startGame() {
    resetGame();
    state.mode = 'playing';
    ui.overlay.classList.add('hidden');
    ui.pauseBtn.textContent = '❚❚';
    setRunning(true);
    bgm.currentTime = 0;
    playBgm();
    if (!micOn) startMic();
}

function togglePause() {
    if (state.mode === 'playing') {
        state.mode = 'paused';
        ui.status.textContent = 'Paused';
        ui.pauseBtn.textContent = '▶';
        bgm.pause();
    } else if (state.mode === 'paused') {
        state.mode = 'playing';
        ui.status.textContent = state.running ? 'Running 🏃' : 'Stopped - bolo "run"';
        ui.pauseBtn.textContent = '❚❚';
        playBgm();
    }
}

function gameOver() {
    state.mode = 'over';
    state.running = false;
    bgm.pause();
    playSfx(sfxOver);
    player.visible = true;

    const finalScore = scoreNow();
    let best = 0;
    try {
        best = Number(localStorage.getItem('va3d_best') || 0);
        if (finalScore > best) {
            best = finalScore;
            localStorage.setItem('va3d_best', String(best));
        }
    } catch (_) { /* ignore */ }

    ui.overlayTitle.textContent = 'Game Over';
    ui.overlayText.innerHTML =
        'Score: <b>' + finalScore + '</b><br>Coins: <b>' + state.coins + '</b><br>Best: <b>' + best + '</b><br><br>' +
        'Bolo <b>"restart"</b> ya button dabao';
    ui.startBtn.textContent = 'Play Again';
    ui.overlay.classList.remove('hidden');
    ui.status.textContent = 'Game Over';
}

ui.startBtn.addEventListener('click', () => {
    if (state.mode === 'ready' || state.mode === 'over') startGame();
});

/* ============================================================
   GAME LOOP
   ============================================================ */
const clock = new THREE.Clock();
const camTarget = new THREE.Vector3();
const camDesired = new THREE.Vector3();

function update(dt) {
    if (state.mode !== 'paused') {
        let anim = 'idle';
        if (state.mode === 'playing') {
            if (state.y > 0.05) anim = 'jump';
            else if (state.running) anim = 'run';
        }
        animateGirl(dt, anim, state.speed, clock.elapsedTime);
    }

    // coins ghumao
    for (const t of things) {
        if (t.type === 'coin') t.mesh.rotation.y += dt * 4;
    }

    if (state.mode !== 'playing') return;

    // lane smooth
    state.x += (state.lane * LANE_W - state.x) * Math.min(1, dt * 12);

    // jump physics
    if (state.y > 0 || state.vy > 0) {
        state.vy += GRAVITY * dt;
        state.y += state.vy * dt;
        if (state.y <= 0) {
            state.y = 0;
            state.vy = 0;
        }
    }

    // forward
    if (state.running) {
        state.speed = Math.min(MAX_SPEED, START_SPEED + state.distance * 0.004);
        const step = state.speed * dt;
        state.z -= step;
        state.distance += step;
    }

    // road recycle
    for (const s of segments) {
        if (s.position.z - state.z > SEG_LEN * 1.5) {
            s.position.z -= SEG_COUNT * SEG_LEN;
        }
    }

    // spawn
    while (nextSpawnZ > state.z - 95) {
        spawnRow(nextSpawnZ);
        nextSpawnZ -= 11 + Math.random() * 7;
    }

    // collisions
    if (state.invulnerable > 0) state.invulnerable -= dt;
    if (state.shake > 0) state.shake -= dt;

    for (let i = things.length - 1; i >= 0; i--) {
        const t = things[i];
        const p = t.mesh.position;

        if (p.z - state.z > 8) {
            scene.remove(t.mesh);
            things.splice(i, 1);
            continue;
        }
        if (t.hit) continue;

        const dx = Math.abs(p.x - state.x);
        const dz = Math.abs(p.z - state.z);

        if (t.type === 'coin') {
            if (dx < 0.9 && dz < 0.8 && Math.abs(p.y - (state.y + 0.9)) < 0.9) {
                scene.remove(t.mesh);
                things.splice(i, 1);
                state.coins++;
                coinPing();
            }
        } else if (dx < 0.95 && dz < t.depth / 2 + 0.3 && state.y < t.h - 0.05 && state.invulnerable <= 0) {
            t.hit = true;
            scene.remove(t.mesh);
            things.splice(i, 1);
            state.lives--;
            state.invulnerable = 1.5;
            state.shake = 0.35;
            if (state.lives <= 0) {
                updateUI();
                gameOver();
                return;
            }
        }
    }

    player.position.set(state.x, state.y, state.z);

    // hit hone par blink
    player.visible = state.invulnerable > 0 ? Math.floor(state.invulnerable * 10) % 2 === 0 : true;

    updateUI();
}

function updateCamera(dt) {
    const speedK = THREE.MathUtils.clamp((state.speed - START_SPEED) / (MAX_SPEED - START_SPEED), 0, 1);
    const targetFov = 60 + speedK * 12;
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 3);
    camera.updateProjectionMatrix();

    camDesired.set(state.x * 0.6, 3.3 + state.y * 0.3, state.z + 7.2);
    camera.position.lerp(camDesired, Math.min(1, dt * 6));

    if (state.shake > 0) {
        camera.position.x += (Math.random() - 0.5) * 0.25;
        camera.position.y += (Math.random() - 0.5) * 0.25;
    }

    camTarget.set(state.x * 0.6, 1.4, state.z - 8);
    camera.lookAt(camTarget);

    sun.position.set(state.x + 12, 22, state.z + 10);
    sun.target.position.set(state.x, 0, state.z);

    skyDome.position.copy(camera.position);
    sunGlow.position.set(camera.position.x + 45, camera.position.y + 70, camera.position.z - 200);
    for (const c of clouds) c.position.copy(camera.position).add(c.userData.off);
}

function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    update(dt);
    updateCamera(dt);
    renderer.render(scene, camera);
}

/* ============================================================
   START
   ============================================================ */
ui.status.textContent = 'Ready ✔';
ui.startBtn.disabled = false;
ui.startBtn.textContent = 'Start Game';
updateUI();
animate();

/* ---------- MOUSE + MOBILE SWIPE CONTROLS ---------- */

const gameArea = document.getElementById('game-container');

let swipeStartX = 0;
let swipeStartY = 0;
let swipePointerId = null;

const MIN_SWIPE_DISTANCE = 40;

gameArea.style.touchAction = 'none';
gameArea.style.userSelect = 'none';

gameArea.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    swipePointerId = e.pointerId;
    swipeStartX = e.clientX;
    swipeStartY = e.clientY;

    try {
        gameArea.setPointerCapture(e.pointerId);
    } catch (_) {}
});

gameArea.addEventListener('pointerup', (e) => {
    if (e.pointerId !== swipePointerId) return;

    const diffX = e.clientX - swipeStartX;
    const diffY = e.clientY - swipeStartY;

    swipePointerId = null;

    if (
        Math.abs(diffX) < MIN_SWIPE_DISTANCE &&
        Math.abs(diffY) < MIN_SWIPE_DISTANCE
    ) return;

    if (Math.abs(diffX) > Math.abs(diffY)) {
        if (diffX > 0) {
            moveRight();
        } else {
            moveLeft();
        }
    } else if (diffY < 0) {
        jump();
    }
});

gameArea.addEventListener('pointercancel', () => {
    swipePointerId = null;
});
