/*!
 * liquid-glass-web-component v0.3.0
 * Liquid Glass style native Web Components. Zero dependencies.
 * MIT (c) 2026 鈴木 — not affiliated with Apple Inc.
 *
 * v0.3.0 is displacement-first, blur-second. Frosted glass (glassmorphism)
 * scatters light: a big backdrop blur that fogs everything behind it.
 * Liquid glass bends light: the interior stays clear and sharp, and only
 * a bevel band at the rim refracts like a lens — straight lines behind
 * the edge visibly bend and compress, with a faint chromatic fringe.
 *
 * Usage:
 *   <script type="module" src="liquid-glass.js"></script>
 *   <liquid-glass>Clear inside, bent at the edge</liquid-glass>
 *   <liquid-glass-button>Tap me</liquid-glass-button>
 *   <liquid-glass-card>...</liquid-glass-card>
 *   <liquid-glass-nav>...</liquid-glass-nav>
 *
 * Attributes (all optional):
 *   radius      corner radius in px             (default per element)
 *   blur        backdrop blur in px             (default 0.25 — keep it low!)
 *   refraction  lensing strength 0-200          (default 72, Chromium only)
 *   bevel       width of the refracting rim, px (default auto)
 *   dispersion  chromatic fringe at the rim 0-1 (default .10)
 *   saturation  backdrop saturation %           (default 122)
 *   tint        CSS color for the glass tint    (default near-clear)
 *   highlight   specular highlight strength 0-1 (default .8)
 *   adaptive    "off" disables background-luminance adaptation
 *   interactive present = press deformation + illumination (buttons: on)
 */
let uid = 0;

const supportsRefraction = (() => {
  try {
    return CSS.supports('backdrop-filter', 'url(#x)') ||
           CSS.supports('-webkit-backdrop-filter', 'url(#x)');
  } catch { return false; }
})();

/**
 * Displacement map for a rounded-rect lens.
 *
 * The glass surface height follows a superellipse bevel profile: it rises
 * steeply at the rim and flattens toward the centre, like a droplet.
 * Refraction displacement is proportional to the surface slope, so it is
 * strongest exactly at the edge and exactly zero in the interior — the
 * middle stays optically clear, only the rim bends the background.
 *
 * R channel = x displacement, G channel = y displacement, 128 = neutral.
 * The sample point is pushed along the outward SDF normal, which makes
 * background features compress and curve around the rim.
 */
function displacementMap(w, h, radius, bevel) {
  const scale = Math.min(1, 320 / Math.max(w, h));
  const W = Math.max(8, Math.round(w * scale));
  const H = Math.max(8, Math.round(h * scale));
  const r = Math.min(radius * scale, W / 2, H / 2);
  const B = Math.max(3, Math.min(bevel * scale, Math.min(W, H) / 2));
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
  // Superellipse height profile h(t), t = depth into the bevel (0 at rim,
  // 1 where the surface becomes flat). Exponent 4 gives the squircle-like
  // profile: near-vertical at the rim, flat in the middle.
  const N = 4;
  const slope = (t) => {
    // dh/dt of h = (1 - (1-t)^N)^(1/N), normalised and soft-capped so the
    // rim is strong but finite.
    const u = 1 - t;
    const dh = Math.pow(u, N - 1) / Math.pow(Math.max(1 - Math.pow(u, N), 1e-6), (N - 1) / N);
    return dh / (1 + dh); // 0 in the flat interior -> ~1 at the rim
  };
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const dist = -sdRoundRect(x + 0.5, y + 0.5); // >0 inside
      let dx = 0, dy = 0;
      if (dist > 0 && dist < B) {
        const e = 1;
        const gx = sdRoundRect(x + e, y) - sdRoundRect(x - e, y);
        const gy = sdRoundRect(x, y + e) - sdRoundRect(x, y - e);
        const len = Math.hypot(gx, gy) || 1;
        const s = Math.pow(slope(dist / B), 1.8); // sharpen: rim bends, interior stays clear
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

/** Rough luminance of whatever is painted behind an element's centre.
 *  Approximation only: reads solid/gradient background colours of the
 *  elements underneath; photographs and canvases read as neutral. */
function backgroundLuminance(el) {
  const r = el.getBoundingClientRect();
  const stack = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  for (const node of stack) {
    if (node === el || el.contains(node) || node.contains(el)) continue;
    const cs = getComputedStyle(node);
    const m = (cs.backgroundColor + ' ' + cs.backgroundImage)
      .match(/rgba?\((\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,\s/]+([\d.]+))?\)/);
    if (!m) continue;
    const a = m[4] === undefined ? 1 : parseFloat(m[4]);
    if (a < 0.35) continue;
    const [R, G, B] = [+m[1], +m[2], +m[3]].map(v => {
      v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * R + 0.7152 * G + 0.0722 * B;
  }
  return null;
}

class LiquidGlassBase extends HTMLElement {
  static get observedAttributes() {
    return ['radius', 'blur', 'refraction', 'bevel', 'dispersion',
            'saturation', 'tint', 'highlight', 'adaptive'];
  }
  get defaults() {
    return { radius: 28, blur: 0.25, refraction: 72, bevel: 0,
             dispersion: 0.10, saturation: 122, highlight: 0.8 };
  }
  num(name) {
    const v = parseFloat(this.getAttribute(name));
    return Number.isFinite(v) ? v : this.defaults[name];
  }
  connectedCallback() {
    if (this._built) { this._apply(); this._observe(); return; }
    this._built = true;
    this._id = 'lg-' + (++uid);
    const root = this.attachShadow({ mode: 'open' });
    root.innerHTML = `
      <style>
        :host { display: inline-block; -webkit-tap-highlight-color: transparent;
          --lg-angle: 45deg; }
        .glass {
          position: relative; isolation: isolate; overflow: hidden;
          border-radius: var(--lg-radius);
          corner-shape: squircle; /* progressive: Chromium 139+ */
          background: var(--lg-tint);
          box-shadow:
            inset 0 0 0 1px rgba(255,255,255,calc(var(--lg-hl) * .18)),
            inset 0 1px 1px rgba(255,255,255,calc(var(--lg-hl) * .55)),
            inset 0 -1px 1px rgba(255,255,255,calc(var(--lg-hl) * .22)),
            inset 0 0 10px rgba(255,255,255,calc(var(--lg-hl) * .05)),
            0 10px 30px rgba(0,0,0,var(--lg-shadow,.18)),
            0 2px 8px rgba(0,0,0,calc(var(--lg-shadow,.18) * .6));
          transition: transform .5s cubic-bezier(.34,1.7,.4,1),
                      border-radius .5s cubic-bezier(.34,1.7,.4,1),
                      background .35s ease, box-shadow .35s ease;
          will-change: transform;
        }
        /* Directional specular rim: two highlights opposite each other
           (45deg / -135deg), rotating with the pointer. Fresnel-bright:
           the rim carries the light, the interior does not. */
        .glass::before {
          content: ""; position: absolute; inset: 0; z-index: 2; pointer-events: none;
          border-radius: inherit; corner-shape: inherit; padding: 1.4px;
          background: conic-gradient(from var(--lg-angle) at 50% 50%,
            rgba(255,255,255,calc(var(--lg-hl) * .95)) 0deg,
            rgba(255,255,255,calc(var(--lg-hl) * .10)) 55deg,
            rgba(255,255,255,0) 90deg,
            rgba(255,255,255,calc(var(--lg-hl) * .08)) 140deg,
            rgba(255,255,255,calc(var(--lg-hl) * .75)) 180deg,
            rgba(255,255,255,calc(var(--lg-hl) * .08)) 235deg,
            rgba(255,255,255,0) 270deg,
            rgba(255,255,255,calc(var(--lg-hl) * .12)) 320deg,
            rgba(255,255,255,calc(var(--lg-hl) * .95)) 360deg);
          -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
          -webkit-mask-composite: xor; mask-composite: exclude;
        }
        /* Pointer gloss + press illumination spreading from the fingertip */
        .glass::after {
          content: ""; position: absolute; inset: 0; z-index: 1; pointer-events: none;
          border-radius: inherit; corner-shape: inherit;
          background: radial-gradient(160px circle at var(--mx,30%) var(--my,20%),
            rgba(255,255,255,calc(var(--lg-hl) * .16)), rgba(255,255,255,0) 65%);
          mix-blend-mode: screen; opacity: .55;
        }
        .illumination {
          position: absolute; z-index: 1; pointer-events: none; border-radius: 50%;
          width: 60px; height: 60px; left: var(--px,50%); top: var(--py,50%);
          transform: translate(-50%,-50%) scale(.2); opacity: 0;
          background: radial-gradient(circle,
            rgba(255,255,255,.75), rgba(255,255,255,.25) 45%, rgba(255,255,255,0) 70%);
          mix-blend-mode: screen;
        }
        :host(.lg-pressed) .illumination {
          opacity: 1; transform: translate(-50%,-50%) scale(4.5);
          transition: transform .55s cubic-bezier(.2,.8,.3,1), opacity .2s ease;
        }
        .content { position: relative; z-index: 3; }
        :host([interactive]) .glass, :host(.lg-pressable) .glass { cursor: pointer; }
        :host(.lg-pressed) .glass {
          transform: scale(1.04, 1.07); /* liquid swell, not a shrink */
          border-radius: calc(var(--lg-radius) * 1.3);
          transition-duration: .18s;
        }
        /* Adaptive: over a dark backdrop the glass lightens its tint and
           deepens its shadow; over a bright one it goes clearer. */
        :host(.lg-on-dark) .glass { --lg-shadow: .38; }
        :host(.lg-on-light) .glass { --lg-shadow: .12; }
        @media (prefers-reduced-motion: reduce) {
          .glass, .illumination { transition: none; }
        }
        ${this.extraStyle || ''}
      </style>
      <div class="glass" part="glass">
        <div class="illumination"></div>
        <div class="content" part="content"><slot></slot></div>
      </div>`;
    this._glass = root.querySelector('.glass');
    // CRITICAL: the SVG filter must live INSIDE this shadow root.
    // backdrop-filter: url(#id) references do NOT cross the shadow
    // boundary — with the filter in the light DOM the url() silently
    // fails and only the blur() part applies, i.e. plain frosted glass
    // (v0.2.0 bug, confirmed by screenshot). Same-tree reference works
    // in desktop and Android Chromium.
    // Three displacement passes at slightly different scales, one per
    // colour channel, recombined — chromatic dispersion at the rim.
    this._svgHost = document.createElement('div');
    this._svgHost.setAttribute('aria-hidden', 'true');
    this._svgHost.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    const chan = (c, values) => `
      <feDisplacementMap in="SourceGraphic" in2="map" data-chan="${c}"
        xChannelSelector="R" yChannelSelector="G" result="d${c}"/>
      <feColorMatrix in="d${c}" type="matrix" values="${values}" result="c${c}"/>`;
    this._svgHost.innerHTML = `
      <svg width="0" height="0">
        <filter id="${this._id}" x="-20%" y="-20%" width="140%" height="140%"
                color-interpolation-filters="sRGB">
          <feImage result="map" x="0" y="0" preserveAspectRatio="none"/>
          ${chan('R', '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0')}
          ${chan('G', '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0')}
          ${chan('B', '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0')}
          <feComposite in="cR" in2="cG" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result="rg"/>
          <feComposite in="rg" in2="cB" operator="arithmetic" k1="0" k2="1" k3="1" k4="0"/>
        </filter>
      </svg>`;
    root.appendChild(this._svgHost);
    this._feImage = this._svgHost.querySelector('feImage');
    this._feDisps = [...this._svgHost.querySelectorAll('feDisplacementMap')];
    this._apply();
    this._bindPointer();
    this._observe();
  }
  disconnectedCallback() { this._ro?.disconnect(); this._mapKey = null; }
  attributeChangedCallback() { if (this._built) this._apply(); }
  _observe() {
    this._ro?.disconnect();
    let raf = 0;
    this._ro = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => { this._refract(); this._adapt(); });
    });
    this._ro.observe(this._glass);
  }
  _bevelPx(w, h) {
    const b = this.num('bevel');
    return b > 0 ? b : Math.min(28, Math.min(w, h) * 0.30);
  }
  _apply() {
    const radius = this.num('radius');
    this.style.setProperty('--lg-radius', radius + 'px');
    this.style.setProperty('--lg-hl', Math.min(1, Math.max(0, this.num('highlight'))));
    // Near-clear by default: tint is a whisper, not a fog.
    this.style.setProperty('--lg-tint', this.getAttribute('tint') || 'rgba(255,255,255,.03)');
    const blur = this.num('blur'), sat = this.num('saturation');
    const refr = this.num('refraction');
    const disp = Math.min(1, Math.max(0, this.num('dispersion')));
    const base = `blur(${blur}px) saturate(${sat}%) brightness(1.03)`;
    const filter = (supportsRefraction && refr > 0)
      ? `url(#${this._id}) ${base}` : base;
    this._glass.style.backdropFilter = filter;
    this._glass.style.webkitBackdropFilter = filter;
    // R bends most, B least: the spread is the rainbow fringe.
    const spread = 1 + disp * 0.07;
    const scales = { R: refr * spread, G: refr, B: refr / spread };
    for (const fe of this._feDisps) fe.setAttribute('scale', scales[fe.dataset.chan]);
    this._mapKey = null;
    this._refract();
    this._adapt();
  }
  _refract() {
    if (!supportsRefraction || this.num('refraction') <= 0) return;
    const { width: w, height: h } = this._glass.getBoundingClientRect();
    if (w < 4 || h < 4) return;
    const bevel = this._bevelPx(w, h);
    const key = `${Math.round(w)}x${Math.round(h)}x${this.num('radius')}x${Math.round(bevel)}`;
    if (key === this._mapKey) return;
    this._mapKey = key;
    const url = displacementMap(w, h, this.num('radius'), bevel);
    this._feImage.setAttribute('href', url);
    this._feImage.setAttribute('width', w);
    this._feImage.setAttribute('height', h);
  }
  _adapt() {
    if (this.getAttribute('adaptive') === 'off') return;
    requestAnimationFrame(() => {
      const lum = backgroundLuminance(this);
      if (lum === null) return;
      this.classList.toggle('lg-on-dark', lum < 0.18);
      this.classList.toggle('lg-on-light', lum >= 0.18);
      if (!this.hasAttribute('tint')) {
        this.style.setProperty('--lg-tint',
          lum < 0.18 ? 'rgba(255,255,255,.10)' : 'rgba(255,255,255,.03)');
      }
    });
  }
  _bindPointer() {
    const pressable = this.hasAttribute('interactive') || this.pressable;
    if (pressable) this.classList.add('lg-pressable');
    let adaptTick = 0;
    this.addEventListener('pointermove', (e) => {
      const r = this._glass.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
      this._glass.style.setProperty('--mx', px * 100 + '%');
      this._glass.style.setProperty('--my', py * 100 + '%');
      // Specular pair follows the pointer around the rim.
      const ang = Math.atan2(py - 0.5, px - 0.5) * 180 / Math.PI + 90;
      this.style.setProperty('--lg-angle', ang + 'deg');
      if (++adaptTick % 12 === 0) this._adapt();
    });
    if (!pressable) return;
    const on = (e) => {
      const r = this._glass.getBoundingClientRect();
      this._glass.style.setProperty('--px', ((e.clientX - r.left) / r.width * 100) + '%');
      this._glass.style.setProperty('--py', ((e.clientY - r.top) / r.height * 100) + '%');
      this.classList.add('lg-pressed');
    };
    const off = () => this.classList.remove('lg-pressed');
    this.addEventListener('pointerdown', on);
    addEventListener('pointerup', off);
    this.addEventListener('pointerleave', off);
    this.addEventListener('pointercancel', off);
  }
}

class LiquidGlass extends LiquidGlassBase {}
class LiquidGlassCard extends LiquidGlassBase {
  get defaults() { return { ...super.defaults, radius: 36, refraction: 82 }; }
  get extraStyle() { return `:host{display:block}.content{padding:22px}`; }
}
class LiquidGlassButton extends LiquidGlassBase {
  get defaults() { return { ...super.defaults, radius: 999, refraction: 56, highlight: 0.9 }; }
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
        setTimeout(() => this.classList.remove('lg-pressed'), 180);
        this.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      }
    });
  }
}
class LiquidGlassNav extends LiquidGlassBase {
  get defaults() { return { ...super.defaults, radius: 999, refraction: 62, highlight: 0.85 }; }
  get extraStyle() {
    return `:host{display:block}.content{display:flex;align-items:center;gap:6px;
            padding:8px 14px;flex-wrap:wrap}
            ::slotted(a){color:inherit;text-decoration:none;padding:8px 14px;
            border-radius:999px;font:500 15px/1 -apple-system,"PingFang SC",sans-serif}
            ::slotted(a:hover){background:rgba(255,255,255,.18)}`;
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
