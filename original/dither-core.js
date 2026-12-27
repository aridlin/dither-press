const DitherPress = (() => {
  const swatches = getComputedStyle(document.documentElement);
  const colors = ["--ink", "--rust", "--orange", "--paper"].map(name => {
    const hex = swatches.getPropertyValue(name).trim().slice(1);
    return hex.match(/../g).map(channel => Number.parseInt(channel, 16));
  });
  const palettes = { 2: [[0, 0, 0], [255, 255, 255]], 3: [colors[0], colors[2], colors[3]], 4: colors };

  const clamp = value => Math.max(0, Math.min(1, value));
  const bayer = [
     0, 32,  8, 40,  2, 34, 10, 42,
    48, 16, 56, 24, 50, 18, 58, 26,
    12, 44,  4, 36, 14, 46,  6, 38,
    60, 28, 52, 20, 62, 30, 54, 22,
     3, 35, 11, 43,  1, 33,  9, 41,
    51, 19, 59, 27, 49, 17, 57, 25,
    15, 47,  7, 39, 13, 45,  5, 37,
    63, 31, 55, 23, 61, 29, 53, 21,
  ];

  // Rank the cells by radius so an intermediate tone grows a dot of the right area.
  function rankDotPixels(size) {
    const center = (size - 1) / 2;
    const ranks = new Uint8Array(size * size);
    Array.from({ length: ranks.length }, (_, index) => {
      const x = index % size - center;
      const y = Math.floor(index / size) - center;
      return { index, radius: x * x + y * y };
    }).sort((first, second) => first.radius - second.radius)
      .forEach(({ index }, rank) => { ranks[index] = rank; });
    return ranks;
  }

  const dotSize = 7;
  const dotRanks = rankDotPixels(dotSize);
  const hybridSize = 5;
  const hybridRanks = rankDotPixels(hybridSize);
  const hybridDotArea = 13;

  // One monochrome texture: rows are pattern families, columns are ink coverages.
  // The atlas is redrawn from the layout in the supplied reel still.
  const tileSize = 8;
  const densitySteps = 8;
  const atlasWidth = tileSize * (densitySteps + 1);
  // Two evenly spaced stripes widen in turn as coverage increases.
  const barOrder = [6, 2, 0, 4, 7, 3, 1, 5];
  const bandOrder = [0, 4, 2, 6, 1, 5, 3, 7];
  const patternRows = [
    (x, y) => ((x >> 1) + (y >> 1)) % 2,     // checks
    (_x, y) => barOrder[y],                  // horizontal bars
    x => barOrder[x],                        // vertical bars
    (x, y) => bandOrder[(x + y) % tileSize],  // rising diagonals
    (x, y) => bandOrder[(x - y + tileSize) % tileSize],
    (x, y) => (x % 4 - 1.5) ** 2 + (y % 4 - 1.5) ** 2, // dots
  ];
  const atlas = new Uint8Array(atlasWidth * tileSize * patternRows.length);

  patternRows.forEach((score, row) => {
    const pixels = Array.from({ length: tileSize ** 2 }, (_, index) => ({
      index,
      score: score(index % tileSize, Math.floor(index / tileSize)),
    }));
    pixels.sort((a, b) => a.score - b.score || bayer[a.index] - bayer[b.index]);

    for (let density = 1; density <= densitySteps; density++) {
      const coverage = density * tileSize;
      for (let rank = 0; rank < coverage; rank++) {
        const { index } = pixels[rank];
        const atlasX = density * tileSize + index % tileSize;
        const atlasY = row * tileSize + Math.floor(index / tileSize);
        atlas[atlasY * atlasWidth + atlasX] = 1;
      }
    }
  });

  const { CHECKS, HORIZONTAL, VERTICAL, RISING, FALLING, DOTS } = {
    CHECKS: 0, HORIZONTAL: 1, VERTICAL: 2, RISING: 3, FALLING: 4, DOTS: 5,
  };

  function rankStripePixels(score) {
    const order = Array.from({ length: tileSize ** 2 }, (_, index) => ({
      x: index % tileSize,
      y: Math.floor(index / tileSize),
    }));
    order.sort((a, b) => score(a.x, a.y) - score(b.x, b.y));
    return order;
  }

  function withStripeRows(score) {
    const texture = atlas.slice();
    const order = rankStripePixels(score);

    for (let density = 1; density <= densitySteps; density++) {
      const column = density * tileSize;
      order.forEach(({ x, y }, rank) => {
        const mark = Number(rank < density * tileSize);
        texture[(HORIZONTAL * tileSize + y) * atlasWidth + column + x] = mark;
        texture[(VERTICAL * tileSize + x) * atlasWidth + column + y] = mark;
      });
    }
    return texture;
  }

  const brokenAtlas = withStripeRows((x, y) => {
    const phase = (x + 2 * Math.floor(y / 2)) % tileSize;
    return (bandOrder[y] + (phase >= 5 ? 3 : 0)) * tileSize + phase;
  });
  // The main horizontal run widens in place. A second run enters across the tile seam.
  const horizontalSwatches = [
    "00000000",
    "00010000",
    "00011000",
    "00011001",
    "10011001",
    "10011101",
    "11011101",
    "11011111",
    "11111111",
  ];
  horizontalSwatches.forEach((swatch, density) => {
    for (let y = 0; y < tileSize; y++) {
      const start = (HORIZONTAL * tileSize + y) * atlasWidth + density * tileSize;
      brokenAtlas.fill(Number(swatch[y]), start, start + tileSize);
    }
  });

  const wideOrder = [7, 5, 3, 1, 0, 2, 4, 6];
  const stripeAtlases = {
    original: atlas,
    even: withStripeRows((_x, y) => bandOrder[y]),
    wide: withStripeRows((_x, y) => wideOrder[y]),
    broken: brokenAtlas,
  };

  function tiledAtlas({ width, height, values, pattern = () => RISING }, lastTone, texture) {
    return (x, y) => {
      const point = y * width + x;
      const tone = values[point] * lastTone;
      const base = Math.floor(tone);
      const density = Math.round((tone - base) * densitySteps);
      const row = pattern(x / (width - 1), y / (height - 1));
      const atlasX = density * tileSize + x % tileSize;
      const atlasY = row * tileSize + y % tileSize;
      return base + texture[atlasY * atlasWidth + atlasX];
    };
  }

  function atkinsonHalftone({ width, height, values }, lastTone) {
    const columns = Math.ceil(width / hybridSize);
    const rows = Math.ceil(height / hybridSize);
    const errors = new Float32Array(columns * rows);
    const marks = new Int8Array(columns * rows);
    const dotCoverage = hybridDotArea / hybridRanks.length;
    const neighbors = [[1, 0], [2, 0], [-1, 1], [0, 1], [1, 1], [0, 2]];

    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const cell = row * columns + column;
        const startX = column * hybridSize;
        const startY = row * hybridSize;
        const endX = Math.min(startX + hybridSize, width);
        const endY = Math.min(startY + hybridSize, height);
        let residual = 0;
        for (let y = startY; y < endY; y++) {
          for (let x = startX; x < endX; x++) {
            const tone = values[y * width + x] * lastTone;
            residual += tone - Math.round(tone);
          }
        }

        const area = (endX - startX) * (endY - startY);
        const demand = residual / area + errors[cell];
        const mark = Math.abs(demand) >= dotCoverage / 2 ? Math.sign(demand) : 0;
        marks[cell] = mark;

        // Atkinson spreads one eighth of the error to each of six later cells.
        const error = (demand - mark * dotCoverage) / 8;
        for (const [dx, dy] of neighbors) {
          const nextColumn = column + dx;
          const nextRow = row + dy;
          if (nextColumn >= 0 && nextColumn < columns && nextRow < rows) {
            errors[nextRow * columns + nextColumn] += error;
          }
        }
      }
    }

    return (x, y) => {
      const cell = Math.floor(y / hybridSize) * columns + Math.floor(x / hybridSize);
      const mark = marks[cell];
      const dotRank = hybridRanks[(y % hybridSize) * hybridSize + x % hybridSize];
      const tone = values[y * width + x] * lastTone;
      const base = Math.round(tone);
      // Keep the source edges at pixel resolution. Only the dot placement uses a cell grid.
      return dotRank < hybridDotArea && mark * (tone - base) > 0 ? base + mark : base;
    };
  }

  // Nested masks in screen space. A 3-pixel pitch would seam at the
  // edge of an 8px tile, so alternate gaps of three, three and two.
  const lineRank = [0, 5, 3, 1, 7, 4, 2, 6];
  const smartRanks = [
    (x,y) => bayer[8*y+x] >> 3,
    (_,y) => lineRank[y],
    x => lineRank[x],
    (x,y) => bandOrder[(x+y)&7],
    (x,y) => bandOrder[(x-y)&7],
    (x,y) => [0,2,5,3, 1,4,7,6, 5,3,0,2, 7,6,1,4][4*(y&3)+(x&3)],
  ];
  function smartMark(row, x, y, density) {
    return smartRanks[row](x&7, y&7) < density;
  }

  // Reserve broad solid cels. Thin hatch lines cover only the intervals
  // between cels. Draw the contour on the darker side of a jump.
  function smartScreen({width, height, values, pattern}, lastTone) {
    return (x,y) => {
      const i = y*width+x;
      const v = values[i];
      const left = x ? values[i-1] : v;
      const right = x+1 < width ? values[i+1] : v;
      const up = y ? values[i-width] : v;
      const down = y+1 < height ? values[i+width] : v;
      if (Math.max(left,right,up,down)-v > .16) return 0;
      const t = v*lastTone;
      const base = Math.floor(t);
      const f = t-base;
      if (f < .29) return base;
      if (f > .71) return base+1;
      const row = pattern ? pattern(x/Math.max(1,width-1),y/Math.max(1,height-1))
        : v < .28 ? RISING : v > .78 ? CHECKS : HORIZONTAL;
      const density = f < .39 ? 2 : f < .5 ? 3 : f < .61 ? 5 : 6;
      return base + Number(smartMark(row,x,y,density));
    };
  }

  // Keep the hue of each source pixel, grouping similar pigments.
  // Bright edges face the light. The opposite edge gets a hatched rim.
  function smartColor({width, height, values, rgba, context}) {
    const out = context.createImageData(width,height);
    const dst = out.data;
    const ink = [49,37,43];
    const paper = [246,244,232];
    for (let y=0; y<height; y++) {
      for (let x=0; x<width; x++) {
        const i = y*width+x, o = 4*i;
        const v = values[i];
        const right = i+Math.min(7,width-x-1);
        const below = i+width*Math.min(5,height-y-1);
        let edge = false;
        for (const j of [x ? i-1:i, x+1<width ? i+1:i, y ? i-width:i, y+1<height ? i+width:i]) {
          const k = j*4;
          if (values[j]-v > .16 || (values[j] >= v &&
              Math.abs(rgba[k]-rgba[o])+Math.abs(rgba[k+1]-rgba[o+1])+Math.abs(rgba[k+2]-rgba[o+2]) > 195)) {
            edge = true;
            break;
          }
        }
        // Avoid inking a line twice when the source already contains
        // narrow stripes, pencil strokes or other high-frequency marks.
        const h = x>0 && x+1<width && Math.abs(values[i-1]-v)>.1 && Math.abs(values[i+1]-v)>.1;
        const w = y>0 && y+1<height && Math.abs(values[i-width]-v)>.1 && Math.abs(values[i+width]-v)>.1;
        const fine = h || w;
        const rim = v < .91 && ((Math.abs(values[right]-v)>.12 && Math.abs(values[Math.max(i,right-2)]-v)>.12)
          || (Math.abs(values[below]-v)>.12 && Math.abs(values[Math.max(i,below-2*width)]-v)>.12));
        const slope = Math.abs(values[right]-v)+Math.abs(values[below]-v);
        const level = Math.round(v*6);
        const hatch = rim ? smartMark(HORIZONTAL,x,y,3)
          : v < .33 ? smartMark(RISING,x,y,2)
          : v < .91 && slope > .025 && level/6-v > .045 && smartMark(HORIZONTAL,x,y,2);
        const gray = .2126*rgba[o]+.7152*rgba[o+1]+.0722*rgba[o+2];
        for (let c=0;c<3;c++) {
          const pigment = level*42.5 + 32*Math.round((rgba[o+c]-gray)/32);
          const base = ink[c]+(paper[c]-ink[c])*clamp(pigment/255);
          dst[o+c] = v < .09 ? ink[c] : fine ? base : edge ? ink[c]
            : hatch ? .62*base+.38*ink[c] : base;
        }
        dst[o+3] = 255;
      }
    }
    context.putImageData(out,0,0);
  }

  const screens = {
    smart: { label: "Smartass Dither", prepare: smartScreen },
    bayer: { label: "Bayer", threshold: (x, y) => (bayer[(y % 8) * 8 + x % 8] + .5) / 64 },
    halftone: {
      label: "Halftone",
      threshold: (x, y) => 1 - (dotRanks[(y % dotSize) * dotSize + x % dotSize] + .5) / dotRanks.length,
    },
    atkinson: { label: "Atkinson halftone", prepare: atkinsonHalftone },
    tile: {
      label: "Dumb-ass dither",
      prepare: tiledAtlas,
    },
  };


  function paint(sample, { screen: screenName, tones, stripes = "broken" }) {
    const { context, width, height, values } = sample;
    if (screenName === "smart" && tones === "color") return smartColor(sample);
    const screen = screens[screenName];
    const palette = palettes[tones];
    const lastTone = palette.length - 1;
    const toneAt = screen.prepare?.(sample, lastTone, stripeAtlases[stripes]) ?? ((x, y) => {
      const intensity = values[y * width + x] * lastTone;
      const lower = Math.floor(intensity);
      return intensity - lower > screen.threshold(x, y) ? lower + 1 : lower;
    });
    const pixels = context.createImageData(width, height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const [red, green, blue] = palette[toneAt(x, y)];
        const offset = 4 * (y * width + x);
        pixels.data[offset] = red;
        pixels.data[offset + 1] = green;
        pixels.data[offset + 2] = blue;
        pixels.data[offset + 3] = 255;
      }
    }
    context.putImageData(pixels, 0, 0);
  }

  const backdrop = document.querySelector(".press-backdrop");
  const backdropContext = backdrop?.getContext("2d");
  if (backdropContext) {
    const { width, height } = backdrop;
    const values = new Float32Array(width * height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const u = x / width;
        const v = y / height;
        const cut = u - .48 * v;
        let tone = .05 + .26 * u + .14 * v;
        if (cut > .44 && cut < .72) tone = .48 + .32 * (cut - .44) / .28;
        if (u + .60 * v > 1.12) tone = .78 - .29 * v;
        values[y * width + x] = clamp(tone);
      }
    }
    paint({ context: backdropContext, width, height, values,
            pattern: (x, y) => x - .48 * y > .44 ? RISING : DOTS },
          { screen: "tile", tones: 4 });
  }

  return { paint, clamp, smartMark, screens, patterns: { CHECKS, HORIZONTAL, VERTICAL, RISING, FALLING, DOTS } };
})();
