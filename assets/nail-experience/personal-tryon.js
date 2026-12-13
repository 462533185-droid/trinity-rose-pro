/* Uploaded photos stay in the visitor's browser. Each nail is placed and adjusted by the visitor. */
(() => {
  const canvas = document.getElementById('personalCanvas');
  if (!canvas) return;
  const context = canvas.getContext('2d');
  const fileInput = document.getElementById('handUpload');
  const message = document.getElementById('personalStatus');
  const widthControl = document.getElementById('nailWidth');
  const angleControl = document.getElementById('nailAngle');
  const heightControl = document.getElementById('nailHeight');
  const nails = [];
  let photo = null, selected = -1, dragging = false;
  let selection = { color: { name: 'Preview', hex: '#A73555' }, shape: 'h105-28', coat: 'GLOSSY', length: 'medium', magnet: null };
  const lengths = { short: 1.25, medium: 1.75, long: 2.3, xxl: 2.85 };

  function shapePath(width, height, shape) {
    const p = new Path2D(), top = -height / 2, bottom = height / 2;
    const coffin = shape === 'h105-1' || shape === 'h105-3';
    const square = shape === 'h104-13';
    const stiletto = shape === 'h105-12';
    const almond = shape === 'h105-28';
    p.moveTo(-width * .35, bottom);
    p.bezierCurveTo(-width * .56, bottom * .65, -width * .5, top * .25, -width * (square ? .49 : coffin ? .38 : .26), top * .78);
    if (square || coffin) {
      p.lineTo(-width * (square ? .46 : .28), top);
      p.lineTo(width * (square ? .46 : .28), top);
    } else if (stiletto) {
      p.quadraticCurveTo(0, top * 1.12, 0, top);
    } else if (almond) {
      p.quadraticCurveTo(0, top * 1.14, width * .26, top * .78);
    } else {
      p.quadraticCurveTo(0, top * 1.16, width * .26, top * .78);
    }
    if (square || coffin) p.lineTo(width * (square ? .49 : .38), top * .78);
    p.bezierCurveTo(width * .5, top * .25, width * .56, bottom * .65, width * .35, bottom);
    p.quadraticCurveTo(0, bottom * 1.08, -width * .35, bottom);
    p.closePath();
    return p;
  }

  function paintNail(nail, index) {
    const { x, y, w, h, angle } = nail;
    context.save();
    context.translate(x, y); context.rotate(angle * Math.PI / 180);
    const path = shapePath(w, h, selection.shape);
    context.shadowColor = '#27151b66'; context.shadowBlur = Math.max(2, w * .12); context.shadowOffsetY = w * .04;
    const fill = context.createLinearGradient(-w / 2, -h / 3, w / 2, h / 3);
    fill.addColorStop(0, '#fff8'); fill.addColorStop(.3, selection.color.hex); fill.addColorStop(1, selection.color.hex);
    context.fillStyle = fill; context.fill(path);
    context.shadowColor = 'transparent'; context.shadowBlur = 0; context.shadowOffsetY = 0;
    context.save(); context.clip(path);
    if (selection.coat === 'GLOSSY' || selection.magnet) {
      const gloss = context.createLinearGradient(-w * .4, 0, w * .4, 0);
      gloss.addColorStop(0, '#fff0'); gloss.addColorStop(.25, '#fff8'); gloss.addColorStop(.38, '#fff0');
      context.fillStyle = gloss; context.fillRect(-w / 2, -h / 2, w, h);
    } else {
      context.fillStyle = '#fff2'; context.fillRect(-w / 2, -h / 2, w, h);
    }
    if (selection.magnet) {
      context.rotate(Number(selection.magnet.angle || 0) * Math.PI / 180);
      const beam = context.createLinearGradient(-w * .2, 0, w * .2, 0);
      beam.addColorStop(0, '#fff0'); beam.addColorStop(.5, `rgba(255,250,235,${Math.min(1, Number(selection.magnet.strength || .75)) * .85})`); beam.addColorStop(1, '#fff0');
      context.fillStyle = beam; context.fillRect(-w * 1.5, -h, w * 3, h * 2);
    }
    context.restore();
    context.strokeStyle = '#fff9'; context.lineWidth = Math.max(1, w * .015); context.stroke(path);
    if (selected === index) { context.strokeStyle = '#8b235a'; context.setLineDash([5, 5]); context.lineWidth = 2; context.strokeRect(-w * .65, -h * .6, w * 1.3, h * 1.2); }
    context.restore();
  }

  function render() {
    if (!photo) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(photo, 0, 0, canvas.width, canvas.height);
    nails.forEach(paintNail);
  }
  function coordinates(event) {
    const box = canvas.getBoundingClientRect();
    return { x: (event.clientX - box.left) * canvas.width / box.width, y: (event.clientY - box.top) * canvas.height / box.height };
  }
  function choose(index) {
    selected = index;
    if (index >= 0) {
      widthControl.value = Math.round(nails[index].w);
      heightControl.value = Math.round(nails[index].h);
      angleControl.value = Math.round(nails[index].angle);
    }
    render();
  }
  function addAt(point) {
    const w = Math.round(canvas.width * .045);
    const nail = { x: point.x, y: point.y, w, h: Math.round(w * lengths[selection.length]), angle: 0 };
    nails.push(nail); choose(nails.length - 1);
    message.textContent = `${nails.length} nail${nails.length === 1 ? '' : 's'} placed. Drag the selected nail; use the sliders to fit it.`;
  }
  canvas.addEventListener('pointerdown', event => {
    if (!photo) return;
    const point = coordinates(event);
    let found = -1;
    for (let i = nails.length - 1; i >= 0; i--) {
      const nail = nails[i];
      if (Math.hypot(nail.x - point.x, nail.y - point.y) < Math.max(nail.w, nail.h) * .6) { found = i; break; }
    }
    if (found >= 0) { choose(found); dragging = true; canvas.setPointerCapture(event.pointerId); }
    else addAt(point);
  });
  canvas.addEventListener('pointermove', event => { if (dragging && selected >= 0) { Object.assign(nails[selected], coordinates(event)); render(); } });
  canvas.addEventListener('pointerup', () => { dragging = false; });
  canvas.addEventListener('pointercancel', () => { dragging = false; });
  for (const [control, key] of [[widthControl, 'w'], [heightControl, 'h'], [angleControl, 'angle']]) {
    control.addEventListener('input', () => { if (selected >= 0) { nails[selected][key] = Number(control.value); render(); } });
  }
  document.getElementById('removeNail').addEventListener('click', () => { if (selected < 0) return; nails.splice(selected, 1); choose(Math.min(selected, nails.length - 1)); message.textContent = `${nails.length} nails placed.`; });
  document.getElementById('clearNails').addEventListener('click', () => { nails.length = 0; choose(-1); message.textContent = 'Tap each nail in your photo to place a preview.'; });
  fileInput.addEventListener('change', () => {
    const file = fileInput.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > 12 * 1024 * 1024) { message.textContent = 'Choose a JPG, PNG or WebP image under 12 MB.'; fileInput.value = ''; return; }
    const url = URL.createObjectURL(file), image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      photo = image; const scale = Math.min(1, 1200 / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.round(image.naturalWidth * scale); canvas.height = Math.round(image.naturalHeight * scale);
      widthControl.max = String(Math.round(canvas.width * .25)); heightControl.max = String(Math.round(canvas.height * .4));
      nails.length = 0; selected = -1; canvas.hidden = false; render();
      canvas.parentElement.classList.add('has-photo');
      message.textContent = 'Tap each nail, drag it into place, then adjust width, length and angle. Your photo stays on this device.';
    };
    image.onerror = () => { URL.revokeObjectURL(url); message.textContent = 'This image could not be opened. Try a JPG, PNG or WebP file.'; };
    image.src = url;
  });

  window.NN_personalTryon = {
    canvas,
    get hasPhoto() { return !!photo; },
    setSelection(next) {
      const oldLength = selection.length; selection = next;
      if (oldLength !== next.length) nails.forEach(nail => { nail.h = Math.round(nail.w * lengths[next.length]); });
      if (selected >= 0) heightControl.value = Math.round(nails[selected].h);
      canvas.setAttribute('aria-label', `Your uploaded hand photo with manually placed ${next.color.name}, ${next.shape} shape, ${next.length} length${next.magnet ? ', simulated magnetic light band' : ''}`);
      render();
    },
    exportCanvas() { if (!photo) return null; const previous = selected; selected = -1; render(); const url = canvas.toDataURL('image/png'); selected = previous; render(); return url; }
  };
})();
