<div class="header">
</div>

<div class="page-body">

## Morphogenesis

#### A sketch-based drawing tool for reaction-diffusion textures.
Extract the folder and open `index.html` in a browser.


<figure id="433649b0-630c-8016-9f66-cb7d7e7d2a81" class="image" data-notion-image="readme-files/image.png" dir="ltr">
<a href="readme-files/image.png"><img src="readme-files/image.png" style="width:576px" /></a>
</figure>

<figure id="433649b0-630c-80a7-b3e2-d2d80c463e69" class="image" data-notion-image="readme-files/image 1.png" dir="ltr">
<a href="readme-files/image 1.png"><img src="readme-files/image 1.png" style="width:2266px" /></a>
</figure>

<figure id="433649b0-630c-80a9-af16-c13002fbfd93" class="image" data-notion-image="readme-files/image 2.png" dir="ltr">
<a href="readme-files/image 2.png"><img src="readme-files/image 2.png" style="width:2272px" /></a>
</figure>

## Drawing
### The web version can be found in  <a href="https://tzulunhuang.com/projects/morphogenesis/index.html">Try out the tool</a>
### Project video can be found <a href ="https://vimeo.com/1254480744?share=copy&fl=sv&fe=ci">here</a>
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


#### Introduction

For graphic novels or illustrations, patterns or textures are one of the key element to demonstrate visual styles. Pattern development that draw inspiration from nature is rich in detail, but could be hard and time consuming to develop by hand, such as reaction diffusion models or Voronoi patterns. However, they can be easily generated with mathematical models in computer graphics.

The main two types for texture generation in computer graphics are rasterization and procedural. Rasterization is taking an image and resample it across the whole surface. It can come with great details and is ready-to-use, but the memory cost is high, and it is difficult to resample and create unlimited pattern with no seams. Procedural pattern generation is defined mathematically, thus it’s much easier to generate unlimited patterns, and the memory storage is far less. However, it requires complicated setup to remap the textures for arbitrary surfaces, and the platform for setting up the textures is not what most 2D artists use in creative workflow, which makes it more difficult to apply these pattern in their works.

In this project, I am targeting the reaction-diffusion patten generation specifically. Current reaction-diffusion textures generation tools includes in-software brush and real-time simulation generator. For in-software brush, artists can build custom brushes from shapes or rasterized images, and define how those marks are applied as they draw. However, this depends on pre-made seamless Turin-inspired images. The variety of pattern dynamics is limited, and there’s no documentation on how these images were generated.

This is why I’m targeting simulation generators, the pattern keeps evolving in real time, and ongoing change is what I wanted to work with in *Morphogenesis*. The project explores how artists can shape a growing pattern by drawing directly on it.

#### Research Question

- What types of manipulation give users more artistic control in computational simulations?

<!-- -->

- How can it feel closer to hand drawing with computational simulations?

<!-- -->

- Proposed interactions that fulfills the question:
  - sketch-based edits

  <!-- -->

  - regional edits without influencing the rest simulation

  <!-- -->

  - simulation type selection

  <!-- -->

  - blending regional edges

  <!-- -->

  - control over medium properties (stroke size, distance)

#### Prior works

Current reaction–diffusion tools already let users seed or erase parts of a running pattern and vary its properties across the canvas.

- Existing tools and research

<figure id="433649b0-630c-80c5-ad5a-f31f887fb117" class="image" data-notion-image="readme-files/image 3.png" dir="ltr">
<a href="readme-files/image 3.png"><img src="readme-files/image 3.png" style="width:2270px" /></a>
</figure>

- <a href="https://itp.uni-frankfurt.de/~gros/StudentProjects/Projects_2020/projekt_schulz_kaefer/">Gray Scott model of reaction diffusion</a>

<!-- -->

- <a href="https://www.researchgate.net/publication/6011915_Complex_Patterns_in_a_Simple_System">John E Pearson, Complex patterns in a simple system</a>

<!-- -->

- <a href="https://www.karlsims.com/rdtool.html">Karl Sim’s RD tool</a> let users to seed and erase patterns through drawing on top of the simulation, and properties such as scale and orientation through slider bars.

<!-- -->

- <a href="https://web.engr.oregonstate.edu/~grimmc/content/papers/sbim2006rd/sbim2006rd.pdf">Phann & Grimms, **Sketching Reaction-Diffusion Texture** (2006)</a> Their system already let users define patterns with sketching forms and growth direction.

In current RD systems, manipulation often control over the whole simulation, such as cell size, stroke width, and growing direction. These works focus on growing simulation for the whole canvas, and did not provide regional edits. To be more specific, existing systems fall short on letting users to make regional edits based on free-hand sketching, and users having to refresh the whole canvas if they intend to change the pattern. It is somewhat difficult to include this pattern generation system to illustrator’s workflow due to lack of fine-control. As a result, I found it worth developing a system that enables users to revise on existing pattern with freehand manipulation, while preserving the surrounding composition.

The following are the limitations for existing RD simulators:

1.  Limited regional control for users( Can not edit existing patterns in user-selected regions)

<!-- -->

2.  Limited area definition on where the simulation take place.

<!-- -->

3.  Current user interaction is limited to scroller bars.

#### Project Scope:

This work focuses on letting users edit part of a texture in free-hand sketch without influencing the whole simulation. For art and design perspective, this enables users to make more variation and visual details for artistic intention.

The system takes 5 steps for drawing intended RD pattern:

1.  Select simulation pattern: Spot, Stripes, and Coral.

<!-- -->

2.  Select boundary of simulation. You can laser select any area in the canvas.

<!-- -->

3.  Draw direction: Draw a curve for nearby cells to follow

<!-- -->

4.  Width: Increase the width of pattern by holding mouse.

<!-- -->

5.  Spacing: Regrow the distance of simulation by drawing two parallel lines.

Users can change the resolution, simulation speed, and stroke/canvas colors, or add images to the canvas. After they reach desired result, they can download the texture in png format.

By direct manipulation and sketch-based editing, user reshape the selected area while preserving the surrounding composition.

#### Challenge

How to edit regional pattern without affecting the whole simulation?

Local editing is made possible by storing simulation per grid cells. Each cell has its own concentration, growth region, diffusion direction, diffusion scale, and width. Specify the region users want new simulation to take effect with lasso selection, so that ongoing simulation will only affects cells within that region.

- **Boundary (1):** Draw a loop to add an area. If it overlaps existing growth, only the overlapping cells are reassigned and reseeded; other cells retain their current pattern and concentrations (`addBoundary`)).

<!-- -->

- **Direction (2) and Spacing (4):** Their strokes change diffusion settings near the guides, so patterns gradually adjust in that area.

<!-- -->

- **Width (3):** Changes the visual stripe threshold locally; it doesn’t reset or reseed the reaction-diffusion state (`applyDirection and paintWidth`).

#### Technical Approach

<figure id="433649b0-630c-808b-9f1c-c21444db7698" class="image" data-notion-image="readme-files/image 4.png" dir="ltr">
<a href="readme-files/image 4.png"><img src="readme-files/image 4.png" style="width:2268px" /></a>
</figure>

`ReactionDiffusion` class is how RD system is simulated. There are two chemical concentrations on the grid, and is repeatedly updated using the **Gray–Scott reaction–diffusion model**. The visible stripes, spots, and coral shapes emerge from these updates.

The fundamental idea is: **chemicals spread between neighboring cells while reacting locally; the balance between those processes creates patterns.**

**1. Each grid cell holds two concentrations**

In the simulation.js:4:

- `a`: concentration of chemical A, initially `1`.

<!-- -->

- `b`: concentration of chemical B, initially `0`.

<!-- -->

- `region`: whether the cell belongs to a drawn growth area.

<!-- -->

- `feedRates` and `killRates`: local parameters controlling the pattern.

<!-- -->

- `diffusionScale`, `directionX`, and `directionY`: local controls for how chemicals spread.

These are flat typed arrays representing a 2D grid. `index(x, y)` converts coordinates into an array position. The grid has one extra cell around each edge to simplify neighbor access.

A uniform field of `A = 1, B = 0` would stay unchanged. `seedCells()` introduces small random patches of B, providing disturbances from which patterns can grow.

**2. Diffusion moves chemicals between neighbors**

For each cell, the simulator examines eight neighbors. Its diffusion calculation is equivalent to:

```code
lapA = sum of conductance × (neighborA − currentA)
lapB = sum of conductance × (neighborB − currentB)
```

A neighbor with more chemical contributes a positive amount; a neighbor with less contributes a negative amount. This tends to smooth concentration differences.

The arrays in your selection—\`east\`, `south`, `southEast`, and `southWest`—store **how strongly connected neighboring cells are**. Only four directions need storage because each connection is shared by both cells.

\[\`rebuildDiffusion()\` (line 152)\](simulation.js:152) calculates these connections:

- `diffusionScale` increases or decreases their strength.

<!-- -->

- Direction guides favor diffusion along a painted axis.

<!-- -->

- Connections crossing outside `region` are zero, so chemicals cannot leak through the outline.

Sharing each connection ensures that diffusion transfers equal and opposite amounts between its two cells.

**3. Reaction changes the chemicals inside each cell**

The core of simulation.js:185 is:

```code
reaction = A * B * B;

nextA = A + dt * (
  lapA - reaction + feed * (1 - A)
);

nextB = B + dt * (
  0.5 * lapB + reaction - (feed + kill) * B
);
```

Each term has a specific role:

- **`A * B * B`** consumes A and produces B. Existing B promotes further B production.

<!-- -->

- **`feed * (1 - A)`** replenishes A.

<!-- -->

- **`(feed + kill) * B`** removes B.

<!-- -->

- **`lapA`** **and** **`0.5 * lapB`** spread both chemicals, with B diffusing half as strongly as A.

Repeated local growth, depletion, replenishment, and spreading produce the larger structures. The pattern presets choose different feed and kill values.

**4. Every step updates the whole grid simultaneously**

`nextA` and `nextB` hold the newly calculated concentrations while `a` and `b` remain available for reading. After processing every active cell, the class swaps the buffers.

This prevents cells processed later in the loop from accidentally using already updated neighbors.

`dt` is the simulated time advanced per step. It normally equals `0.65` and is reduced when diffusion connections become stronger. Results are also clamped between `0` and `1`.

**5. The drawing tools edit the conditions around this process**

| Tool | What it changes |
|----|----|
| Boundary | Activates cells, assigns feed/kill values, and seeds growth. Overlapping cells are reassigned and reseeded. |
| Direction | Changes directional diffusion, encouraging stripes to follow the guide. |
| Spacing | Changes diffusion strength, adjusting the approximate pattern spacing. |
| Width | Changes the rendering threshold applied to B, making the visible ink thicker. |

That last distinction matters: **width changes appearance; direction and spacing change the simulation.**

In \[\`draw()\` (line 194)\](/sketch.js:194), the project runs several simulation steps per frame—six by default. Then `renderPattern()` converts the current **B concentration** into ink opacity, producing the artwork you see.

#### Result:

1.  The system enables variations of RD pattern, through totem-like style drawing.

<!-- -->

2.  <span class="mark highlight-red" data-notion-highlight="red">How is these generated textures applied to illustrations</span>

<!-- -->

3.  ( place a image-to-be-drawn beneath the generator)

<figure id="433649b0-630c-8052-b751-c31718920aec" class="image" data-notion-image="readme-files/image 5.png" dir="ltr">
<a href="readme-files/image 5.png"><img src="readme-files/image 5.png" style="width:584.984375px" /></a>
</figure>

<figure id="433649b0-630c-8081-9a01-f176cdeaab92" class="image" data-notion-image="readme-files/image 6.png" dir="ltr">
<a href="readme-files/image 6.png"><img src="readme-files/image 6.png" style="width:584.9921875px" /></a>
</figure>

#### Future Opportunities:

- Some interesting challenges/problems I ran into when developing this project:

1.  Evaluate whether this tool improve illustrator’s workflow

<!-- -->

2.  Turn 2D patterns into 3D structure generation. How can unlimited 2D pattern be expand to 3D structure? How can this be used in 3D printing?
    1.  As surface patterns

    <!-- -->

    2.  As structural forms
    <!-- -->
3.  Let users reuse a pattern. This could be using lasso select to specify the area on existing pattern, samples it, and make it reusable in other regions. Possible use case would be if an illustrator may want a recurring material to look consistent across panels with different shapes and viewpoints. A useful tool needs to carry over choices such as pattern type and density across each drawing.

</div>

<span class="sans" style="font-size:14px;padding-top:2em"></span>
