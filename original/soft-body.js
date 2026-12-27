(() => {
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const step = 1 / 120;
  const damping = Math.exp(-8.5 * step);

  function addSoftBody(button) {
    const svg = button.querySelector(".gc-button__shape");
    const outline = svg.querySelector(".gc-button__outline");

    let points = [];
    let springs = [];
    let width;
    let height;
    let pointer = null;
    let pressed = false;
    let keyboardPressed = false;
    let frame = null;
    let previousTime = null;
    let accumulator = 0;
    let stillTime = 0;

    function draw() {
      const midpoint = (a, b) => `${(a.x + b.x) / 2} ${(a.y + b.y) / 2}`;
      let path = `M ${midpoint(points.at(-1), points[0])}`;
      points.forEach((point, index) => {
        path += ` Q ${point.x} ${point.y} ${midpoint(point, points[(index + 1) % points.length])}`;
      });
      outline.setAttribute("d", path + " Z");
    }

    function stop() {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
      previousTime = null;
      accumulator = 0;
      stillTime = 0;
    }

    function measure() {
      const nextWidth = button.clientWidth;
      const nextHeight = button.clientHeight;
      if (!nextWidth || !nextHeight) return;
      if (nextWidth === width && nextHeight === height) return;

      stop();
      width = nextWidth;
      height = nextHeight;
      svg.setAttribute("viewBox", `0 0 ${width} ${height}`);

      const rest = [
        [8, 2], [width * .17, 2], [width * .33, 2], [width * .5, 2],
        [width * .67, 2], [width * .83, 2], [width - 8, 2],
        [width - 2, 8], [width - 2, height / 2], [width - 2, height - 8],
        [width - 8, height - 2], [width * .83, height - 2], [width * .67, height - 2],
        [width * .5, height - 2], [width * .33, height - 2], [width * .17, height - 2],
        [8, height - 2], [2, height - 8], [2, height / 2], [2, 8],
      ];

      points = rest.map(([x, y], index) => {
        const before = rest[(index + rest.length - 1) % rest.length];
        const after = rest[(index + 1) % rest.length];
        const tx = after[0] - before[0];
        const ty = after[1] - before[1];
        const length = Math.hypot(tx, ty);
        return { x, y, restX: x, restY: y, nx: ty / length, ny: -tx / length, vx: 0, vy: 0 };
      });

      springs = [];
      for (let index = 0; index < points.length; index++) {
        for (const [offset, stiffness] of [[1, 390], [2, 110]]) {
          const a = points[index];
          const b = points[(index + offset) % points.length];
          springs.push({ a, b, length: Math.hypot(b.x - a.x, b.y - a.y), stiffness });
        }
      }

      draw();
      button.classList.add("is-soft");
      if (pointer) wake();
    }

    function influence(point, target) {
      const dx = point.restX - target.x;
      const dy = point.restY - target.y;
      return Math.exp(-(dx * dx + dy * dy) / (2 * 24 * 24));
    }

    function integrate() {
      for (const point of points) {
        point.fx = (point.restX - point.x) * 154;
        point.fy = (point.restY - point.y) * 154;
        if (pointer) {
          const weight = influence(point, pointer);
          const pressure = pressed ? -2700 : 1150;
          point.fx += weight * (point.nx * pressure + pointer.dx * 48);
          point.fy += weight * (point.ny * pressure + pointer.dy * 48);
        }
      }

      for (const { a, b, length, stiffness } of springs) {
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const distance = Math.hypot(dx, dy);
        if (distance < .001) continue;
        const tension = (distance - length) * stiffness / distance;
        a.fx += dx * tension;
        a.fy += dy * tension;
        b.fx -= dx * tension;
        b.fy -= dy * tension;
      }

      let speed = 0;
      for (const point of points) {
        point.vx = (point.vx + point.fx * step) * damping;
        point.vy = (point.vy + point.fy * step) * damping;
        point.x += point.vx * step;
        point.y += point.vy * step;
        speed = Math.max(speed, Math.abs(point.vx), Math.abs(point.vy));
      }

      if (pointer) {
        pointer.dx *= .93;
        pointer.dy *= .93;
      }

      const pointerGliding = pointer && (Math.abs(pointer.dx) + Math.abs(pointer.dy) > .1);
      stillTime = speed < .3 && !pointerGliding ? stillTime + step : 0;
    }

    function tick(time) {
      const elapsed = previousTime === null ? step : (time - previousTime) / 1000;
      previousTime = time;
      accumulator += Math.min(elapsed, .05);
      while (accumulator >= step) {
        integrate();
        accumulator -= step;
      }

      if (stillTime >= .12) {
        stop();
        if (!pointer) restoreRestingShape();
        return;
      }

      draw();
      frame = requestAnimationFrame(tick);
    }

    function wake() {
      if (reducedMotion.matches || !points.length) return;
      stillTime = 0;
      if (frame === null) frame = requestAnimationFrame(tick);
    }

    function restoreRestingShape() {
      if (!points.length) return;
      for (const point of points) {
        point.x = point.restX;
        point.y = point.restY;
        point.vx = 0;
        point.vy = 0;
      }
      draw();
    }

    function setPointer(event) {
      if (!points.length || reducedMotion.matches) return;
      const bounds = button.getBoundingClientRect();
      const x = event.clientX - bounds.left - button.clientLeft;
      const y = event.clientY - bounds.top - button.clientTop;
      const dx = pointer ? Math.max(-22, Math.min(22, x - pointer.x)) : 0;
      const dy = pointer ? Math.max(-22, Math.min(22, y - pointer.y)) : 0;
      pointer = { x, y, dx, dy };
      wake();
    }

    function pulse(target, power) {
      if (reducedMotion.matches) return;
      for (const point of points) {
        const impulse = influence(point, target) * power;
        point.vx += point.nx * impulse;
        point.vy += point.ny * impulse;
      }
      wake();
    }

    function releasePointer() {
      pressed = false;
      pointer = null;
      wake();
    }

    button.addEventListener("pointerenter", event => {
      if (event.pointerType !== "touch") setPointer(event);
    });
    button.addEventListener("pointermove", event => {
      if (event.pointerType !== "touch" || pressed) setPointer(event);
    });
    button.addEventListener("pointerdown", event => {
      if (!event.isPrimary || event.button !== 0 || reducedMotion.matches) return;
      setPointer(event);
      if (!pointer) return;
      pressed = true;
      pulse(pointer, -98);
    });
    button.addEventListener("pointerup", event => {
      if (!event.isPrimary || !pressed) return;
      if (pointer) pulse(pointer, 88);
      pressed = false;
      if (event.pointerType === "touch") releasePointer();
    });
    button.addEventListener("pointerleave", releasePointer);
    button.addEventListener("pointercancel", releasePointer);

    const isActivationKey = event => event.key === "Enter" ||
      (event.key === " " && (button.tagName === "BUTTON" || event.target.matches('input[type="radio"]')));
    button.addEventListener("keydown", event => {
      if (!event.repeat && isActivationKey(event)) {
        keyboardPressed = true;
        pulse({ x: width / 2, y: height / 2 }, -142);
      }
    });
    button.addEventListener("keyup", event => {
      if (keyboardPressed && isActivationKey(event)) {
        keyboardPressed = false;
        pulse({ x: width / 2, y: height / 2 }, 108);
      }
    });
    button.addEventListener("blur", () => { keyboardPressed = false; });

    reducedMotion.addEventListener("change", () => {
      if (!reducedMotion.matches) return;
      stop();
      pressed = false;
      pointer = null;
      restoreRestingShape();
    });

    measure();
    if ("ResizeObserver" in window) {
      new ResizeObserver(measure).observe(button);
    } else {
      window.addEventListener("resize", measure);
    }
  }

  const transmissionToggle = document.getElementById("transmission-toggle");
  const transmission = document.getElementById(transmissionToggle?.getAttribute("aria-controls"));
  if (transmissionToggle && transmission) {
    transmissionToggle.addEventListener("click", () => {
      const isVisible = transmissionToggle.getAttribute("aria-pressed") === "true";
      transmissionToggle.setAttribute("aria-pressed", String(!isVisible));
      transmission.setAttribute("aria-hidden", String(isVisible));
    });
    transmissionToggle.hidden = false;
  }

  const relayToggle = document.getElementById("relay-toggle");
  const relayStatus = document.getElementById("relay-status");
  const relayConsole = relayToggle?.closest(".gc-console");
  if (relayToggle && relayStatus && relayConsole) {
    relayToggle.addEventListener("click", () => {
      const isOnline = relayToggle.getAttribute("aria-pressed") !== "true";
      relayToggle.setAttribute("aria-pressed", String(isOnline));
      relayConsole.classList.toggle("is-offline", !isOnline);
      relayStatus.textContent = isOnline ? "Online" : "Offline";
    });
    relayToggle.hidden = false;
  }

  document.querySelectorAll("[data-soft-body]").forEach(addSoftBody);
})();
