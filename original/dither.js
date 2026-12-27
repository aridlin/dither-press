(() => {
  const controls = document.getElementById("screening-controls");
  const stripeControls = document.getElementById("stripe-controls");
  const modeLabel = document.getElementById("fold-mode");
  const { clamp, paint, screens, patterns } = DitherPress;
  const { CHECKS, HORIZONTAL, VERTICAL, RISING, FALLING, DOTS } = patterns;

  const surfacePattern = {
    fold(x, y) {
      const vertical = y + .37 * x;
      if (vertical < .36) return DOTS;
      if (vertical > 1.02) return HORIZONTAL;
      const step = Math.floor((vertical - .36) * 7.6);
      return x + .18 * y > .75 - .09 * step ? FALLING : RISING;
    },
    terrain(x, y) {
      const edge = .45 - .25 * Math.abs(x - .33) + .10 * Math.abs(x - .78);
      if (y < edge) return DOTS;
      return x < .17 + y * .40 + .07 * Math.sin(y * 22) ? VERTICAL : RISING;
    },
    poster(x, y) {
      const offset = y - (.83 - x * .61);
      if (Math.abs(offset) < .23) return RISING;
      return offset < 0 ? CHECKS : FALLING;
    },
    ramp(_x, y) {
      const bands = [CHECKS, HORIZONTAL, VERTICAL, RISING, DOTS];
      return bands[Math.min(Math.floor(y * bands.length), bands.length - 1)];
    },
    cube: () => RISING,
  };

  function fold(x, y) {
    const vertical = y + .37 * x;
    const depth = x + .18 * y;
    if (vertical < .36) return .92 - .55 * x + .16 * y;
    if (vertical > 1.02) return .07 + .2 * x;
    if (depth < .20 || depth > 1.04) return .14 + .4 * y;

    const terrace = (vertical - .36) * 7.6;
    const fraction = terrace % 1;
    const step = Math.floor(terrace);
    const foldAt = .75 - .09 * step;
    if (depth > foldAt) return .2 + .4 * fraction + .18 * y;
    return .55 + .34 * fraction - .28 * depth;
  }

  function terrain(x, y) {
    const edge = .45 - .25 * Math.abs(x - .33) + .10 * Math.abs(x - .78);
    if (y < edge) return .84 - .53 * y - .32 * x;
    const rise = y - edge;
    const ridge = .17 + y * .40 + .07 * Math.sin(y * 22);
    if (x < ridge) return .18 + .72 * rise;
    const face = (rise * 8.8 + x * x) % 1;
    return .12 + .45 * face + .18 * (1 - x);
  }

  function poster(x, y) {
    const slope = Math.abs(y - (.83 - x * .61));
    if (slope < .23) return .86 - 1.9 * slope - .19 * x;
    if (y < .83 - x * .61) return .07 + .34 * (1 - x) * y;
    return .38 + .59 * y - .36 * x;
  }

  function inCubeSpace(x, y, z) {
    const pitch = .48;
    const yaw = -.68;
    const height = y * Math.cos(pitch) + z * Math.sin(pitch);
    const depth = z * Math.cos(pitch) - y * Math.sin(pitch);
    return [x * Math.cos(yaw) - depth * Math.sin(yaw), height,
            x * Math.sin(yaw) + depth * Math.cos(yaw)];
  }

  const cubeRay = inCubeSpace(0, 0, -1);
  const cubeLight = [-.59, .84, .40];

  function intersectCube(origin, direction) {
    let near = -Infinity;
    let far = Infinity;
    let face = 0;
    let side = 1;

    // Intersect a ray with the three pairs of cube planes.
    for (let axis = 0; axis < 3; axis++) {
      const a = (-1 - origin[axis]) / direction[axis];
      const b = (1 - origin[axis]) / direction[axis];
      const entry = Math.min(a, b);
      if (entry > near) {
        near = entry;
        face = axis;
        side = a > b ? 1 : -1;
      }
      far = Math.min(far, Math.max(a, b));
    }
    return near <= far && far >= 0 ? { distance: Math.max(0, near), face, side } : null;
  }

  function cube(x, y) {
    const origin = inCubeSpace((x - .46) * 7.6, (.50 - y) * 3.8, 4);
    const hit = intersectCube(origin, cubeRay);
    if (hit) {
      const diffuse = Math.max(0, cubeLight[hit.face] * hit.side);
      const height = origin[1] + hit.distance * cubeRay[1];
      return .23 + .70 * diffuse + .025 * height;
    }

    const floorDepth = (-1 - origin[1]) / cubeRay[1];
    const floorPoint = origin.map((coordinate, axis) => coordinate + floorDepth * cubeRay[axis]);
    const blocker = intersectCube(floorPoint, cubeLight);
    // Shade only the part of the floor where the cube blocks the same light that lights its faces.
    return blocker ? .43 + .045 * blocker.distance : .99 - .055 * y;
  }

  const plates = { fold, terrain, poster, cube, ramp: x => x };
  const samples = Array.from(document.querySelectorAll("canvas[data-plate]"), canvas => {
    const context = canvas.getContext("2d");
    if (!context) return null;
    const width = canvas.width;
    const height = canvas.height;
    const plate = canvas.dataset.plate;
    const sample = plates[plate];
    const values = new Float32Array(width * height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        values[y * width + x] = clamp(sample(x / (width - 1), y / (height - 1)));
      }
    }
    return { context, width, height, values, pattern: surfacePattern[plate] };
  }).filter(Boolean);

  function render() {
    const screenName = controls.querySelector('[name="screen"]:checked').value;
    const screen = screens[screenName];
    stripeControls.hidden = screenName !== "tile";
    const stripes = stripeControls.querySelector(':checked').value;
    const toneCount = controls.querySelector('[name="tones"]:checked').value;
    for (const sample of samples) paint(sample, { screen: screenName, tones: toneCount, stripes });

    modeLabel.textContent = `${screen.label} / ${toneCount} tones`;
  }

  if (samples.length) {
    render();
    controls.addEventListener("change", render);
    controls.hidden = false;
  }
})();
