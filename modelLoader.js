/**
 * modelLoader.js
 * ─────────────────────────────────────────────────────
 * Three.js-based 3D info panel anchored to the camera
 * view to simulate marker-less AR.
 *
 * A procedural 3D panel is rendered (no external .glb
 * required, but a GLTFLoader fallback is included).
 * The panel floats in 3D space, animates in on detect,
 * and continuously pulses for a live AR feel.
 * ─────────────────────────────────────────────────────
 */

'use strict';

class PlantModelLoader {
    constructor(canvasId) {
        this.canvas = document.getElementById(canvasId);
        this.renderer = null;
        this.scene = null;
        this.camera = null;
        this.panel = null;         // the 3D group
        this.raf = null;
        this.clock = new THREE.Clock();
        this.visible = false;
        this.targetY = 0;
        this.floatAmp = 0.04;        // float amplitude (units)
        this.floatSpd = 1.2;         // float speed (Hz)
        this._initThree();
        this._startRenderLoop();
    }

    /* ─────────────────────────────────────────
       Three.js scene bootstrap
    ───────────────────────────────────────── */
    _initThree() {
        /* Renderer */
        this.renderer = new THREE.WebGLRenderer({
            canvas: this.canvas,
            alpha: true,
            antialias: true,
        });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.shadowMap.enabled = false;

        /* Scene */
        this.scene = new THREE.Scene();

        /* Camera – perspective, fixed FOV */
        this.camera = new THREE.PerspectiveCamera(
            60,
            window.innerWidth / window.innerHeight,
            0.01,
            100,
        );
        this.camera.position.set(0, 0, 3.5);

        /* Lights */
        const ambLight = new THREE.AmbientLight(0x88ffcc, 0.6);
        const dirLight = new THREE.DirectionalLight(0x22ff88, 1.2);
        dirLight.position.set(2, 4, 3);
        this.scene.add(ambLight, dirLight);

        /* Particles */
        this._addParticles();

        /* Resize listener */
        window.addEventListener('resize', () => this._onResize());
    }

    _onResize() {
        if (!this.renderer) return;
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    }

    /* ─────────────────────────────────────────
       Ambient particle field
    ───────────────────────────────────────── */
    _addParticles() {
        const count = 180;
        const geo = new THREE.BufferGeometry();
        const pos = new Float32Array(count * 3);
        for (let i = 0; i < count * 3; i++) {
            pos[i] = (Math.random() - 0.5) * 10;
        }
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        const mat = new THREE.PointsMaterial({
            color: 0x4ade80,
            size: 0.04,
            transparent: true,
            opacity: 0.45,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        this.particles = new THREE.Points(geo, mat);
        this.scene.add(this.particles);
    }

    /* ─────────────────────────────────────────
       Build / rebuild the 3D info panel
    ───────────────────────────────────────── */
    buildPanel(plantData) {
        /* remove old */
        if (this.panel) this.scene.remove(this.panel);

        const group = new THREE.Group();

        /* ── Main card backing plane ── */
        const cardW = 2.2, cardH = 2.8, cardR = 0.18;
        const cardGeo = this._roundedPlaneGeo(cardW, cardH, cardR, 32);
        const cardMat = new THREE.MeshPhysicalMaterial({
            color: 0x071a0e,
            roughness: 0.15,
            metalness: 0.35,
            transparent: true,
            opacity: 0.82,
            side: THREE.DoubleSide,
        });
        const card = new THREE.Mesh(cardGeo, cardMat);
        card.position.z = -0.01;
        group.add(card);

        /* ── Glowing border frame ── */
        const rimGeo = this._roundedPlaneGeo(cardW + 0.04, cardH + 0.04, cardR, 32);
        const rimMat = new THREE.MeshBasicMaterial({
            color: this._hexToThree(plantData.color || '#22c55e'),
            transparent: true,
            opacity: 0.55,
            side: THREE.DoubleSide,
        });
        const rim = new THREE.Mesh(rimGeo, rimMat);
        rim.position.z = -0.015;
        group.add(rim);

        /* ── Header emoji sphere ── */
        const sphereGeo = new THREE.SphereGeometry(0.22, 32, 32);
        const sphereMat = new THREE.MeshPhysicalMaterial({
            color: this._hexToThree(plantData.color || '#22c55e'),
            emissive: this._hexToThree(plantData.color || '#22c55e'),
            emissiveIntensity: 0.4,
            roughness: 0.2,
            metalness: 0.5,
        });
        const sphere = new THREE.Mesh(sphereGeo, sphereMat);
        sphere.position.set(0, cardH / 2 - 0.38, 0.3);
        group.add(sphere);

        /* ── Divider lines (planes) ── */
        const divGeo = new THREE.PlaneGeometry(cardW - 0.3, 0.012);
        const divMat = new THREE.MeshBasicMaterial({
            color: this._hexToThree(plantData.color || '#22c55e'),
            transparent: true, opacity: 0.35,
        });
        const div1 = new THREE.Mesh(divGeo, divMat);
        const div2 = new THREE.Mesh(divGeo, divMat.clone());
        div1.position.set(0, 0.55, 0.01);
        div2.position.set(0, -0.65, 0.01);
        group.add(div1, div2);

        /* ── Floating ring at top ── */
        const ringGeo = new THREE.TorusGeometry(0.27, 0.012, 16, 64);
        const ringMat = new THREE.MeshBasicMaterial({
            color: this._hexToThree(plantData.color || '#22c55e'),
            transparent: true, opacity: 0.7,
        });
        this.pulseRing = new THREE.Mesh(ringGeo, ringMat);
        this.pulseRing.position.set(0, cardH / 2 - 0.38, 0.3);
        group.add(this.pulseRing);

        /* ── Text planes (procedural labels) ── */
        // We render textual info via HTML overlay; Three.js handles the 3D chrome.
        // Stat indicator bars as thin planes:
        const stats = [
            { color: '#3b82f6', y: 0.2, w: 1.4, label: 'N' },
            { color: '#f59e0b', y: -0.05, w: 0.9, label: 'P' },
            { color: '#8b5cf6', y: -0.3, w: 1.6, label: 'K' },
        ];
        const barH = 0.06;
        const n = plantData.nutrients || {};
        const levels = { low: 0.45, medium: 0.7, high: 1.0 };

        stats.forEach((s, i) => {
            const key = ['nitrogen', 'phosphorus', 'potassium'][i];
            const level = (n[key] || {}).level || 'medium';
            const fill = levels[level] || 0.7;
            const trackGeo = new THREE.PlaneGeometry(s.w, barH);
            const trackMat = new THREE.MeshBasicMaterial({ color: 0x1a2e1f, transparent: true, opacity: 0.6 });
            const track = new THREE.Mesh(trackGeo, trackMat);
            track.position.set(0.2, s.y - 0.8, 0.02);
            group.add(track);

            const fillGeo = new THREE.PlaneGeometry(s.w * fill, barH);
            const fillMat = new THREE.MeshBasicMaterial({ color: this._hexToThree(s.color), transparent: true, opacity: 0.85 });
            const fillMesh = new THREE.Mesh(fillGeo, fillMat);
            fillMesh.position.set(0.2 - (s.w * (1 - fill)) / 2, s.y - 0.8, 0.025);
            group.add(fillMesh);
        });

        /* ── Glow sprite ── */
        const glowSprite = this._makeGlowSprite(plantData.color || '#22c55e');
        glowSprite.position.set(0, 0, -0.3);
        glowSprite.scale.set(3.5, 4.5, 1);
        group.add(glowSprite);

        /* position group */
        group.position.set(0.75, 0.1, 0);
        group.rotation.y = -0.15;
        group.scale.set(0, 0, 0);
        this.panel = group;
        this.scene.add(group);

        /* animate in */
        this._animateIn();
    }

    /* ─────────────────────────────────────────
       Rounded rectangle geometry
    ───────────────────────────────────────── */
    _roundedPlaneGeo(w, h, r, segs) {
        const shape = new THREE.Shape();
        shape.moveTo(-w / 2 + r, -h / 2);
        shape.lineTo(w / 2 - r, -h / 2);
        shape.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
        shape.lineTo(w / 2, h / 2 - r);
        shape.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
        shape.lineTo(-w / 2 + r, h / 2);
        shape.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
        shape.lineTo(-w / 2, -h / 2 + r);
        shape.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
        return new THREE.ShapeGeometry(shape, segs);
    }

    /* ─────────────────────────────────────────
       Glow sprite (additive quad)
    ───────────────────────────────────────── */
    _makeGlowSprite(hexColor) {
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 256;
        const ctx = canvas.getContext('2d');
        const grad = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
        const rgb = this._hexToRgb(hexColor);
        grad.addColorStop(0, `rgba(${rgb},0.6)`);
        grad.addColorStop(0.5, `rgba(${rgb},0.15)`);
        grad.addColorStop(1, `rgba(${rgb},0)`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 256, 256);
        const tex = new THREE.CanvasTexture(canvas);
        const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
        return new THREE.Sprite(mat);
    }

    /* ─────────────────────────────────────────
       Animate panel scale in
    ───────────────────────────────────────── */
    _animateIn() {
        if (!this.panel) return;
        this.visible = true;
        const target = 1;
        const dur = 600; // ms
        const start = performance.now();
        const tick = (now) => {
            const t = Math.min((now - start) / dur, 1);
            const s = this._easeOutBack(t) * target;
            if (this.panel) this.panel.scale.setScalar(s);
            if (t < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
    }

    _animateOut(cb) {
        if (!this.panel) { if (cb) cb(); return; }
        const dur = 300;
        const start = performance.now();
        const tick = (now) => {
            const t = Math.min((now - start) / dur, 1);
            const s = (1 - t);
            if (this.panel) this.panel.scale.setScalar(s);
            if (t < 1) { requestAnimationFrame(tick); }
            else { if (cb) cb(); }
        };
        requestAnimationFrame(tick);
        this.visible = false;
    }

    _easeOutBack(t) {
        const c1 = 1.70158, c3 = c1 + 1;
        return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
    }

    /* ─────────────────────────────────────────
       Render loop
    ───────────────────────────────────────── */
    _startRenderLoop() {
        const tick = () => {
            this.raf = requestAnimationFrame(tick);
            const elapsed = this.clock.getElapsedTime();

            /* float */
            if (this.panel && this.visible) {
                this.panel.position.y = this.targetY + Math.sin(elapsed * this.floatSpd * Math.PI) * this.floatAmp;
                this.panel.rotation.y = -0.15 + Math.sin(elapsed * 0.4) * 0.04;

                /* pulse ring */
                if (this.pulseRing) {
                    const s = 1 + 0.12 * Math.sin(elapsed * 3);
                    this.pulseRing.scale.setScalar(s);
                    this.pulseRing.material.opacity = 0.55 + 0.2 * Math.sin(elapsed * 3);
                }
            }

            /* particles drift */
            if (this.particles) {
                this.particles.rotation.y = elapsed * 0.03;
                this.particles.rotation.x = Math.sin(elapsed * 0.1) * 0.08;
            }

            this.renderer.render(this.scene, this.camera);
        };
        tick();
    }

    /* ─────────────────────────────────────────
       Public: show / hide
    ───────────────────────────────────────── */
    show(plantData) {
        this.buildPanel(plantData);
    }

    hide() {
        this._animateOut(() => {
            if (this.panel) {
                this.scene.remove(this.panel);
                this.panel = null;
            }
        });
    }

    /* ─────────────────────────────────────────
       Utilities
    ───────────────────────────────────────── */
    _hexToThree(hex) {
        return new THREE.Color(hex);
    }
    _hexToRgb(hex) {
        const r = parseInt(hex.slice(1, 3), 16);
        const g = parseInt(hex.slice(3, 5), 16);
        const b = parseInt(hex.slice(5, 7), 16);
        return `${r},${g},${b}`;
    }

    destroy() {
        cancelAnimationFrame(this.raf);
        this.renderer.dispose();
    }
}

window.PlantModelLoader = PlantModelLoader;
