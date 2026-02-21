/**
 * homeScene.js
 * ─────────────────────────────────────────────────────────────────
 * Drives the homepage's three visual layers:
 *   L1 — WebGL shader canvas (hex-grid + particle noise background)
 *   L2 — Three.js rotating holographic orb (hero icon)
 *   L3 — GSAP entrance animation sequence
 * ─────────────────────────────────────────────────────────────────
 */

'use strict';

/* ═══════════════════════════════════════════════════════════════
   L1 · RAW WEBGL — Hex-grid / neural-field background
═══════════════════════════════════════════════════════════════ */
class HexGridGL {
    constructor(id) {
        this.canvas = document.getElementById(id);
        this.gl = this.canvas.getContext('webgl') || this.canvas.getContext('experimental-webgl');
        if (!this.gl) return;
        this.startTime = performance.now();
        this.mouse = { x: 0.5, y: 0.5 };
        this._init();
        this._bindEvents();
        this._loop();
    }

    /* — Vertex shader (full-screen quad) — */
    _vs() {
        return `
      attribute vec2 a_pos;
      void main(){gl_Position=vec4(a_pos,0.,1.);}
    `;
    }

    /* — Fragment shader: hex grid + scan pulse + mouse ripple — */
    _fs() {
        return `
      precision mediump float;
      uniform vec2  u_res;
      uniform float u_time;
      uniform vec2  u_mouse;

      #define PI 3.14159265

      /* hexagonal distance */
      vec2 hexGrid(vec2 p, float scale){
        p *= scale;
        vec2 r = vec2(1., 1.732);
        vec2 h = r * 0.5;
        vec2 a = mod(p, r) - h;
        vec2 b = mod(p - h, r) - h;
        return dot(a,a) < dot(b,b) ? a : b;
      }

      float hexLine(vec2 p, float scale, float thickness){
        vec2 h = hexGrid(p, scale);
        float d = length(h);
        return 1.0 - smoothstep(thickness, thickness + 0.015, d);
      }

      void main(){
        vec2 uv = gl_FragCoord.xy / u_res;
        uv.y = 1.0 - uv.y;                         /* flip Y */
        vec2 aspect = vec2(u_res.x / u_res.y, 1.0);
        vec2 p  = (uv - 0.5) * aspect;

        /* slow grid drift */
        float drift = u_time * 0.04;
        vec2  pg    = p + vec2(drift * 0.5, drift);

        /* two hex layers */
        float hex1 = hexLine(pg, 4.0,  0.012);
        float hex2 = hexLine(pg, 8.0,  0.006);

        /* depth radial fade */
        float radial = 1.0 - smoothstep(0.3, 0.9, length(p));

        /* mouse ripple */
        vec2 m = (u_mouse - 0.5) * aspect;
        float md = length(p - m);
        float ripple = sin(md * 18.0 - u_time * 2.5) * exp(-md * 5.0) * 0.5 + 0.5;

        /* scan line pulse */
        float scan = sin((uv.y - u_time * 0.12) * 120.0) * 0.035 + 0.035;

        /* compose */
        float grid = (hex1 * 0.6 + hex2 * 0.3) * radial;
        grid += ripple * 0.06 * radial;
        grid += scan * (1.0 - 0.7 * radial);

        /* color — monochrome */
        vec3 col  = mix(vec3(0.02, 0.02, 0.02), vec3(0.55, 0.55, 0.55), grid);
        /* vignette */
        float vig = smoothstep(0.8, 0.25, length(uv - 0.5));
        col *= vig;

        /* faint horizontal glow bands */
        float band = sin(uv.y * 6.0 + u_time * 0.4) * 0.5 + 0.5;
        col += vec3(0.04, 0.04, 0.04) * band * radial;

        gl_FragColor = vec4(col, 1.0);
      }
    `;
    }

    _compile(src, type) {
        const gl = this.gl;
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        return s;
    }

    _init() {
        const gl = this.gl;
        const prog = gl.createProgram();
        gl.attachShader(prog, this._compile(this._vs(), gl.VERTEX_SHADER));
        gl.attachShader(prog, this._compile(this._fs(), gl.FRAGMENT_SHADER));
        gl.linkProgram(prog);
        gl.useProgram(prog);
        this.prog = prog;

        /* full-screen quad */
        const buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER,
            new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
            gl.STATIC_DRAW);
        const loc = gl.getAttribLocation(prog, 'a_pos');
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

        this.uRes = gl.getUniformLocation(prog, 'u_res');
        this.uTime = gl.getUniformLocation(prog, 'u_time');
        this.uMouse = gl.getUniformLocation(prog, 'u_mouse');

        this._resize();
    }

    _resize() {
        const c = this.canvas;
        c.width = window.innerWidth;
        c.height = window.innerHeight;
        this.gl.viewport(0, 0, c.width, c.height);
    }

    _bindEvents() {
        window.addEventListener('resize', () => this._resize());
        window.addEventListener('mousemove', e => {
            this.mouse.x = e.clientX / window.innerWidth;
            this.mouse.y = e.clientY / window.innerHeight;
        });
        window.addEventListener('touchmove', e => {
            const t = e.touches[0];
            this.mouse.x = t.clientX / window.innerWidth;
            this.mouse.y = t.clientY / window.innerHeight;
        }, { passive: true });
    }

    _loop() {
        const gl = this.gl;
        const t = (performance.now() - this.startTime) * 0.001;
        gl.uniform2f(this.uRes, this.canvas.width, this.canvas.height);
        gl.uniform1f(this.uTime, t);
        gl.uniform2f(this.uMouse, this.mouse.x, this.mouse.y);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        requestAnimationFrame(() => this._loop());
    }
}

/* ═══════════════════════════════════════════════════════════════
   L2 · THREE.JS — Holographic rotating orb (hero icon)
═══════════════════════════════════════════════════════════════ */
class HeroOrb {
    constructor(id) {
        this.canvas = document.getElementById(id);
        if (!this.canvas) return;
        this.clock = new THREE.Clock();
        this._init();
        this._loop();
    }

    _init() {
        const c = this.canvas;
        const w = c.offsetWidth || 220;
        const h = c.offsetHeight || 220;

        this.renderer = new THREE.WebGLRenderer({ canvas: c, alpha: true, antialias: true });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.setSize(w, h);

        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 100);
        this.camera.position.z = 3.2;

        /* ── Core wireframe icosahedron (DNA lattice feel) ── */
        const icoGeo = new THREE.IcosahedronGeometry(0.82, 2);
        const icoMat = new THREE.MeshBasicMaterial({
            color: 0xcccccc,
            wireframe: true,
            transparent: true,
            opacity: 0.35,
        });
        this.ico = new THREE.Mesh(icoGeo, icoMat);
        this.scene.add(this.ico);

        /* ── Inner solid icosahedron (glass core) ── */
        const innerGeo = new THREE.IcosahedronGeometry(0.56, 1);
        const innerMat = new THREE.MeshPhysicalMaterial({
            color: 0x111111,
            emissive: 0x888888,
            emissiveIntensity: 0.18,
            roughness: 0.05,
            metalness: 0.9,
            transparent: true,
            opacity: 0.75,
        });
        this.inner = new THREE.Mesh(innerGeo, innerMat);
        this.scene.add(this.inner);

        /* ── Outer glow ring ── */
        const torus = new THREE.TorusGeometry(1.05, 0.018, 16, 100);
        const torusMat = new THREE.MeshBasicMaterial({ color: 0xdddddd, transparent: true, opacity: 0.55 });
        this.ring = new THREE.Mesh(torus, torusMat);
        this.ring.rotation.x = Math.PI * 0.3;
        this.scene.add(this.ring);

        /* second ring — different axis */
        const ring2 = new THREE.TorusGeometry(1.05, 0.008, 16, 100);
        const r2mat = new THREE.MeshBasicMaterial({ color: 0x888888, transparent: true, opacity: 0.35 });
        this.ring2 = new THREE.Mesh(ring2, r2mat);
        this.ring2.rotation.x = Math.PI * 0.7;
        this.ring2.rotation.y = Math.PI * 0.3;
        this.scene.add(this.ring2);

        /* ── Orbiting particle dots ── */
        const pts = [], count = 80;
        for (let i = 0; i < count; i++) {
            const θ = (i / count) * Math.PI * 2;
            const r = 0.9 + Math.random() * 0.4;
            pts.push(Math.cos(θ) * r, (Math.random() - 0.5) * 0.6, Math.sin(θ) * r);
        }
        const ptGeo = new THREE.BufferGeometry();
        ptGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
        const ptMat = new THREE.PointsMaterial({ color: 0xcccccc, size: 0.045, transparent: true, opacity: 0.65 });
        this.dots = new THREE.Points(ptGeo, ptMat);
        this.scene.add(this.dots);

        /* ── Emoji-like icon via canvas texture ── */
        const tex = this._makeIconTex('🔬');
        const plane = new THREE.PlaneGeometry(0.55, 0.55);
        const planeMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
        this.icon = new THREE.Mesh(plane, planeMat);
        this.scene.add(this.icon);

        /* Lights */
        this.scene.add(new THREE.AmbientLight(0xaaaaaa, 0.9));
        const dl = new THREE.DirectionalLight(0xffffff, 1.8);
        dl.position.set(2, 3, 4);
        this.scene.add(dl);

        window.addEventListener('resize', () => this._resize());
    }

    _makeIconTex(emoji) {
        const cv = document.createElement('canvas');
        cv.width = cv.height = 256;
        const ctx = cv.getContext('2d');
        ctx.font = '160px serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(emoji, 128, 128);
        return new THREE.CanvasTexture(cv);
    }

    _resize() {
        const c = this.canvas;
        const w = c.offsetWidth || 220;
        const h = c.offsetHeight || 220;
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(w, h);
    }

    _loop() {
        requestAnimationFrame(() => this._loop());
        const t = this.clock.getElapsedTime();

        this.ico.rotation.y = t * 0.38;
        this.ico.rotation.x = t * 0.18;
        this.inner.rotation.y = -t * 0.25;
        this.inner.rotation.z = t * 0.12;
        this.ring.rotation.z = t * 0.28;
        this.ring2.rotation.x = t * 0.22;
        this.dots.rotation.y = t * 0.15;

        /* gentle float */
        this.scene.position.y = Math.sin(t * 0.9) * 0.06;

        /* pulse opacity */
        this.ico.material.opacity = 0.28 + 0.12 * Math.sin(t * 2.2);

        this.renderer.render(this.scene, this.camera);
    }
}

/* ═══════════════════════════════════════════════════════════════
   L3 · GSAP — Entrance animation sequence
═══════════════════════════════════════════════════════════════ */
function runEntranceAnimations() {
    if (typeof gsap === 'undefined') return;

    gsap.set('#home-badge, #home-title, #home-sub, #home-cta, #home-metrics, #home-orb-wrap', {
        autoAlpha: 0,
    });

    const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });

    tl
        .to('#home-orb-wrap', { autoAlpha: 1, scale: 1, duration: 1.1, ease: 'back.out(1.4)' }, 0)
        .to('#home-badge', { autoAlpha: 1, y: 0, duration: 0.6 }, 0.3)
        .to('#home-title', {
            autoAlpha: 1,
            y: 0,
            letterSpacing: '0.01em',
            duration: 1.0,
            ease: 'power4.out',
        }, 0.45)
        .to('#home-sub', { autoAlpha: 1, y: 0, duration: 0.6 }, 0.75)
        .to('#home-cta', { autoAlpha: 1, y: 0, duration: 0.5 }, 0.95)
        .to('#home-metrics', { autoAlpha: 1, y: 0, duration: 0.5 }, 1.1);

    /* letter-spacing sweep on title */
    gsap.fromTo('#home-title', { letterSpacing: '0.35em' }, {
        letterSpacing: '0.01em',
        duration: 1.4,
        ease: 'power4.out',
        delay: 0.45,
    });

    /* stagger metric cards */
    gsap.to('.metric-card', {
        autoAlpha: 1, y: 0, duration: 0.4, stagger: 0.1, delay: 1.15, ease: 'power2.out',
    });

    /* stagger buttons */
    gsap.to('.hero-btn', {
        autoAlpha: 1, y: 0, duration: 0.4, stagger: 0.12, delay: 1.0, ease: 'power2.out',
    });
}

/* ═══════════════════════════════════════════════════════════════
   Boot
═══════════════════════════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', () => {
    new HexGridGL('bgCanvas');
    new HeroOrb('orbCanvas');
    // If intro overlay is present, it will call runEntranceAnimations() on exit
    if (!document.getElementById('intro-overlay')) {
        runEntranceAnimations();
    }
    bindButtonRipples();
});

/* ripple effect on button click */
function bindButtonRipples() {
    document.querySelectorAll('.hero-btn').forEach(btn => {
        btn.addEventListener('click', function (e) {
            const rect = btn.getBoundingClientRect();
            const r = document.createElement('span');
            r.className = 'btn-ripple';
            r.style.cssText = `left:${e.clientX - rect.left}px;top:${e.clientY - rect.top}px`;
            btn.appendChild(r);
            setTimeout(() => r.remove(), 600);
        });
    });
}
