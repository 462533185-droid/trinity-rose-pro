(() => {
  const shapeFiles = {
    'h105-1': 'long-coffin',
    'h105-2': 'medium-oval',
    'h105-3': 'medium-coffin',
    'h105-12': 'short-stiletto',
    'h105-28': 'medium-almond',
    'h104-13': 'xxl-square'
  };
  const tones = new Set(['fair', 'golden', 'brown', 'deep']);
  const canvas = document.getElementById('handCanvas');
  if (!canvas) return;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  let currentTone = 'fair';
  let generation = 0;

  function image(url) {
    return new Promise((resolve, reject) => {
      const picture = new Image();
      picture.onload = () => resolve(picture);
      picture.onerror = () => reject(new Error(`Could not load ${url}`));
      picture.src = url;
    });
  }

  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0, l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > .5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h /= 6;
    }
    return [h, s, l];
  }

  function hslToRgb(h, s, l) {
    if (!s) { const n = Math.round(l * 255); return [n, n, n]; }
    const hue = (p, q, t) => {
      if (t < 0) t += 1; if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < .5) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    const q = l < .5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    return [hue(p,q,h+1/3), hue(p,q,h), hue(p,q,h-1/3)].map(n => Math.round(n * 255));
  }

  async function update({ color, shape, coat }) {
    if (!color || !shapeFiles[shape]) return;
    const run = ++generation;
    const root = '/assets/nail-experience/hands/';
    const stem = `${currentTone}-${shapeFiles[shape]}`;
    canvas.classList.add('is-changing');
    try {
      const [photo, mask] = await Promise.all([image(`${root}${stem}.jpg`), image(`${root}${stem}-mask.png`)]);
      if (run !== generation) return;
      canvas.width = photo.naturalWidth;
      canvas.height = photo.naturalHeight;
      context.drawImage(photo, 0, 0);
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
      const maskCanvas = document.createElement('canvas');
      maskCanvas.width = canvas.width; maskCanvas.height = canvas.height;
      const maskContext = maskCanvas.getContext('2d', { willReadFrequently: true });
      maskContext.drawImage(mask, 0, 0, canvas.width, canvas.height);
      const maskPixels = maskContext.getImageData(0, 0, canvas.width, canvas.height).data;
      const hex = color.hex.replace('#', '');
      const target = rgbToHsl(parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16));
      for (let i = 0; i < pixels.data.length; i += 4) {
        const opacity = (maskPixels[i] + maskPixels[i + 1] + maskPixels[i + 2]) / 765;
        if (opacity < .02) continue;
        const original = rgbToHsl(pixels.data[i], pixels.data[i + 1], pixels.data[i + 2]);
        let light = original[2] * .68 + target[2] * .32;
        let saturation = target[1];
        if (coat === 'MATTE') { light = .5 + (light - .5) * .56; saturation *= .82; }
        const next = hslToRgb(target[0], saturation, Math.max(.05, Math.min(.94, light)));
        const blend = Math.min(.98, opacity);
        for (let channel = 0; channel < 3; channel++) {
          pixels.data[i + channel] = pixels.data[i + channel] * (1 - blend) + next[channel] * blend;
        }
      }
      context.putImageData(pixels, 0, 0);
      canvas.setAttribute('aria-label', `${currentTone} skin hands with ${color.name}, ${shape.replaceAll('-', ' ')} nails, ${coat.toLowerCase()} finish`);
    } catch (error) {
      console.error(error);
      canvas.setAttribute('aria-label', 'Nail preview is temporarily unavailable');
    } finally {
      if (run === generation) canvas.classList.remove('is-changing');
    }
  }

  window.NN_tryon = {
    update,
    setTone(tone, selection) {
      if (!tones.has(tone)) return;
      currentTone = tone;
      document.querySelectorAll('[data-tone]').forEach(button => {
        const active = button.dataset.tone === tone;
        button.classList.toggle('is-active', active);
        button.setAttribute('aria-pressed', String(active));
      });
      update(selection);
    }
  };
})();
