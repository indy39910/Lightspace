# Lightspace brand assets

Use the **Swept stem** lamp for both the standalone icon and the wordmark. The standalone SVG centres the lamp in a square frame for small icon placements.

| File | Use |
| --- | --- |
| lightspace-mark.svg | Black square icon on a light surface |
| lightspace-mark-mono.svg | Square icon in one colour |
| lightspace-wordmark.svg | Black Swept stem wordmark on a light surface |
| lightspace-wordmark-mono.svg | One-colour wordmark for inline SVG and print |
| lightspace-wordmark-dark.svg | White Swept stem wordmark on a dark surface |
| preview.html | Offline sizes, sidebar placement and four mark studies |

## Placement

- **Minimum size** is 16 px square for the mark and 80 px wide for the wordmark. Use the wordmark at **28 px tall** in the desktop sidebar.
- **Clear space** on every side of the visible artwork is at least one shade width, measured horizontally across the silhouette. The SVG’s own viewBox padding counts toward that space.
- **One colour** uses SVG `currentColor`. Set the CSS `color` on inline SVG artwork. A standalone SVG loaded through an image element does not inherit page colour.
- Keep the original proportions and baseline. Avoid rotating the shade, squeezing the wordmark, moving the letters, or adding a shadow, glow or background shape to the artwork.

## Construction

In the original wordmark, the stem measures **1,490 units** from cap line to baseline in the Inter Display master. The stem and base share a **252-unit** width from the lowercase i stem. The foot spans **955 units** from the ink width of Inter Display’s capital L. The cone points down-right at **40°**. The wordmark uses the Swept stem lamp scaled up 18.8% in both dimensions relative to the lettering, with its foot on the baseline. The standalone mark uses the same Swept stem outline in a square frame. The opening is transparent in all five production SVGs.

| Surface | Lamp | Lettering |
| --- | --- | --- |
| Light | `#000000` | `#000000` |
| Dark | `#FFFFFF` | `#FFFFFF` |
| One colour | `currentColor` | `currentColor` |

Every SVG has a transparent background and a transparent shade opening.

The lettering uses outlined [Inter Display SemiBold](https://github.com/rsms/inter/blob/master/docs/font-files/InterDisplay-SemiBold.woff2) by Rasmus Andersson under the [SIL Open Font License 1.1](https://github.com/rsms/inter/blob/master/LICENSE.txt). These assets contain the wordmark artwork only.

The offline preview includes a sidebar mock-up with fictional course labels.
