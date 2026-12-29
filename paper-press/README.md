# Paper Press

Dither Press for paper. The sheet supplies the white. Black carries every word, boundary and machine-readable mark. Paper Ink contributes the shared rules, connected frames and compact body type. Keep clipped corners, three masthead strokes and broken stripes from Dither Press.

![Black thermal proof at 448 dots](proof.png)

## Ink

| Output | Channels | Use |
| --- | --- | --- |
| K | 1-bit black | Thermal rolls and monochrome documents |
| K+M | Black and 100% process magenta | Emphasis on white stock |
| K+C | Black and 100% process cyan | Alternate accent |

Use one optional process colour per sheet. Vary coverage with the original 8 × 8 atlas. Keep text on open paper and reserve stripes for an edge or a patch of shading. A proof must still read when every accent becomes black.

## Print a proof

Run `python3 paper_press.py` from this directory with Pillow installed. This writes a 1-bit PNG and two separated CMYK TIFFs. The TIFFs use only 0 and 255 in the selected process channels. A printer driver may convert colours. Use a separation-preserving print workflow when the actual plates matter.

Archivo Black and IBM Plex Mono come from the [bundled art folder](../dither-press/art/). Set `PAPER_INK_FONT` to a local Fantasque Sans Mono TTF to use Paper Ink lettering for body copy. The stripe atlas comes from [the original experiments](../original/dumbass-dither-broken-stripes.png).

## Make a slip

```python
from paper_press import Roll

sheet = Roll(width=448)
sheet.masthead("WORKSHOP  /  04", "Material test")
sheet.begin("01   Paper")
sheet.line("Uncoated stock")
sheet.rule()
sheet.line("80 g/m²", 26, "bold")
sheet.end()
sheet.render().save("slip.png", dpi=(203.2, 203.2))
```

At 8 dots/mm, centre 448 dots on 57 mm paper for 56 mm of print and 0.5 mm clear on each side. Use 384 dots for a 48 mm head. Set the printer to actual size. Roll width and printable width are separate settings.

Break long descriptions into lines before drawing. Labels shrink down to 16 dots and raise an error if they still overflow. Keep codes at integer module widths with their quiet zones. Check the rendered codes again after any changes in print resolution.

For A4, retain the hierarchy at larger scale. Use a single connected frame, a wide title beside one screened illustration, and open areas for writing. The supplied Python renderer targets continuous rolls.
