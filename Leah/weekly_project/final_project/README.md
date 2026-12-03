# Morphogenesis

A p5.js drawing tool for growing and editing reaction–diffusion textures. Extract the folder and open `index.html` in a browser.

## Drawing

1. **Boundary (1).** Draw a closed outline to add a growth area. Each loop adds to the existing region. New cells use the selected pattern preset; where the loop overlaps existing cells, only those overlapping cells are reassigned and reseeded with that preset. Other existing cells keep their pattern and concentrations. Connected areas continue to evolve together through diffusion. **Reset boundary** clears all growth areas and their local guide/width edits.
2. **Direction (2).** Draw a curve in the growth area. Its tangent steers nearby stripes by increasing diffusion along the tangent and decreasing diffusion across it.
3. **Width (3).** Move the slider to adjust visual stripe thickness throughout the drawing. Hold the mouse button or drag over the canvas to increase local thickness; longer holds keep increasing it without a fixed size cap. Width changes the ink threshold for drawing the concentration field. Very long holds can make the affected area appear nearly solid.
4. **Spacing (4).** Draw a pair of roughly parallel strokes of similar length. Their median perpendicular separation sets a target center-to-center spacing near the pair. The target is approximate and limited by the grid and diffusion range. Press Escape to discard an unfinished pair.

Boundary, direction, and spacing drawings are applied on release. Direction and spacing changes take simulation time to appear, especially where an established pattern must rearrange. **Show guides** displays committed strokes. **Regrow** reseeds the current growth region and retains the guides' effects. **Pause** holds the current concentrations while you adjust the appearance.

The **Pattern** menu selects stripes, spots, or coral-like growth for newly drawn cells and for existing cells inside the overlap.

Choose the stroke and canvas colors separately or swap them. **Add image** places a locally opened image behind the pattern, with a cover crop and adjustable opacity. **Export PNG** saves the artwork at four times the current grid dimensions (4384 × 4384 pixels at the default resolution), including the background image and excluding the guide overlays.

## Resolution

The simulation uses one square `gridSize`, initially 1096 cells per side. The **Resolution** −/+ controls change it by 274 cells, from 548 to 1644, and show the actual grid dimensions. The drawing and guides are resampled when the grid changes. Larger grids may run more slowly; export dimensions scale with the grid.

Brush distances in `BRUSH` are displayed pixels: direction guides have a 24 px radius, width strokes have a 20 px radius, and spacing edits have a maximum 62 px radius around the midpoint between the guides. Their influence fades smoothly toward the edge. `pixelsToCells()` converts these distances to grid cells when painting, keeping brush coverage consistent across resolutions. Stored paths and simulation fields use grid cells; there is no reference grid or brush scale.

Use the **Speed** −/+ controls to adjust the number of simulation steps per frame from 1 to 12 (default 6). More steps advance the pattern faster but may make the interface less responsive, especially at higher resolutions.

## Source

- `sketch.js` uses p5's global `setup()`, `draw()`, and `windowResized()` functions. It handles input, field painting, and rendering.
- `simulation.js` contains the Gray–Scott step, a masked no-flux boundary, and a symmetric directional diffusion stencil.
- `smooth.js` reuses the supplied `KalmanFilter2D` class for the pointer paths.
- `style.css` styles the DOM controls layered over the canvas.
- `vendor/` contains [p5.js 1.11.11](https://github.com/processing/p5.js/tree/v1.11.11) and its license.
