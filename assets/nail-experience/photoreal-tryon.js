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
  const imageCache = new Map();
  const surfaceCache = new Map();

  function image(url) {
    if (imageCache.has(url)) return imageCache.get(url);
    const pending = new Promise((resolve, reject) => {
      const picture = new Image();
      picture.onload = () => resolve(picture);
      picture.onerror = () => reject(new Error(`Could not load ${url}`));
      picture.src = url;
    });
    imageCache.set(url, pending);
    pending.catch(() => imageCache.delete(url));
    return pending;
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

  function featherMask(mask, width, height) {
    const expanded = new Uint8ClampedArray(mask);
    for (let y = 2; y < height - 2; y++) for (let x = 2; x < width - 2; x++) {
      const source = (y * width + x) * 4;
      if (mask[source] < 200) continue;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const distance = Math.max(Math.abs(dx), Math.abs(dy));
        if (!distance) continue;
        const destination = ((y + dy) * width + x + dx) * 4;
        const value = Math.round(mask[source] * (distance === 1 ? .76 : .42));
        for (let channel = 0; channel < 3; channel++) expanded[destination + channel] = Math.max(expanded[destination + channel], value);
      }
    }
    return expanded;
  }

  function nailRegions(mask, photo, width, height) {
    const labels = new Uint16Array(width * height);
    const regions = [null];
    const queue = new Int32Array(width * height);
    let nextLabel = 0;
    for (let start = 0; start < labels.length; start++) {
      if (labels[start] || mask[start * 4] < 70) continue;
      const label = ++nextLabel;
      let head = 0, tail = 0;
      queue[tail++] = start; labels[start] = label;
      let minX = width, maxX = 0, minY = height, maxY = 0;
      let sumX = 0, sumY = 0, sumXX = 0, sumYY = 0, sumXY = 0, sumLight = 0;
      const histogram = new Uint32Array(256);
      while (head < tail) {
        const index = queue[head++], x = index % width, y = Math.floor(index / width);
        minX = Math.min(minX, x); maxX = Math.max(maxX, x);
        minY = Math.min(minY, y); maxY = Math.max(maxY, y);
        sumX += x; sumY += y; sumXX += x*x; sumYY += y*y; sumXY += x*y;
        const pixel = index * 4;
        const light = Math.round(.2126 * photo[pixel] + .7152 * photo[pixel + 1] + .0722 * photo[pixel + 2]);
        histogram[light]++; sumLight += light;
        for (const neighbor of [x > 0 ? index - 1 : -1, x < width - 1 ? index + 1 : -1, y > 0 ? index - width : -1, y < height - 1 ? index + width : -1]) {
          if (neighbor >= 0 && !labels[neighbor] && mask[neighbor * 4] >= 70) { labels[neighbor] = label; queue[tail++] = neighbor; }
        }
      }
      if (tail < 25) { regions[label] = null; continue; }
      const cx = sumX / tail, cy = sumY / tail;
      const covXX = sumXX / tail - cx*cx, covYY = sumYY / tail - cy*cy, covXY = sumXY / tail - cx*cy;
      const axis = .5 * Math.atan2(2 * covXY, covXX - covYY);
      let seen = 0, p85 = 0, p98 = 0;
      for (let level = 0; level < 256; level++) {
        seen += histogram[level];
        if (!p85 && seen >= tail * .85) p85 = level;
        if (!p98 && seen >= tail * .98) { p98 = level; break; }
      }
      regions[label] = { minX, maxX, minY, maxY, cx, cy, axis, meanLight:sumLight/tail, p85, p98, minAlong:Infinity, maxAlong:-Infinity, minAcross:Infinity, maxAcross:-Infinity };
    }
    for (let index = 0; index < labels.length; index++) {
      const region = regions[labels[index]];
      if (!region) continue;
      const dx = index % width - region.cx, dy = Math.floor(index / width) - region.cy;
      const along = dx * Math.cos(region.axis) + dy * Math.sin(region.axis);
      const across = -dx * Math.sin(region.axis) + dy * Math.cos(region.axis);
      region.minAlong = Math.min(region.minAlong,along); region.maxAlong = Math.max(region.maxAlong,along);
      region.minAcross = Math.min(region.minAcross,across); region.maxAcross = Math.max(region.maxAcross,across);
    }
    const edgeDepth = new Uint8Array(labels.length);
    for (let index = 0; index < labels.length; index++) edgeDepth[index] = labels[index] ? 7 : 0;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const index = y * width + x;
      if (!labels[index]) continue;
      edgeDepth[index] = Math.min(edgeDepth[index], x ? edgeDepth[index - 1] + 1 : 1, y ? edgeDepth[index - width] + 1 : 1);
    }
    for (let y = height - 1; y >= 0; y--) for (let x = width - 1; x >= 0; x--) {
      const index = y * width + x;
      if (!labels[index]) continue;
      edgeDepth[index] = Math.min(edgeDepth[index], x < width - 1 ? edgeDepth[index + 1] + 1 : 1, y < height - 1 ? edgeDepth[index + width] + 1 : 1);
    }
    return { labels, regions, edgeDepth };
  }

  async function update({ color, shape, coat, magnet }) {
    if (!color || !shapeFiles[shape]) return;
    const run = ++generation;
    const root = canvas.dataset.assetRoot || '/assets/nail-experience/hands/';
    const stem = `${currentTone}-${shapeFiles[shape]}`;
    const natural = canvas.dataset.renderQuality === 'natural';
    canvas.classList.add('is-changing');
    try {
      const [photo, mask] = await Promise.all([image(`${root}${stem}.jpg`), image(`${root}${stem}-mask.png`)]);
      if (run !== generation) return;
      canvas.width = photo.naturalWidth;
      canvas.height = photo.naturalHeight;
      context.drawImage(photo, 0, 0);
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
      const cacheKey = `${root}${stem}`;
      let surface = natural ? surfaceCache.get(cacheKey) : null;
      if (!surface) {
        const maskCanvas = document.createElement('canvas');
        maskCanvas.width = canvas.width; maskCanvas.height = canvas.height;
        const maskContext = maskCanvas.getContext('2d', { willReadFrequently: true });
        maskContext.drawImage(mask, 0, 0, canvas.width, canvas.height);
        const maskSource = maskContext.getImageData(0, 0, canvas.width, canvas.height).data;
        const maskPixels = natural ? featherMask(maskSource, canvas.width, canvas.height) : maskSource;
        surface = { maskPixels, nailData: natural ? nailRegions(maskPixels, pixels.data, canvas.width, canvas.height) : null };
        if (natural) {
          surfaceCache.set(cacheKey, surface);
          if (surfaceCache.size > 4) surfaceCache.delete(surfaceCache.keys().next().value);
        }
      }
      const { maskPixels, nailData } = surface;
      const magnetic = !natural && magnet ? nailRegions(maskPixels, pixels.data, canvas.width, canvas.height) : null;
      const angle = magnet ? Number(magnet.angle || 0) * Math.PI / 180 : 0;
      const strength = magnet ? Math.max(0, Math.min(1, Number(magnet.strength ?? .75))) : 0;
      const hex = color.hex.replace('#', '');
      const target = rgbToHsl(parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16));
      for (let i = 0; i < pixels.data.length; i += 4) {
        const opacity = (maskPixels[i] + maskPixels[i + 1] + maskPixels[i + 2]) / 765;
        if (opacity < .02) continue;
        const original = rgbToHsl(pixels.data[i], pixels.data[i + 1], pixels.data[i + 2]);
        const region = nailData?.regions[nailData.labels[i / 4]];
        const sourceLight = .2126 * pixels.data[i] + .7152 * pixels.data[i + 1] + .0722 * pixels.data[i + 2];
        let light = original[2] * .68 + target[2] * .32;
        let saturation = target[1];
        if (natural && region) {
          const relief = (sourceLight - region.meanLight) / 255;
          light = target[2] + relief * (coat === 'MATTE' ? .42 : .74);
          if (coat === 'MATTE') { saturation *= .87; light = target[2] + (light - target[2]) * .82; }
          else {
            const highlight = Math.max(0, (sourceLight - region.p85) / Math.max(8, region.p98 - region.p85));
            light += Math.min(.18, highlight * .12) * (1 - light);
            const index = i / 4, dx = index % canvas.width - region.cx, dy = Math.floor(index / canvas.width) - region.cy;
            const across = (-dx * Math.sin(region.axis) + dy * Math.cos(region.axis)) / Math.max(1, region.maxAcross - region.minAcross);
            const along = (dx * Math.cos(region.axis) + dy * Math.sin(region.axis)) / Math.max(1, region.maxAlong - region.minAlong);
            const shift = Math.sin(region.axis * 3 + region.cx / 90) * .075;
            const curvedReflection = Math.exp(-Math.pow((across - shift - along * .07) / .12, 2)) * Math.max(0, Math.min(1, (sourceLight - region.meanLight + 16) / 68));
            light += curvedReflection * .045 * (1 - light);
          }
          const depth = nailData.edgeDepth[i / 4];
          if (depth <= 2) light -= (3 - depth) * (coat === 'MATTE' ? .012 : .019);
          else if (depth === 3 && coat !== 'MATTE') light += .007;
        } else if (coat === 'MATTE') { light = .5 + (light - .5) * .56; saturation *= .82; }
        const next = hslToRgb(target[0], saturation, natural ? Math.max(.035, Math.min(.97, light)) : Math.max(.05, Math.min(.94, light)));
        const blend = Math.min(.98, opacity);
        for (let channel = 0; channel < 3; channel++) {
          pixels.data[i + channel] = pixels.data[i + channel] * (1 - blend) + next[channel] * blend;
        }
        if (natural && magnet && strength && region) {
          const index = i / 4, x = index % canvas.width, y = Math.floor(index / canvas.width);
          const dx = x - region.cx, dy = y - region.cy;
          const along = dx * Math.cos(region.axis) + dy * Math.sin(region.axis);
          const across = -dx * Math.sin(region.axis) + dy * Math.cos(region.axis);
          const alongSpan = Math.max(1, region.maxAlong - region.minAlong);
          const acrossSpan = Math.max(1, region.maxAcross - region.minAcross);
          const tilt = Math.tan(angle) * .22;
          const distance = across / acrossSpan - tilt * along / alongSpan;
          const beam = Math.exp(-Math.pow(distance / .19, 2)) * strength * opacity * .38;
          const glow = hslToRgb(target[0], Math.max(.08, target[1] * .48), Math.min(.9, target[2] + .32));
          for (let channel = 0; channel < 3; channel++) pixels.data[i + channel] += (glow[channel] - pixels.data[i + channel]) * beam;
        } else if (magnetic && strength) {
          const index = i / 4, region = magnetic.regions[magnetic.labels[index]];
          if (region) {
            const x = index % canvas.width, y = Math.floor(index / canvas.width);
            const dx = (x - (region.minX + region.maxX) / 2) / Math.max(1, region.maxX - region.minX);
            const dy = (y - (region.minY + region.maxY) / 2) / Math.max(1, region.maxY - region.minY);
            const distance = dx * Math.cos(angle) + dy * Math.sin(angle);
            const beam = Math.exp(-Math.pow(distance / .105, 2)) * strength * opacity * .72;
            for (let channel = 0; channel < 3; channel++) pixels.data[i + channel] += (248 - pixels.data[i + channel]) * beam;
          }
        }
      }
      context.putImageData(pixels, 0, 0);
      canvas.setAttribute('aria-label', `${currentTone} skin hands with ${color.name}, ${shape.replaceAll('-', ' ')} nails, ${coat.toLowerCase()} finish${magnet ? ', simulated magnetic light band' : ''}`);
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
