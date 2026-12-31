/*!
 * liquid-glass-web-component v0.4.0
 * Liquid Glass style native Web Components. Zero dependencies.
 * MIT (c) 2026 鈴木 — not affiliated with Apple Inc.
 *
 * v0.4.0 is displacement-first, blur-second. Frosted glass (glassmorphism)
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
 *   <liquid-glass-tab-bar><lg-tab icon="house" label="Home" selected></lg-tab>...</liquid-glass-tab-bar>
 *   <liquid-glass-toolbar><lg-tool icon="trash"></lg-tool>...</liquid-glass-toolbar>
 *   <liquid-glass-icon-button icon="search"></liquid-glass-icon-button>
 *   <liquid-glass-slider value="60"></liquid-glass-slider>
 *   <liquid-glass-switch checked></liquid-glass-switch>
 *   <liquid-glass-menu><lg-menu-item icon="share" label="Share"></lg-menu-item></liquid-glass-menu>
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
 *   appearance  "clear" (default) or "tinted" — tinted is more opaque,
 *               like the iOS 26.1 tinted appearance for legibility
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
            'saturation', 'tint', 'highlight', 'adaptive', 'appearance'];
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
          corner-shape: var(--lg-corner, squircle); /* pill/circle must stay round */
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
    this.style.setProperty('--lg-corner', radius >= 200 ? 'round' : 'squircle');
    this.style.setProperty('--lg-hl', Math.min(1, Math.max(0, this.num('highlight'))));
    // Near-clear by default: tint is a whisper, not a fog.
    const tinted = this.getAttribute('appearance') === 'tinted';
    this.classList.toggle('lg-tinted', tinted);
    this.style.setProperty('--lg-tint', this.getAttribute('tint') ||
      (tinted ? 'rgba(248,248,252,.55)' : 'rgba(255,255,255,.03)'));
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
      if (!this.hasAttribute('tint') && this.getAttribute('appearance') !== 'tinted') {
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

/* ---- iOS 26 shaped controls -------------------------------------------
 * Floating pill tab bar, grouped toolbar capsule, round icon button,
 * glass-thumb slider / switch, and a glass menu sheet. Icons are simple
 * hand-drawn stroke SVGs (no Apple assets, no SF Symbols). */
const ICONS = {
  house: '<path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
  music: '<path d="M9 18V6l10-2v11"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="15" r="2.5"/>',
  photo: '<rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="8.5" cy="10" r="1.6"/><path d="M21 16l-5-5-9 9"/>',
  person: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 5-5.5 8-5.5s6.5 1.5 8 5.5"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13M10 11v6M14 11v6"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 3h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  share: '<path d="M12 3v12M8 6l4-4 4 4M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.8-3.8"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="M4 12.5l5 5L20 6.5"/>',
  bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 3h-15zM10 21a2.2 2.2 0 0 0 4 0"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/>',
  heart: '<path d="M12 20.5C6 16.5 3 13.3 3 9.6A4.6 4.6 0 0 1 12 6a4.6 4.6 0 0 1 9 3.6c0 3.7-3 6.9-9 10.9z"/>',
  star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>',
  message: '<path d="M21 12a8 8 0 0 1-8 8H4l2-3a8 8 0 1 1 15-5z"/>',
  chevron: '<path d="M9 5l7 7-7 7"/>',
  sliders: '<path d="M5 7h9M18 7h1M5 12h3M12 12h7M5 17h11M20 17h-1"/><circle cx="16" cy="7" r="2.2"/><circle cx="10" cy="12" r="2.2"/><circle cx="18" cy="17" r="2.2"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
};
const icon = (name, size = 24) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none"
     stroke="currentColor" stroke-width="1.8" stroke-linecap="round"
     stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.star}</svg>`;

class LiquidGlassTabBar extends LiquidGlassBase {
  get defaults() { return { ...super.defaults, radius: 999, refraction: 66, highlight: 0.9 }; }
  get extraStyle() {
    return `:host{display:block}
      .content{position:relative;display:flex;padding:5px;gap:2px}
      .indicator{position:absolute;top:5px;bottom:5px;border-radius:999px;
        background:rgba(255,255,255,.28);
        box-shadow:inset 0 1px 1px rgba(255,255,255,.8),
          inset 0 -1px 1px rgba(255,255,255,.35),0 4px 14px rgba(0,0,0,.14);
        transition:left .55s cubic-bezier(.34,1.45,.4,1),width .55s cubic-bezier(.34,1.45,.4,1)}
      :host(.lg-tinted) .indicator{background:rgba(255,255,255,.75)}
      .tab{position:relative;z-index:1;flex:1;border:0;background:none;cursor:pointer;
        display:flex;flex-direction:column;align-items:center;gap:2px;padding:6px 4px 5px;
        color:inherit;opacity:.62;font:500 10.5px/1.15 -apple-system,"PingFang SC",sans-serif;
        -webkit-tap-highlight-color:transparent;transition:opacity .25s,transform .35s cubic-bezier(.34,1.7,.4,1)}
      .tab svg{transition:transform .35s cubic-bezier(.34,1.7,.4,1)}
      .tab[aria-selected="true"]{opacity:1;font-weight:650}
      .tab:active{transform:scale(.92)} .tab:active svg{transform:scale(1.18)}`;
  }
  connectedCallback() {
    super.connectedCallback();
    if (this._tabsBuilt) return; this._tabsBuilt = true;
    const items = [...this.children].map(el => ({
      icon: el.getAttribute('icon') || 'star',
      label: el.getAttribute('label') || el.textContent.trim(),
      value: el.getAttribute('value') || el.getAttribute('label') || '',
      selected: el.hasAttribute('selected'),
    }));
    const content = this.shadowRoot.querySelector('.content');
    content.innerHTML = '<div class="indicator"></div>' + items.map((it, i) =>
      `<button class="tab" role="tab" data-i="${i}" aria-selected="${it.selected}">
         ${icon(it.icon, 25)}<span>${it.label}</span></button>`).join('');
    this._indicator = content.querySelector('.indicator');
    this._tabs = [...content.querySelectorAll('.tab')];
    if (!items.some(i => i.selected) && this._tabs[0])
      this._tabs[0].setAttribute('aria-selected', 'true');
    this._tabs.forEach((btn, i) => btn.addEventListener('click', () => {
      this._tabs.forEach(b => b.setAttribute('aria-selected', 'false'));
      btn.setAttribute('aria-selected', 'true');
      this._moveIndicator();
      this.dispatchEvent(new CustomEvent('change', {
        bubbles: true, detail: { index: i, value: items[i].value } }));
    }));
    requestAnimationFrame(() => this._moveIndicator());
    new ResizeObserver(() => this._moveIndicator()).observe(content);
  }
  _moveIndicator() {
    const sel = this._tabs?.find(b => b.getAttribute('aria-selected') === 'true');
    if (!sel || !this._indicator) return;
    this._indicator.style.left = sel.offsetLeft + 'px';
    this._indicator.style.width = sel.offsetWidth + 'px';
  }
}

class LiquidGlassToolbar extends LiquidGlassBase {
  get defaults() { return { ...super.defaults, radius: 999, refraction: 60, highlight: 0.9 }; }
  get extraStyle() {
    return `:host{display:inline-block}
      .content{display:flex;align-items:center;padding:5px 8px;gap:2px}
      .tool{border:0;background:none;cursor:pointer;color:inherit;width:44px;height:40px;
        display:grid;place-items:center;border-radius:999px;position:relative;
        -webkit-tap-highlight-color:transparent;
        transition:background .2s,transform .35s cubic-bezier(.34,1.7,.4,1)}
      .tool:hover{background:rgba(255,255,255,.22)}
      .tool:active{transform:scale(1.22);background:rgba(255,255,255,.35)}
      .tool.danger{color:#ff3b30}
      .sep{width:1px;height:22px;background:currentColor;opacity:.18;margin:0 4px}`;
  }
  connectedCallback() {
    super.connectedCallback();
    if (this._toolsBuilt) return; this._toolsBuilt = true;
    const items = [...this.children].map(el => ({
      icon: el.getAttribute('icon'), label: el.getAttribute('label') || '',
      danger: el.hasAttribute('danger'), sep: el.hasAttribute('separator'),
    }));
    const content = this.shadowRoot.querySelector('.content');
    content.innerHTML = items.map(it => it.sep || !it.icon
      ? '<div class="sep"></div>'
      : `<button class="tool${it.danger ? ' danger' : ''}" data-label="${it.label}"
           aria-label="${it.label}">${icon(it.icon, 23)}</button>`).join('');
    content.querySelectorAll('.tool').forEach(btn =>
      btn.addEventListener('click', () => this.dispatchEvent(new CustomEvent('tool', {
        bubbles: true, detail: { label: btn.dataset.label } }))));
  }
}

class LiquidGlassIconButton extends LiquidGlassBase {
  get defaults() { return { ...super.defaults, radius: 999, refraction: 58, highlight: 0.95 }; }
  get pressable() { return true; }
  get extraStyle() {
    return `:host{color:inherit}.content{width:48px;height:48px;display:grid;
      place-items:center;cursor:pointer}`;
  }
  connectedCallback() {
    super.connectedCallback();
    const content = this.shadowRoot.querySelector('.content');
    if (!content.querySelector('svg'))
      content.innerHTML = icon(this.getAttribute('icon') || 'plus', 24);
    if (!this.hasAttribute('role')) this.setAttribute('role', 'button');
    if (!this.hasAttribute('tabindex')) this.setAttribute('tabindex', '0');
  }
}

class LiquidGlassMenu extends LiquidGlassBase {
  get defaults() { return { ...super.defaults, radius: 34, refraction: 76 }; }
  get extraStyle() {
    return `:host{display:block;color:inherit}
      .content{padding:8px}
      .row{display:flex;align-items:center;gap:13px;width:100%;border:0;background:none;
        cursor:pointer;color:inherit;text-align:left;padding:13px 14px;border-radius:22px;
        font:500 16px/1.2 -apple-system,"PingFang SC",sans-serif;
        -webkit-tap-highlight-color:transparent;transition:background .18s}
      .row:hover{background:rgba(255,255,255,.22)}
      .row:active{background:rgba(255,255,255,.38)}
      .row .grow{flex:1}.row .chev{opacity:.4}
      .row.danger{color:#ff3b30}
      .sep{height:1px;background:currentColor;opacity:.12;margin:6px 14px}
      .foot{display:flex;gap:8px;padding:6px 4px 4px}
      .foot button{flex:1;border:0;cursor:pointer;padding:14px;border-radius:999px;
        font:600 16px/1 -apple-system,"PingFang SC",sans-serif;color:inherit;
        background:rgba(255,255,255,.30);
        box-shadow:inset 0 1px 1px rgba(255,255,255,.8),0 4px 14px rgba(0,0,0,.10);
        transition:transform .35s cubic-bezier(.34,1.7,.4,1),background .2s}
      .foot button:active{transform:scale(1.05)}
      .foot .primary{background:rgba(10,132,255,.88);color:#fff}`;
  }
  connectedCallback() {
    super.connectedCallback();
    if (this._menuBuilt) return; this._menuBuilt = true;
    const rows = [...this.children].map(el => ({
      icon: el.getAttribute('icon') || 'star',
      label: el.getAttribute('label') || el.textContent.trim(),
      danger: el.hasAttribute('danger'),
    }));
    const content = this.shadowRoot.querySelector('.content');
    content.innerHTML = rows.map((r, i) =>
      `${i ? '<div class="sep"></div>' : ''}
       <button class="row${r.danger ? ' danger' : ''}" data-label="${r.label}">
         ${icon(r.icon, 22)}<span class="grow">${r.label}</span>
         <span class="chev">${icon('chevron', 17)}</span></button>`).join('')
      + `<div class="foot">
           <button class="cancel">${this.getAttribute('cancel-label') || '取消'}</button>
           <button class="primary">${this.getAttribute('confirm-label') || '确定'}</button>
         </div>`;
    content.querySelectorAll('.row').forEach(btn =>
      btn.addEventListener('click', () => this.dispatchEvent(new CustomEvent('select', {
        bubbles: true, detail: { label: btn.dataset.label } }))));
    content.querySelector('.cancel').addEventListener('click', () =>
      this.dispatchEvent(new CustomEvent('cancel', { bubbles: true })));
    content.querySelector('.primary').addEventListener('click', () =>
      this.dispatchEvent(new CustomEvent('confirm', { bubbles: true })));
  }
}

/* Slider & switch: the track is colour, the thumb is a piece of glass.
 * The thumb is a nested <liquid-glass>, so it refracts the track and
 * whatever is behind it; dragging swells it like a droplet. */
class LiquidGlassSlider extends HTMLElement {
  static get observedAttributes() { return ['value', 'appearance']; }
  get value() { return this._value ?? 50; }
  set value(v) { this._set(+v, false); }
  connectedCallback() {
    if (this._built) return; this._built = true;
    this._min = parseFloat(this.getAttribute('min')) || 0;
    this._max = parseFloat(this.getAttribute('max')) || 100;
    this._value = Math.min(this._max, Math.max(this._min,
      parseFloat(this.getAttribute('value')) || 50));
    const root = this.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>
      :host{display:block;height:44px;position:relative;touch-action:none;
        -webkit-tap-highlight-color:transparent;cursor:pointer}
      .track{position:absolute;left:0;right:0;top:50%;height:34px;transform:translateY(-50%);
        border-radius:999px;overflow:hidden;
        background:linear-gradient(90deg,#ff9f0a,#ff375f 45%,#bf5af2 75%,#0a84ff);
        box-shadow:inset 0 1px 3px rgba(0,0,0,.18)}
      .dim{position:absolute;top:0;bottom:0;right:0;background:rgba(120,120,128,.28)}
      liquid-glass{position:absolute;top:50%;width:56px;height:38px;z-index:2;
        transform:translate(-50%,-50%);transition:width .4s cubic-bezier(.34,1.6,.4,1),
        height .4s cubic-bezier(.34,1.6,.4,1)}
      :host(.dragging) liquid-glass{width:74px;height:50px}
      liquid-glass::part(glass){height:100%;box-sizing:border-box}
      </style>
      <div class="track"><div class="dim"></div></div>
      <liquid-glass radius="999" refraction="64" highlight="0.95"></liquid-glass>`;
    this._dim = root.querySelector('.dim');
    this._thumb = root.querySelector('liquid-glass');
    const pos = (e) => {
      const r = this.getBoundingClientRect();
      return this._min + Math.min(1, Math.max(0, (e.clientX - r.left) / r.width))
        * (this._max - this._min);
    };
    this.addEventListener('pointerdown', (e) => {
      this.setPointerCapture(e.pointerId);
      this.classList.add('dragging'); this._set(pos(e), true);
    });
    this.addEventListener('pointermove', (e) => {
      if (this.classList.contains('dragging')) this._set(pos(e), true);
    });
    const end = () => {
      if (!this.classList.contains('dragging')) return;
      this.classList.remove('dragging');
      this.dispatchEvent(new CustomEvent('change', { bubbles: true, detail: { value: this._value } }));
    };
    this.addEventListener('pointerup', end);
    this.addEventListener('pointercancel', end);
    this._render();
  }
  attributeChangedCallback(name, _o, v) {
    if (!this._built) return;
    if (name === 'value') this._set(parseFloat(v), false);
    if (name === 'appearance') this._thumb?.setAttribute('appearance', v);
  }
  _set(v, fire) {
    if (!Number.isFinite(v)) return;
    this._value = Math.min(this._max, Math.max(this._min, v));
    this._render();
    if (fire) this.dispatchEvent(new CustomEvent('input', {
      bubbles: true, detail: { value: this._value } }));
  }
  _render() {
    if (!this._thumb) return;
    const t = (this._value - this._min) / (this._max - this._min);
    this._thumb.style.left = (t * 100) + '%';
    this._dim.style.width = ((1 - t) * 100) + '%';
  }
}

class LiquidGlassSwitch extends HTMLElement {
  static get observedAttributes() { return ['checked', 'appearance']; }
  get checked() { return this.hasAttribute('checked'); }
  set checked(v) { this.toggleAttribute('checked', !!v); }
  connectedCallback() {
    if (this._built) return; this._built = true;
    const root = this.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>
      :host{display:inline-block;width:68px;height:42px;position:relative;cursor:pointer;
        -webkit-tap-highlight-color:transparent}
      .track{position:absolute;inset:0;border-radius:999px;
        background:rgba(120,120,128,.32);transition:background .35s ease;
        box-shadow:inset 0 1px 3px rgba(0,0,0,.16)}
      :host([checked]) .track{background:#30d158}
      liquid-glass{position:absolute;top:50%;left:21px;width:40px;height:34px;z-index:2;
        transform:translate(-50%,-50%);
        transition:left .5s cubic-bezier(.34,1.45,.4,1),width .4s cubic-bezier(.34,1.6,.4,1),
        height .4s cubic-bezier(.34,1.6,.4,1)}
      :host([checked]) liquid-glass{left:47px}
      :host(.pressing) liquid-glass{width:52px;height:40px}
      liquid-glass::part(glass){height:100%;box-sizing:border-box}
      </style>
      <div class="track"></div>
      <liquid-glass radius="999" refraction="58" highlight="0.95"></liquid-glass>`;
    this._thumb = root.querySelector('liquid-glass');
    if (this.getAttribute('appearance'))
      this._thumb.setAttribute('appearance', this.getAttribute('appearance'));
    this.setAttribute('role', 'switch');
    this.setAttribute('tabindex', '0');
    const toggle = () => {
      this.checked = !this.checked;
      this.dispatchEvent(new CustomEvent('change', {
        bubbles: true, detail: { checked: this.checked } }));
    };
    this.addEventListener('pointerdown', () => this.classList.add('pressing'));
    addEventListener('pointerup', () => this.classList.remove('pressing'));
    this.addEventListener('click', toggle);
    this.addEventListener('keydown', (e) => {
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(); }
    });
  }
  attributeChangedCallback(name, _o, v) {
    if (name === 'checked') this.setAttribute('aria-checked', String(this.checked));
    if (name === 'appearance' && this._thumb) this._thumb.setAttribute('appearance', v);
  }
}

for (const [name, cls] of [
  ['liquid-glass', LiquidGlass],
  ['liquid-glass-card', LiquidGlassCard],
  ['liquid-glass-button', LiquidGlassButton],
  ['liquid-glass-nav', LiquidGlassNav],
  ['liquid-glass-tab-bar', LiquidGlassTabBar],
  ['liquid-glass-toolbar', LiquidGlassToolbar],
  ['liquid-glass-icon-button', LiquidGlassIconButton],
  ['liquid-glass-menu', LiquidGlassMenu],
  ['liquid-glass-slider', LiquidGlassSlider],
  ['liquid-glass-switch', LiquidGlassSwitch],
]) {
  if (!customElements.get(name)) customElements.define(name, cls);
}

export { LiquidGlass, LiquidGlassCard, LiquidGlassButton, LiquidGlassNav,
         LiquidGlassTabBar, LiquidGlassToolbar, LiquidGlassIconButton,
         LiquidGlassMenu, LiquidGlassSlider, LiquidGlassSwitch,
         supportsRefraction };
