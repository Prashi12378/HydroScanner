/**
 * cameraScanner.js
 * ─────────────────────────────────────────────────────
 * Manages the device camera via WebRTC getUserMedia and
 * runs continuous TensorFlow.js MobileNet classification
 * to detect Lettuce, Basil, and Spinach in real-time.
 * ─────────────────────────────────────────────────────
 */

'use strict';

/* ═══ Keyword Maps ─ map MobileNet labels → plant keys ════════════════ */
const PLANT_KEYWORDS = {
  lettuce: [
    'lettuce', 'cabbage', 'salad', 'romaine', 'butterhead', 'leaf vegetable',
    'pot herb', 'green', 'vegetable', 'head cabbage', 'cos', 'iceberg',
  ],
  basil: [
    'basil', 'herb', 'herbs', 'oregano', 'thyme', 'mint', 'sage',
    'parsley', 'cilantro', 'plant', 'potted plant', 'flowerpot',
  ],
  spinach: [
    'spinach', 'chard', 'kale', 'collard', 'greens', 'beet', 'dock',
    'Swiss chard', 'nettle', 'sorrel', 'foliage',
  ],
};

/* confidence threshold to consider a detection "valid" */
const MIN_CONFIDENCE = 0.08;

/* ════════════════════════════════════════════
   CameraScanner class
════════════════════════════════════════════ */
class CameraScanner {
  constructor ({ videoEl, canvasEl, onStatusChange, onResult }) {
    this.videoEl        = videoEl;
    this.canvasEl       = canvasEl;
    this.onStatusChange = onStatusChange || (() => {});
    this.onResult       = onResult       || (() => {});

    this.model     = null;
    this.stream    = null;
    this.loopId    = null;
    this.running   = false;
    this.ctx       = canvasEl.getContext('2d');
    this.frameSkip = 0;          // process every Nth frame
    this.SKIP      = 4;          // process 1 in 4 frames (~7–8 fps on mobile)
    this.lastKey   = null;       // last detected plant key
    this.sameCount = 0;          // consecutive same-result frames
    this.DEBOUNCE  = 3;          // frames before announcing a detection
  }

  /* ─────────────────────────────────────────
     1.  Load TF.js MobileNet model
  ───────────────────────────────────────── */
  async loadModel () {
    this.onStatusChange('loading', 'Loading AI model…');
    try {
      // MobileNet v2 via tf.js mobilenet package (loaded globally via CDN)
      this.model = await mobilenet.load({ version: 2, alpha: 1.0 });
      this.onStatusChange('idle', 'Model ready');
      return true;
    } catch (err) {
      console.error('[CameraScanner] Model load error:', err);
      this.onStatusChange('idle', 'Model load failed');
      return false;
    }
  }

  /* ─────────────────────────────────────────
     2.  Start camera
  ───────────────────────────────────────── */
  async startCamera () {
    this.onStatusChange('loading', 'Accessing camera…');
    const constraints = {
      video: {
        facingMode: { ideal: 'environment' },
        width:  { ideal: 1280 },
        height: { ideal: 720 },
        frameRate: { ideal: 30, max: 60 },
      },
      audio: false,
    };

    try {
      this.stream = await navigator.mediaDevices.getUserMedia(constraints);
      this.videoEl.srcObject = this.stream;
      await this.videoEl.play();
      this.onStatusChange('scanning', 'Scanning…');
      return true;
    } catch (err) {
      const msg = err.name === 'NotAllowedError'
        ? 'Camera permission denied'
        : 'Camera unavailable';
      this.onStatusChange('idle', msg);
      console.error('[CameraScanner] Camera error:', err);
      return false;
    }
  }

  /* ─────────────────────────────────────────
     3.  Classification loop
  ───────────────────────────────────────── */
  startLoop () {
    if (!this.model) { console.warn('[CameraScanner] Model not loaded'); return; }
    this.running = true;
    this.loop();
  }

  stopLoop () {
    this.running = false;
    if (this.loopId) cancelAnimationFrame(this.loopId);
  }

  loop () {
    if (!this.running) return;
    this.loopId = requestAnimationFrame(() => this.loop());

    /* frame skip */
    this.frameSkip++;
    if (this.frameSkip < this.SKIP) return;
    this.frameSkip = 0;

    if (this.videoEl.readyState < 2) return;

    /* capture frame → canvas */
    const { videoWidth: w, videoHeight: h } = this.videoEl;
    this.canvasEl.width  = w;
    this.canvasEl.height = h;
    this.ctx.drawImage(this.videoEl, 0, 0, w, h);

    /* classify */
    this.classify();
  }

  /* ─────────────────────────────────────────
     4.  Classify a single frame
  ───────────────────────────────────────── */
  async classify () {
    if (!this.model) return;

    let predictions;
    try {
      predictions = await this.model.classify(this.canvasEl, 5);
    } catch (e) {
      return;  // frame dropped, not catastrophic
    }

    /* Map predictions to plant keys */
    const scores = this._score(predictions);
    const winner = this._pickWinner(scores);

    if (!winner) {
      /* no confident detection */
      this.sameCount = 0;
      this.lastKey   = null;
      this.onResult({ detected: false });
      return;
    }

    /* debounce: require N consecutive same-plant frames */
    if (winner.key === this.lastKey) {
      this.sameCount++;
    } else {
      this.lastKey   = winner.key;
      this.sameCount = 1;
    }

    if (this.sameCount >= this.DEBOUNCE) {
      this.onStatusChange('detected', `Detected: ${winner.key}`);
      this.onResult({
        detected:    true,
        plantKey:    winner.key,
        confidence:  winner.score,
        predictions: predictions,
      });
    }
  }

  /* ─────────────────────────────────────────
     5.  Score helpers
  ───────────────────────────────────────── */
  _score (predictions) {
    const scores = { lettuce: 0, basil: 0, spinach: 0 };

    for (const pred of predictions) {
      const label = pred.className.toLowerCase();
      const prob  = pred.probability;

      for (const [plantKey, keywords] of Object.entries(PLANT_KEYWORDS)) {
        for (const kw of keywords) {
          if (label.includes(kw)) {
            scores[plantKey] += prob;
          }
        }
      }
    }
    return scores;
  }

  _pickWinner (scores) {
    let best = null;
    for (const [key, score] of Object.entries(scores)) {
      if (score > MIN_CONFIDENCE && (!best || score > best.score)) {
        best = { key, score };
      }
    }
    return best;
  }

  /* ─────────────────────────────────────────
     6.  Clean up
  ───────────────────────────────────────── */
  destroy () {
    this.stopLoop();
    if (this.stream) {
      this.stream.getTracks().forEach(t => t.stop());
    }
    this.videoEl.srcObject = null;
  }
}

/* export as global for use in script.js */
window.CameraScanner = CameraScanner;
