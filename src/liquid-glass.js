/*!
 * liquid-glass-web-component v0.1.0
 * Liquid Glass style native Web Components. Zero dependencies.
 * MIT (c) 2026 鈴木 — not affiliated with Apple Inc.
 *
 * Usage:
 *   <script type="module" src="liquid-glass.js"></script>
 *   <liquid-glass radius="28" blur="14" refraction="60">Hello</liquid-glass>
 *   <liquid-glass-button>Tap me</liquid-glass-button>
 *   <liquid-glass-card>...</liquid-glass-card>
 *   <liquid-glass-nav>...</liquid-glass-nav>
 *
 * Attributes (all optional):
 *   radius     corner radius in px            (default per element)
 *   blur       backdrop blur in px             (default 14)
 *   refraction edge refraction strength 0-120  (default 55, Chromium only)
 *   saturation backdrop saturation %           (default 180)
 *   tint       CSS color for the glass tint     (default rgba(255,255,255,.14))
 *   highlight  edge highlight strength 0-1     (default .7)
 *   interactive  present = press deformation + pointer gloss (buttons: on)
 */
let uid = 0;

const supportsRefraction = (() => {
  try {
    return CSS.supports('backdrop-filter', 'url(#x)') ||
           CSS.supports('-webkit-backdrop-filter', 'url(#x)');
  } catch { return false; }
})();

/** Build an edge-refraction displacement map for a rounded rect.
 *  R channel = x displacement, G channel = y displacement, 128 = neutral.
 *  Displacement pushes sample points outward near the rim, which is what
 *  makes the background appear to bend around the edge of the glass. */
function displacementMap(w, h, radius, depth) {
  const scale = Math.min(1, 220 / Math.max(w, h));
  const W = Math.max(8, Math.round(w * scale));
  const H = Math.max(8, Math.round(h * scale));
  const r = Math.min(radius * scale, W / 2, H / 2);
  const d = Math.max(2, depth * scale);
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(W, H);
  const sdRoundRect = (x, y) => {
    const qx = Math.abs(x - W / 2) - (W / 2 - r);
    const qy = Math.abs(y - H / 2) - (H / 2 - r);
    const ax = Math.max(qx, 0), ay = Math.max(qy, 0);
    return Math.hypot(ax, ay) + Math.min(Math.max(qx, qy), 0) - r;
  };
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const dist = -sdRoundRect(x + 0.5, y + 0.5); // >0 inside
      let dx = 0, dy = 0;
      if (dist > 0 && dist < d) {
        // gradient of the SDF = outward normal; strength peaks at rim
        const e = 1;
        const gx = sdRoundRect(x + e, y) - sdRoundRect(x - e, y);
        const gy = sdRoundRect(x, y + e) - sdRoundRect(x, y - e);
        const len = Math.hypot(gx, gy) || 1;
        const t = 1 - dist / d;
        const s = Math.pow(t, 1.6);
        dx = (gx / len) * s;
        dy = (gy / len) * s;
      }
      img.data[i]     = Math.round(128 + dx * 127);
      img.data[i + 1] = Math.round(128 + dy * 127);
      img.data[i + 2] = 128;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return cv.toDataURL();
}

class LiquidGlassBase extends HTMLElement {
  static get observedAttributes() {
    return ['radius', 'blur', 'refraction', 'saturation', 'tint', 'highlight'];
  }
  get defaults() { return { radius: 28, blur: 14, refraction: 55, saturation: 180, highlight: 0.7 }; }
  num(name) {
    const v = parseFloat(this.getAttribute(name));
    return Number.isFinite(v) ? v : this.defaults[name];
  }
  connectedCallback() {
    if (this._built) {
      if (this._svgHost && !this._svgHost.isConnected) document.body.appendChild(this._svgHost);
      this._apply(); this._observe(); return;
    }
    this._built = true;
    this._id = 'lg-' + (++uid);
    const root = this.attachShadow({ mode: 'open' });
    root.innerHTML = `
      <style>
        :host { display: inline-block; -webkit-tap-highlight-color: transparent; }
        .glass {
          position: relative; isolation: isolate; overflow: hidden;
          border-radius: var(--lg-radius);
          background: var(--lg-tint);
          box-shadow:
            inset 0 1px 0 rgba(255,255,255,calc(var(--lg-hl) * .85)),
            inset 0 -1px 0 rgba(255,255,255,calc(var(--lg-hl) * .35)),
            inset 1px 0 0 rgba(255,255,255,calc(var(--lg-hl) * .28)),
            inset -1px 0 0 rgba(255,255,255,calc(var(--lg-hl) * .28)),
            inset 0 0 22px rgba(255,255,255,calc(var(--lg-hl) * .18)),
            0 12px 34px rgba(0,0,0,.20);
          transition: transform .45s cubic-bezier(.34,1.8,.4,1),
                      border-radius .45s cubic-bezier(.34,1.8,.4,1);
          will-change: transform;
        }
        .glass::before { /* specular sheen following the pointer */
          content: ""; position: absolute; inset: 0; z-index: 1; pointer-events: none;
          border-radius: inherit;
          background: radial-gradient(220px circle at var(--mx,30%) var(--my,20%),
            rgba(255,255,255,calc(var(--lg-hl) * .5)), rgba(255,255,255,0) 62%);
          mix-blend-mode: screen;
        }
        .glass::after { /* bright rim */
          content: ""; position: absolute; inset: 0; z-index: 2; pointer-events: none;
          border-radius: inherit; padding: 1.2px;
          background: linear-gradient(155deg,
            rgba(255,255,255,calc(var(--lg-hl) * .95)),
            rgba(255,255,255,calc(var(--lg-hl) * .12)) 32%,
            rgba(255,255,255,calc(var(--lg-hl) * .05)) 68%,
            rgba(255,255,255,calc(var(--lg-hl) * .65)));
          -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
          -webkit-mask-composite: xor; mask-composite: exclude;
        }
        .content { position: relative; z-index: 3; }
        :host([interactive]) .glass, :host(.lg-pressable) .glass { cursor: pointer; }
        :host(.lg-pressed) .glass {
          transform: scale(.955, .925);
          border-radius: calc(var(--lg-radius) * 1.45);
          transition-duration: .16s;
        }
        @media (prefers-reduced-motion: reduce) {
          .glass { transition: none; }
        }
        ${this.extraStyle || ''}
      </style>
      <div class="glass" part="glass"><div class="content" part="content"><slot></slot></div></div>`;
    this._glass = root.querySelector('.glass');
    // The SVG filter lives in the light DOM: backdrop-filter url(#id)
    // references resolve reliably there in Chromium.
    this._svgHost = document.createElement('div');
    this._svgHost.setAttribute('aria-hidden', 'true');
    this._svgHost.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    this._svgHost.innerHTML = `
      <svg width="0" height="0">
        <filter id="${this._id}" x="0%" y="0%" width="100%" height="100%" color-interpolation-filters="sRGB">
          <feImage result="map" preserveAspectRatio="none"/>
          <feDisplacementMap in="SourceGraphic" in2="map" xChannelSelector="R" yChannelSelector="G"/>
        </filter>
      </svg>`;
    document.body.appendChild(this._svgHost);
    this._feImage = this._svgHost.querySelector('feImage');
    this._feDisp = this._svgHost.querySelector('feDisplacementMap');
    this._apply();
    this._bindPointer();
    this._observe();
  }
  disconnectedCallback() { this._ro?.disconnect(); this._svgHost?.remove(); this._mapKey = null; }
  attributeChangedCallback() { if (this._built) this._apply(); }
  _observe() {
    this._ro?.disconnect();
    let raf = 0;
    this._ro = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => this._refract());
    });
    this._ro.observe(this._glass);
  }
  _apply() {
    const radius = this.num('radius');
    this.style.setProperty('--lg-radius', radius + 'px');
    this.style.setProperty('--lg-hl', Math.min(1, Math.max(0, this.num('highlight'))));
    this.style.setProperty('--lg-tint', this.getAttribute('tint') || 'rgba(255,255,255,.14)');
    const blur = this.num('blur'), sat = this.num('saturation');
    const refr = this.num('refraction');
    const base = `blur(${blur}px) saturate(${sat}%) brightness(1.06)`;
    const filter = (supportsRefraction && refr > 0)
      ? `url(#${this._id}) ${base}` : base;
    this._glass.style.backdropFilter = filter;
    this._glass.style.webkitBackdropFilter = filter;
    this._feDisp.setAttribute('scale', refr);
    this._refract();
  }
  _refract() {
    if (!supportsRefraction || this.num('refraction') <= 0) return;
    const { width: w, height: h } = this._glass.getBoundingClientRect();
    if (w < 4 || h < 4) return;
    const key = `${Math.round(w)}x${Math.round(h)}x${this.num('radius')}`;
    if (key === this._mapKey) return;
    this._mapKey = key;
    const url = displacementMap(w, h, this.num('radius'), Math.min(w, h) * 0.42);
    this._feImage.setAttribute('href', url);
    this._feImage.setAttribute('width', w);
    this._feImage.setAttribute('height', h);
  }
  _bindPointer() {
    const pressable = this.hasAttribute('interactive') || this.pressable;
    if (pressable) this.classList.add('lg-pressable');
    this.addEventListener('pointermove', (e) => {
      const r = this._glass.getBoundingClientRect();
      this._glass.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100) + '%');
      this._glass.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100) + '%');
    });
    if (!pressable) return;
    const on = () => this.classList.add('lg-pressed');
    const off = () => this.classList.remove('lg-pressed');
    this.addEventListener('pointerdown', on);
    addEventListener('pointerup', off);
    this.addEventListener('pointerleave', off);
    this.addEventListener('pointercancel', off);
  }
}

class LiquidGlass extends LiquidGlassBase {}
class LiquidGlassCard extends LiquidGlassBase {
  get defaults() { return { radius: 34, blur: 16, refraction: 65, saturation: 185, highlight: 0.75 }; }
  get extraStyle() { return `:host{display:block}.content{padding:22px}`; }
}
class LiquidGlassButton extends LiquidGlassBase {
  get defaults() { return { radius: 999, blur: 10, refraction: 42, saturation: 190, highlight: 0.85 }; }
  get pressable() { return true; }
  get extraStyle() {
    return `:host{font:600 16px/1 -apple-system,"PingFang SC",sans-serif;color:inherit}
            .content{padding:15px 30px;text-align:center;user-select:none}`;
  }
  connectedCallback() {
    super.connectedCallback();
    if (!this.hasAttribute('role')) this.setAttribute('role', 'button');
    if (!this.hasAttribute('tabindex')) this.setAttribute('tabindex', '0');
    this.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        this.classList.add('lg-pressed');
        setTimeout(() => this.classList.remove('lg-pressed'), 160);
        this.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      }
    });
  }
}
class LiquidGlassNav extends LiquidGlassBase {
  get defaults() { return { radius: 999, blur: 16, refraction: 50, saturation: 185, highlight: 0.8 }; }
  get extraStyle() {
    return `:host{display:block}.content{display:flex;align-items:center;gap:6px;
            padding:8px 14px;flex-wrap:wrap}
            ::slotted(a){color:inherit;text-decoration:none;padding:8px 14px;
            border-radius:999px;font:500 15px/1 -apple-system,"PingFang SC",sans-serif}
            ::slotted(a:hover){background:rgba(255,255,255,.22)}`;
  }
}

for (const [name, cls] of [
  ['liquid-glass', LiquidGlass],
  ['liquid-glass-card', LiquidGlassCard],
  ['liquid-glass-button', LiquidGlassButton],
  ['liquid-glass-nav', LiquidGlassNav],
]) {
  if (!customElements.get(name)) customElements.define(name, cls);
}

export { LiquidGlass, LiquidGlassCard, LiquidGlassButton, LiquidGlassNav, supportsRefraction };
