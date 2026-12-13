/* Cat eye 001–050 is a separate catalog. Every visual is cropped from the supplied original swatch sheet. */
(() => {
  const source = '/assets/nail-experience/cat-eye-001-050-original.png';
  const tops = [180, 376, 565, 765, 962];
  const swatches = Array.from({ length: 50 }, (_, index) => {
    const number = String(index + 1).padStart(3, '0');
    return {
      id: number,
      key: `NN-CE-${number}`,
      name: `Cat Eye ${number}`,
      series: 'cat-eye',
      crop: { x: 48 + (index % 10) * 118, y: tops[Math.floor(index / 10)], width: 100, height: 142 }
    };
  });
  let sheet;
  let loading;

  function sampleHex(color) {
    const canvas = document.createElement('canvas');
    canvas.width = 100; canvas.height = 142;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    const { x, y, width, height } = color.crop;
    context.drawImage(sheet, x, y, width, height, 0, 0, 100, 142);
    const pixels = context.getImageData(0, 0, 100, 142).data;
    const samples = [];
    for (let py = 30; py < 112; py += 3) {
      for (let px = 22; px < 78; px += 3) {
        const i = (py * 100 + px) * 4;
        const rgb = [pixels[i], pixels[i + 1], pixels[i + 2]];
        const light = .2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2];
        if (light > 28 && light < 248) samples.push({ rgb, light });
      }
    }
    samples.sort((a, b) => a.light - b.light);
    const middle = samples.slice(Math.floor(samples.length * .2), Math.ceil(samples.length * .55));
    const selected = middle.length ? middle : samples;
    if (!selected.length) throw new Error(`Could not sample supplied swatch ${color.id}`);
    const rgb = [0, 1, 2].map(channel => Math.round(selected.reduce((sum, item) => sum + item.rgb[channel], 0) / selected.length));
    return `#${rgb.map(value => value.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
  }

  async function load() {
    if (loading) return loading;
    loading = new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => {
        sheet = image;
        try {
          swatches.forEach(color => { color.hex = sampleHex(color); });
          resolve(swatches);
        } catch (error) { reject(error); }
      };
      image.onerror = () => reject(new Error('The original cat eye swatch sheet could not be loaded.'));
      image.src = source;
    });
    return loading;
  }

  function drawSwatch(canvas, color) {
    if (!sheet) return;
    const { x, y, width, height } = color.crop;
    canvas.width = 100; canvas.height = 142;
    canvas.getContext('2d').drawImage(sheet, x, y, width, height, 0, 0, 100, 142);
  }

  window.NN_CAT_EYE = { source, swatches, load, drawSwatch };
})();
