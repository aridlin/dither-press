# Dither Press

A design language for interfaces with printed texture, cut corners and high-contrast type. The original browser experiments and the component kit used by [Aridlin Recovery](https://github.com/aridlin/aridlin-recovery) and [Files](https://github.com/aridlin/aridlin-files) live here together.

[Paper Press](paper-press/README.md) adapts the system for monochrome thermal rolls and optional process magenta or cyan.

[Visual guide and examples](dither-press/GUIDE.md) · [Component reference](dither-press/README.md) · [Original showcase](original/dither.html) · [Image converter](original/dither-converter.html)

![Dither Press component gallery](dither-press/preview.png)

## Try the original screens

Open [original/dither.html](original/dither.html) directly in a browser. Use **Image Threshold** to convert an image locally and save a PNG. The showcase and converter share [the JavaScript renderer](original/dither-core.js). Keep the stylesheets, scripts and pages together when copying the examples.

The [original folder](original/) includes the Dumb-ass and Smartass dither atlases, stripe variants, and the [FT theme](original/dither-ft-theme.hpp) with a [C++ demo](original/dither-ft-demo.cpp) that requires [FT](https://github.com/aridlin/ft). These files began alongside [Signal Geometry](https://github.com/aridlin/signal-geometry).

## Build with the kit

Open [the web controls](dither-press/web/index.html) locally or launch the desktop gallery from the repository root with Python 3.11+ and PyQt6.

```sh
python3 dither-press/gallery.py
python3 dither-press/studio.py
python3 -B tests/test_dither_press.py
```

The [kit](dither-press/) includes the Qt controls, [Windows Forms drawing helpers](dither-press/Press.cs), [Ghostty](dither-press/ghostty/), [Hyprland shaders](dither-press/hyprland/) and [Neovim theme](dither-press/press.lua). Keep the bundled font and third-party notices with their assets. See [rights and dependencies](dither-press/README.md#rights-and-dependencies).
