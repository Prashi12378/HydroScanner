/**
 * introScene.js
 * ─────────────────────────────────────────────────────────────
 * Full-screen intro slideshow with 3D plant visualisations,
 * particle effects, and GSAP-driven slide transitions.
 * After all slides play, the intro fades out and reveals the
 * main home page beneath.
 * ─────────────────────────────────────────────────────────────
 */

'use strict';

/* ═══════════════════════════════════════════════════════════
   CONFIG
═══════════════════════════════════════════════════════════ */
const SLIDE_DURATION = 4200;   // ms per slide (auto-advance)
const TRANSITION_MS = 900;    // cross-fade between slides
const TOTAL_SLIDES = 4;

/* ═══════════════════════════════════════════════════════════
   THREE.JS — 3D Plant Scenes  (one per slide)
═══════════════════════════════════════════════════════════ */
class IntroThreeScene {
    constructor(canvasId) {
        this.canvas = document.getElementById(canvasId);
        if (!this.canvas) return;
        this.clock = new THREE.Clock();
        this.objects = [];
        this._init();
        this._loop();
    }

    _init() {
        const w = window.innerWidth;
        const h = window.innerHeight;

        this.renderer = new THREE.WebGLRenderer({
            canvas: this.canvas,
            alpha: true,
            antialias: true,
        });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.setSize(w, h);

        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(50, w / h, 0.1, 200);
        this.camera.position.z = 5;

        /* ── Lights ── */
        this.scene.add(new THREE.AmbientLight(0xcccccc, 0.6));
        const dl = new THREE.DirectionalLight(0xffffff, 1.2);
        dl.position.set(3, 5, 6);
        this.scene.add(dl);
        const dl2 = new THREE.DirectionalLight(0x888888, 0.6);
        dl2.position.set(-3, -2, 4);
        this.scene.add(dl2);

        /* ── SLIDE 1 — Rotating leaf wireframe cluster ── */
        this._buildSlide1();

        /* ── SLIDE 2 — Neural network / AI lattice ── */
        this._buildSlide2();

        /* ── SLIDE 3 — DNA helix / data strands ── */
        this._buildSlide3();

        /* ── SLIDE 4 — Convergence sphere ── */
        this._buildSlide4();

        /* ── Floating particles (always visible) ── */
        this._buildParticles();

        /* show only slide 1 initially */
        this._showGroup(0);

        window.addEventListener('resize', () => this._resize());
    }

    /* ── Slide 1: Stylised leaf shapes ── */
    _buildSlide1() {
        const g = new THREE.Group();
        g.name = 'slide-0';

        // central leaf wireframe (icosahedron as abstracted leaf)
        const leafGeo = new THREE.IcosahedronGeometry(1.1, 1);
        const leafMat = new THREE.MeshBasicMaterial({
            color: 0xdddddd, wireframe: true, transparent: true, opacity: 0.5
        });
        const leaf = new THREE.Mesh(leafGeo, leafMat);
        g.add(leaf);

        // inner solid core
        const coreGeo = new THREE.IcosahedronGeometry(0.65, 0);
        const coreMat = new THREE.MeshPhysicalMaterial({
            color: 0x222222, emissive: 0x555555, emissiveIntensity: 0.3,
            roughness: 0.1, metalness: 0.85, transparent: true, opacity: 0.75,
        });
        g.add(new THREE.Mesh(coreGeo, coreMat));

        // orbital ring
        const ring = new THREE.TorusGeometry(1.5, 0.015, 16, 80);
        const ringMat = new THREE.MeshBasicMaterial({ color: 0xaaaaaa, transparent: true, opacity: 0.45 });
        const ringMesh = new THREE.Mesh(ring, ringMat);
        ringMesh.rotation.x = Math.PI * 0.45;
        g.add(ringMesh);

        // petal-like planes (3 flat discs around the core)
        for (let i = 0; i < 3; i++) {
            const petal = new THREE.RingGeometry(0.3, 0.9, 6);
            const pm = new THREE.MeshBasicMaterial({
                color: 0xcccccc, transparent: true, opacity: 0.15, side: THREE.DoubleSide
            });
            const m = new THREE.Mesh(petal, pm);
            m.rotation.set(Math.PI * 0.3 * i, Math.PI * 0.6 * i, 0);
            g.add(m);
        }

        this.scene.add(g);
        this.objects.push(g);
    }

    /* ── Slide 2: Neural-network lattice ── */
    _buildSlide2() {
        const g = new THREE.Group();
        g.name = 'slide-1';

        // nodes
        const nodePts = [];
        const nodeCount = 40;
        for (let i = 0; i < nodeCount; i++) {
            const x = (Math.random() - 0.5) * 4;
            const y = (Math.random() - 0.5) * 3;
            const z = (Math.random() - 0.5) * 2;
            nodePts.push(new THREE.Vector3(x, y, z));

            const sphere = new THREE.Mesh(
                new THREE.SphereGeometry(0.04, 8, 8),
                new THREE.MeshBasicMaterial({ color: 0xcccccc })
            );
            sphere.position.set(x, y, z);
            g.add(sphere);
        }

        // connections (lines between nearby nodes)
        const lineMat = new THREE.LineBasicMaterial({ color: 0x666666, transparent: true, opacity: 0.35 });
        for (let i = 0; i < nodePts.length; i++) {
            for (let j = i + 1; j < nodePts.length; j++) {
                if (nodePts[i].distanceTo(nodePts[j]) < 1.6) {
                    const geo = new THREE.BufferGeometry().setFromPoints([nodePts[i], nodePts[j]]);
                    g.add(new THREE.Line(geo, lineMat));
                }
            }
        }

        // central glowing core
        const core = new THREE.Mesh(
            new THREE.SphereGeometry(0.25, 20, 20),
            new THREE.MeshPhysicalMaterial({
                color: 0x333333, emissive: 0xaaaaaa, emissiveIntensity: 0.4,
                roughness: 0.05, metalness: 0.9, transparent: true, opacity: 0.8,
            })
        );
        g.add(core);

        g.visible = false;
        this.scene.add(g);
        this.objects.push(g);
    }

    /* ── Slide 3: DNA-like double helix ── */
    _buildSlide3() {
        const g = new THREE.Group();
        g.name = 'slide-2';

        const turns = 3, pointsPerTurn = 30, radius = 0.8, height = 4;
        const totalPts = turns * pointsPerTurn;

        for (let strand = 0; strand < 2; strand++) {
            const pts = [];
            for (let i = 0; i < totalPts; i++) {
                const t = i / totalPts;
                const angle = t * Math.PI * 2 * turns + strand * Math.PI;
                const x = Math.cos(angle) * radius;
                const y = t * height - height / 2;
                const z = Math.sin(angle) * radius;
                pts.push(new THREE.Vector3(x, y, z));

                // small sphere at each point
                if (i % 3 === 0) {
                    const dot = new THREE.Mesh(
                        new THREE.SphereGeometry(0.035, 6, 6),
                        new THREE.MeshBasicMaterial({ color: strand === 0 ? 0xbbbbbb : 0x777777 })
                    );
                    dot.position.set(x, y, z);
                    g.add(dot);
                }
            }
            // strand line
            const geo = new THREE.BufferGeometry().setFromPoints(pts);
            const mat = new THREE.LineBasicMaterial({
                color: strand === 0 ? 0xdddddd : 0x888888,
                transparent: true, opacity: 0.6
            });
            g.add(new THREE.Line(geo, mat));
        }

        // cross-rungs connecting the two strands
        for (let i = 0; i < totalPts; i += 5) {
            const t = i / totalPts;
            const a1 = t * Math.PI * 2 * turns;
            const a2 = a1 + Math.PI;
            const y = t * height - height / 2;
            const p1 = new THREE.Vector3(Math.cos(a1) * radius, y, Math.sin(a1) * radius);
            const p2 = new THREE.Vector3(Math.cos(a2) * radius, y, Math.sin(a2) * radius);
            const rGeo = new THREE.BufferGeometry().setFromPoints([p1, p2]);
            g.add(new THREE.Line(rGeo, new THREE.LineBasicMaterial({
                color: 0x555555, transparent: true, opacity: 0.3
            })));
        }

        g.visible = false;
        this.scene.add(g);
        this.objects.push(g);
    }

    /* ── Slide 4: Convergence sphere (expanding wireframes) ── */
    _buildSlide4() {
        const g = new THREE.Group();
        g.name = 'slide-3';

        // nested wireframe spheres
        for (let i = 0; i < 4; i++) {
            const r = 0.4 + i * 0.35;
            const sphere = new THREE.Mesh(
                new THREE.IcosahedronGeometry(r, i < 2 ? 2 : 1),
                new THREE.MeshBasicMaterial({
                    color: 0xdddddd,
                    wireframe: true,
                    transparent: true,
                    opacity: 0.12 + i * 0.08,
                })
            );
            sphere.userData.baseRadius = r;
            g.add(sphere);
        }

        // inner bright core
        const core = new THREE.Mesh(
            new THREE.SphereGeometry(0.3, 24, 24),
            new THREE.MeshPhysicalMaterial({
                color: 0x444444, emissive: 0xffffff, emissiveIntensity: 0.3,
                roughness: 0.0, metalness: 1.0, transparent: true, opacity: 0.85,
            })
        );
        g.add(core);

        // radiating lines
        for (let i = 0; i < 20; i++) {
            const dir = new THREE.Vector3(
                (Math.random() - 0.5), (Math.random() - 0.5), (Math.random() - 0.5)
            ).normalize();
            const pts = [
                dir.clone().multiplyScalar(0.35),
                dir.clone().multiplyScalar(1.2 + Math.random() * 0.8)
            ];
            const geo = new THREE.BufferGeometry().setFromPoints(pts);
            g.add(new THREE.Line(geo, new THREE.LineBasicMaterial({
                color: 0x999999, transparent: true, opacity: 0.25
            })));
        }

        g.visible = false;
        this.scene.add(g);
        this.objects.push(g);
    }

    /* ── Ambient particles ── */
    _buildParticles() {
        const count = 120;
        const pts = [];
        for (let i = 0; i < count; i++) {
            pts.push(
                (Math.random() - 0.5) * 10,
                (Math.random() - 0.5) * 8,
                (Math.random() - 0.5) * 6
            );
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
        const mat = new THREE.PointsMaterial({
            color: 0x888888, size: 0.035, transparent: true, opacity: 0.5
        });
        this.particles = new THREE.Points(geo, mat);
        this.scene.add(this.particles);
    }

    /* show only the group for slideIndex */
    _showGroup(idx) {
        this.objects.forEach((g, i) => { g.visible = (i === idx); });
        this.activeSlide = idx;
    }

    _resize() {
        const w = window.innerWidth, h = window.innerHeight;
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(w, h);
    }

    _loop() {
        requestAnimationFrame(() => this._loop());
        const t = this.clock.getElapsedTime();

        /* rotate active group */
        const active = this.objects[this.activeSlide];
        if (active) {
            active.rotation.y = t * 0.35;
            active.rotation.x = Math.sin(t * 0.6) * 0.15;
            // gentle float
            active.position.y = Math.sin(t * 0.8) * 0.08;
        }

        /* drift particles */
        if (this.particles) {
            this.particles.rotation.y = t * 0.06;
            this.particles.rotation.x = t * 0.03;
        }

        this.renderer.render(this.scene, this.camera);
    }

    dispose() {
        this.renderer.dispose();
    }
}

/* ═══════════════════════════════════════════════════════════
   SLIDE CONTROLLER — Manages slide transitions via GSAP
═══════════════════════════════════════════════════════════ */
class IntroSlideshow {
    constructor() {
        this.container = document.getElementById('intro-overlay');
        if (!this.container) return;

        this.slides = this.container.querySelectorAll('.intro-slide');
        this.progress = this.container.querySelector('.intro-progress-fill');
        this.dots = this.container.querySelectorAll('.intro-dot');
        this.current = 0;
        this.total = this.slides.length;
        this.threeScene = new IntroThreeScene('introCanvas');
        this.isSkipping = false;

        // Bind skip/next
        this.container.querySelector('#intro-skip')?.addEventListener('click', () => this._skip());
        this.container.querySelector('#intro-enter')?.addEventListener('click', () => this._skip());

        // Allow click/touch to advance
        this.container.addEventListener('click', (e) => {
            if (e.target.closest('#intro-skip') || e.target.closest('#intro-enter')) return;
            this._next();
        });

        // Keyboard
        document.addEventListener('keydown', (e) => {
            if (!this.container || this.container.classList.contains('hidden')) return;
            if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter') this._next();
            if (e.key === 'Escape') this._skip();
        });

        this._showSlide(0);
        this._startAutoAdvance();
    }

    _showSlide(idx) {
        if (idx >= this.total) { this._exit(); return; }

        const prev = this.slides[this.current];
        const next = this.slides[idx];

        // Update 3D scene
        this.threeScene._showGroup(idx);

        // Hide ALL slides first
        this.slides.forEach(s => {
            s.classList.remove('active');
            s.style.display = 'none';
            s.style.opacity = '0';
        });

        // Show ONLY the target slide
        next.style.display = 'flex';
        next.classList.add('active');

        // Animate in
        gsap.fromTo(next,
            { opacity: 0, y: 30 },
            { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out' }
        );

        // Stagger children
        const children = next.querySelectorAll('.intro-animate');
        gsap.fromTo(children,
            { opacity: 0, y: 20 },
            { opacity: 1, y: 0, duration: 0.5, stagger: 0.15, delay: 0.2, ease: 'power2.out' }
        );

        // Update dots
        this.dots.forEach((d, i) => {
            d.classList.toggle('active', i === idx);
        });

        // Progress bar
        gsap.to(this.progress, {
            width: ((idx + 1) / this.total * 100) + '%',
            duration: 0.6, ease: 'power2.out'
        });

        this.current = idx;
    }

    _next() {
        if (this.isSkipping) return;
        clearTimeout(this._autoTimer);
        this._showSlide(this.current + 1);
        this._startAutoAdvance();
    }

    _startAutoAdvance() {
        clearTimeout(this._autoTimer);
        this._autoTimer = setTimeout(() => {
            if (this.current < this.total - 1) {
                this._next();
            } else {
                // On last slide, wait then exit
                setTimeout(() => this._exit(), SLIDE_DURATION);
            }
        }, SLIDE_DURATION);
    }

    _skip() {
        if (this.isSkipping) return;
        this.isSkipping = true;
        clearTimeout(this._autoTimer);
        this._exit();
    }

    _exit() {
        clearTimeout(this._autoTimer);
        const overlay = this.container;

        gsap.to(overlay, {
            autoAlpha: 0,
            duration: 0.8,
            ease: 'power2.inOut',
            onComplete: () => {
                overlay.classList.add('hidden');
                overlay.style.display = 'none';
                this.threeScene.dispose();

                // Show home page elements
                const home = document.getElementById('page-home');
                if (home) home.classList.add('active');
                document.getElementById('bgCanvas')?.style.removeProperty('display');

                // Trigger home entrance animations
                if (typeof runEntranceAnimations === 'function') {
                    runEntranceAnimations();
                }
            }
        });
    }
}

/* ═══════════════════════════════════════════════════════════
   Boot
═══════════════════════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', () => {
    // Only run intro if it exists
    if (document.getElementById('intro-overlay')) {
        new IntroSlideshow();
    }
});
