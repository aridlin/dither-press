(() => {
  const fileInput = document.getElementById("source-file");
  const dropZone = document.getElementById("drop-zone");
  const original = document.getElementById("original");
  const converted = document.getElementById("converted");
  const sourceName = document.getElementById("file-name");
  const resolution = document.getElementById("resolution");
  const download = document.getElementById("download");
  const status = document.getElementById("converter-status");
  const method = document.getElementById("method");
  const threshold = document.getElementById("threshold");
  const thresholdValue = document.getElementById("threshold-value");
  const pixelSize = document.getElementById("pixel-size");
  const pixelSizeValue = document.getElementById("pixel-size-value");
  const smoothOutput = document.getElementById("smooth-output");
  const { paint, clamp } = DitherPress;

  function makeSample() {
    const canvas = document.createElement("canvas");
    canvas.width = 960;
    canvas.height = 720;
    const context = canvas.getContext("2d");
    const sky = context.createLinearGradient(0, 0, 0, 530);
    sky.addColorStop(0, "#252525");
    sky.addColorStop(1, "#b0b0b0");
    context.fillStyle = sky;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "#e6e6e6";
    context.beginPath();
    context.arc(650, 249, 150, 0, 2 * Math.PI);
    context.fill();

    const slopes = [
      { color: "#aaa", points: [[0, 430], [230, 300], [430, 400], [585, 355], [960, 475]] },
      { color: "#737373", points: [[0, 508], [245, 375], [388, 445], [498, 415], [960, 541]] },
      { color: "#424242", points: [[0, 596], [350, 529], [540, 563], [747, 455], [960, 538]] },
      { color: "#1c1c1c", points: [[0, 655], [280, 625], [470, 665], [756, 561], [960, 615]] },
    ];
    for (const { color, points } of slopes) {
      context.fillStyle = color;
      context.beginPath();
      points.forEach(([x, y], index) => index === 0 ? context.moveTo(x, y) : context.lineTo(x, y));
      context.lineTo(960, 720);
      context.lineTo(0, 720);
      context.fill();
    }
    return canvas;
  }

  let source = { image: makeSample(), name: "Sample image", stem: "dither-sample", width: 960, height: 720 };
  const previewGrid = document.createElement("canvas");
  let previewSample;
  let revision = 0;
  let frame = 0;

  function showStatus(message) {
    status.textContent = message;
    status.hidden = !message;
  }

  function luminosity(pixels, width, height) {
    const values = new Float32Array(width * height);
    for (let index = 0; index < values.length; index++) {
      const offset = index * 4;
      values[index] = (pixels[offset] * .2126 + pixels[offset + 1] * .7152 + pixels[offset + 2] * .0722) / 255;
    }
    return values;
  }

  function drawSource(canvas, { image }, width, height) {
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.fillStyle = "#fff";
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    return context;
  }

  function sampleSource(canvas, sourceImage, width, height) {
    const context = drawSource(canvas, sourceImage, width, height);
    const rgba = context.getImageData(0, 0, width, height).data;
    return { context, width, height, rgba, values: luminosity(rgba, width, height) };
  }

  function options() {
    return {
      screen: method.value,
      tones: document.querySelector('[name="tones"]:checked').value,
      cutoff: Number(threshold.value) / 100,
      pixelSize: Number(pixelSize.value),
      smooth: smoothOutput.checked,
    };
  }

  function applyConversion(sample, settings) {
    const { values } = sample;
    const bias = .5 - settings.cutoff;
    const shifted = bias === 0 ? values : values.map(value => clamp(value + bias));
    paint({ ...sample, values: shifted }, settings);
  }

  function gridSize({ width, height }, step) {
    return { width: Math.ceil(width / step), height: Math.ceil(height / step) };
  }

  function drawOutput(canvas, grid, sourceImage, settings) {
    const context = canvas.getContext("2d");
    const size = gridSize(sourceImage, settings.pixelSize);
    const width = size.width * settings.pixelSize * (canvas.width / sourceImage.width);
    const height = size.height * settings.pixelSize * (canvas.height / sourceImage.height);
    context.imageSmoothingEnabled = settings.smooth;
    context.drawImage(grid, 0, 0, width, height);
  }

  function refreshPreview() {
    const settings = options();
    const grid = gridSize(source, settings.pixelSize);
    const width = Math.min(grid.width, converted.width);
    const height = Math.min(grid.height, converted.height);
    if (!previewSample || previewSample.width !== width || previewSample.height !== height) {
      previewSample = sampleSource(previewGrid, source, width, height);
    }
    applyConversion(previewSample, settings);
    drawOutput(converted, previewGrid, source, settings);
    converted.classList.toggle("is-smooth", settings.smooth);
  }

  function queuePreview() {
    thresholdValue.value = threshold.value + "%";
    pixelSizeValue.value = pixelSize.value + " px";
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      refreshPreview();
    });
  }

  function displaySource(next) {
    const scale = Math.min(1, 900 / next.width, 720 / next.height);
    const width = Math.max(1, Math.round(next.width * scale));
    const height = Math.max(1, Math.round(next.height * scale));
    drawSource(original, next, width, height);

    converted.width = width;
    converted.height = height;
    previewSample = null;
    source = next;
    sourceName.textContent = next.name;
    resolution.textContent = next.width + " × " + next.height;
    refreshPreview();
  }

  async function loadFile(file) {
    if (!file) return;
    const request = ++revision;
    if (file.size > 50 * 1024 * 1024) {
      showStatus("Choose an image no larger than 50 MiB.");
      return;
    }

    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      if (request !== revision) return;
      const width = image.naturalWidth;
      const height = image.naturalHeight;
      if (width * height > 16_000_000 || Math.max(width, height) > 8192) {
        showStatus("Choose an image under 16 megapixels and at most 8192 px on either side.");
        return;
      }
      displaySource({ image, width, height, name: file.name, stem: file.name.replace(/\.[^.]+$/, "") || "image" });
      showStatus("");
    } catch {
      if (request === revision) showStatus("This image couldn’t be opened. Try a PNG, JPEG, or WebP.");
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function savePng() {
    const selected = source;
    const settings = options();
    const sourceRevision = revision;
    download.disabled = true;
    showStatus("Preparing PNG…");
    try {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const grid = document.createElement("canvas");
      const size = gridSize(selected, settings.pixelSize);
      applyConversion(sampleSource(grid, selected, size.width, size.height), settings);
      const canvas = settings.pixelSize === 1 ? grid : document.createElement("canvas");
      if (canvas !== grid) {
        canvas.width = selected.width;
        canvas.height = selected.height;
        drawOutput(canvas, grid, selected, settings);
      }
      const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("PNG export failed");

      const link = document.createElement("a");
      const url = URL.createObjectURL(blob);
      link.href = url;
      link.download = selected.stem + "-dither.png";
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
      if (sourceRevision === revision) showStatus("");
    } catch {
      if (sourceRevision === revision) showStatus("The PNG couldn’t be created. Try a smaller image.");
    } finally {
      download.disabled = false;
    }
  }

  fileInput.addEventListener("change", () => {
    loadFile(fileInput.files[0]);
    fileInput.value = "";
  });
  dropZone.addEventListener("dragover", event => {
    event.preventDefault();
    dropZone.classList.add("is-dragging");
  });
  dropZone.addEventListener("dragleave", event => {
    if (!dropZone.contains(event.relatedTarget)) dropZone.classList.remove("is-dragging");
  });
  dropZone.addEventListener("drop", event => {
    event.preventDefault();
    dropZone.classList.remove("is-dragging");
    loadFile(event.dataTransfer.files[0]);
  });
  const colorOption = document.getElementById("source-color");
  let previousTone = "2";
  function updatePalette() {
    const smart = method.value === "smart";
    colorOption.hidden = !smart;
    const tone = document.querySelector('[name="tones"]:checked').value;
    if (smart && tone !== "color") {
      previousTone = tone;
      colorOption.querySelector("input").checked = true;
    } else if (!smart && tone === "color") {
      document.querySelector('[name="tones"][value="' + previousTone + '"]').checked = true;
    }
  }
  method.addEventListener("change", () => {
    updatePalette();
    queuePreview();
  });
  updatePalette();
  threshold.addEventListener("input", queuePreview);
  pixelSize.addEventListener("input", queuePreview);
  smoothOutput.addEventListener("change", queuePreview);
  document.querySelectorAll('[name="tones"]').forEach(input => input.addEventListener("change", queuePreview));
  download.addEventListener("click", savePng);

  displaySource(source);
  download.disabled = false;
})();
