# Visual redesign and photorealistic rendering directive (owner, 2026-12-26)

Verbatim. Progress: `../GRAPHICS-OVERHAUL-CHECKLIST.md`.

```text
CONTAIN3R — COMPLETE VISUAL REDESIGN AND PHOTOREALISTIC
ARCHITECTURAL RENDERING IMPLEMENTATION

The attached screenshot is the approved visual design reference
for Contain3r.

I want the application to look as close to this exact screenshot
as technically possible, including the entire user interface,
colors, typography, spacing, buttons, panels, icons, container
thumbnails, lighting, landscaping, textures, furniture, materials,
shadows, reflections and architectural rendering quality.

Treat the attached image as the visual acceptance target.

This is a complete implementation request. Do not stop at an
audit, recommendations, design document, prototype or mockup.

Implement the actual working application.

All improvements must apply globally to existing designs,
templates, imported projects, custom projects and future designs.

============================================================
0. NON-NEGOTIABLE REQUIREMENTS
============================================================

- Preserve all existing application functionality.
- Preserve existing saved projects and user data.
- Preserve accurate architectural and construction geometry.
- Preserve all existing engineering and code screening features.
- Preserve blueprint generation and construction estimates.
- Preserve all existing editing capabilities.
- Maintain backward compatibility.
- Maintain self-hosted operation.
- No mandatory paid services.
- No mandatory cloud rendering services.
- No external runtime CDN dependencies.
- No proprietary assets without redistribution rights.
- No fake controls or nonfunctional buttons.
- No hardcoded screenshot values.
- No static background image pretending to be a 3D model.
- No replacing interactive geometry with rendered images.
- No artificial intelligence-generated floor plans substituted
  for actual design geometry.
- No sacrificing measurement accuracy for visual appearance.
- Do not remove features simply because they are absent from
  the reference screenshot.

Inspect the current repository, rendering engine, application
architecture, dependencies, documentation and existing features
before beginning.

Reuse and improve existing systems where practical.

Do not rewrite unrelated application functionality.

Create a persistent implementation checklist and progress document
so development can resume after context resets or interruptions.

Work through all implementation phases without stopping for
routine approval.

============================================================
1. REFERENCE IMAGE ANALYSIS
============================================================

Save the attached mockup as a permanent visual reference in the
development and visual regression test assets.

Reference image dimensions:

1752 x 898 pixels

The image contains:

- Dark navy architectural design interface
- Compact top navigation
- Blue C3 application logo
- Project title
- Left-side object library
- Two-column graphical container catalog
- Large central real-time 3D viewport
- Floating viewport toolbar
- Right-side properties inspector
- Lighting controls
- Rendering quality controls
- Bottom status bar
- Photorealistic furnished container home
- Realistic wooded residential environment
- Late afternoon golden sunlight
- Roof-off and ceiling-off presentation

Analyze the reference image programmatically.

Extract and document:

- Panel dimensions
- Layout proportions
- Component locations
- Colors
- Border colors
- Font sizes
- Font weights
- Button dimensions
- Icon sizes
- Padding
- Margins
- Border radiuses
- Toolbar positioning
- Card sizes
- Viewport dimensions

Use the following approximate measurements as starting values,
then refine them against the actual reference image.

Top navigation height: 56px
Left sidebar width: 287px
Right sidebar width: 352px
Bottom status bar height: 38px

Central viewport:

X: 287px
Y: 56px
Width: 1113px
Height: 804px

Floating viewport toolbar:

Approximately centered horizontally within the viewport.
Approximately 8px below its upper boundary.
Approximately 44px high.

Maintain these proportions at the reference resolution.

Implement responsive behavior for other screen sizes.

============================================================
2. GLOBAL DESIGN SYSTEM
============================================================

Create a centralized reusable design system.

Use CSS variables or the framework's equivalent token system.

Starting color palette:

Application background: #07111F
Primary panel: #091422
Secondary panel: #0D1929
Card background: #101D2E
Input background: #101E30
Border: #23364B
Strong border: #364D67
Primary accent: #0074E8
Hover accent: #168BFF
Selected outline: #009DFF
Primary text: #F4F7FC
Secondary text: #C0CCDC
Muted text: #8D9DB3
Success: #22C55E
Warning: #F5B942
Error: #EF4444

Sample exact colors from the mockup and adjust these values
where appropriate.

Use a modern professional sans-serif font matching the reference,
such as locally hosted Inter or a visually equivalent font.

Typography targets:

Application title: 16px semibold
Project title: 16px semibold
Navigation controls: 14px medium
Panel headings: 13px semibold
Form labels: 13-14px
Card titles: 13-14px semibold
Secondary measurements: 12px
Status bar: 12px
Section headings: 12-13px uppercase semibold

Use consistent:

- 4px spacing increments
- 6-8px control border radiuses
- 8-10px card border radiuses
- Thin subtle borders
- Restrained shadows
- Consistent icon sizes
- High-contrast text
- Compact professional controls

Use a consistent locally bundled SVG icon library such as Lucide.

Avoid excessive gradients, oversized cards, unnecessary whitespace,
decorative animations and unrelated dashboard styling.

The final interface should look like professional architectural
design software.

============================================================
3. TOP NAVIGATION
============================================================

Reproduce the reference navigation bar.

LEFT TO RIGHT:

- Blue rounded square C3 logo
- Contain3r application name
- Vertical separator
- Current project name
- Vertical separator
- File button with folder icon
- Samples button with grid icon
- Wizard button with wand icon
- Build plans button with document icon
- Undo button
- Redo button

RIGHT SIDE:

- 2D Plan
- 3D View
- Split
- Vertical separator
- Prominent blue Render button with play icon
- Settings icon
- Help icon
- User/account icon

Implement the view selection as a segmented control matching
the reference.

The selected view must have a solid blue background.

The Render button must open a fully functional rendering and
export workspace.

Keep existing project management, authentication, save,
import, export and configuration functionality.

Organize secondary commands within appropriate menus.

Support:

- Hover states
- Active states
- Disabled states
- Keyboard focus
- Tooltips
- Keyboard shortcuts
- Unsaved change indicators
- Long project names
- Responsive overflow menus

============================================================
4. LEFT OBJECT LIBRARY
============================================================

Reproduce the existing reference left panel.

At the top, create a two-column selection grid:

Containers | Openings
Walls      | Furniture
Electrical | Outdoor

Selected category:

- Bright blue border
- Dark blue highlighted background
- White semibold text

Below the category controls, display grouped container cards.

10' AND 20'

- 10' Standard
- 10' High Cube
- 20' Standard
- 20' High Cube

40' AND 45'

- 40' Standard
- 40' High Cube
- 45' Standard
- 45' High Cube

CUSTOM

- Custom size container

Use a two-column card layout matching the screenshot.

Each card must display:

- Container name
- Actual exterior dimensions
- Applicable dimensional classification
- Real isometric 3D thumbnail
- Hover and selection feedback

Approximate card width: 125px
Approximate card height: 110-116px
Gap: 8-10px
Panel padding: 14px

Generate high-quality transparent thumbnails from the actual
container geometry.

Thumbnails should show:

- Corrugated steel
- Roof
- Cargo doors
- Corner posts
- Corner castings
- Correct length proportions
- Correct height proportions
- Subtle lighting and shadows

Cache generated thumbnails.

Do not create an independent constantly running WebGL context
for every thumbnail.

Apply the same graphical catalog system to:

- Doors
- Windows
- Furniture
- Kitchen equipment
- Bathroom fixtures
- Electrical devices
- HVAC equipment
- Plumbing fixtures
- Landscaping
- Outdoor buildings
- Construction components

Support:

- Drag and drop
- Click to place
- Search
- Favorites
- Recently used items
- Category filters
- Detailed tooltips
- Keyboard accessibility

Keep advanced library tools available without cluttering the
default reference layout.

============================================================
5. CENTRAL 3D VIEWPORT
============================================================

The central viewport is the most important visual component.

It must occupy all available space between the left and right
panels, top navigation and bottom status bar.

Remove unnecessary margins and decorative viewport borders.

Reproduce the floating toolbar from the reference:

[Presentation ▼] [Roof off] [Ceilings off] [Lighting ▼] [Walk]

Use:

- Dark translucent toolbar backgrounds
- Subtle border
- Soft shadow
- Rounded corners
- White outline icons
- Blue active buttons
- Compact controls

The toolbar must remain centered relative to the viewport.

Presentation dropdown should provide:

- Design
- Realistic
- Presentation
- Architectural
- Dollhouse
- Structural
- Wireframe
- Material preview
- Section view
- Photorealistic preview

Lighting dropdown should provide:

- Morning
- Midday
- Afternoon
- Late afternoon (golden)
- Sunset
- Dusk
- Night
- Overcast
- Custom

Preserve all existing controls including:

- Lock/unlock
- Floor selection
- Section controls
- Structure visibility
- Walk mode
- Fly mode
- Start from plan
- Camera controls
- Object visibility
- Selection tools
- Fullscreen
- Camera reset

Place secondary controls in appropriate dropdown menus or
contextual toolbars.

Do not permanently remove any existing operation.

============================================================
6. RIGHT PROPERTIES INSPECTOR
============================================================

Recreate the reference right sidebar.

Top tabs:

Properties | Levels | Spaces | Quantities | Checks

Selected tab:

- White semibold text
- Bright blue bottom border

Default Properties panel when nothing is selected:

DESIGN

Units: Feet and inches
Site ground (3D): Grass

Containers                         8
Levels                             1
Footprint (all levels)   2,559.6 sq ft
Doors / windows              10 / 13

These values must be dynamically calculated from the actual
current design.

Never hardcode the reference statistics.

LIGHTING

Create a collapsible section with sun icon.

Environment:
Late afternoon (golden)

Sun direction:
315 degrees

Sun height:
38 degrees

Intensity:
1.00

Ambient light:
0.40

Use horizontal sliders with:

- Visible numerical values
- Blue filled track
- Muted remaining track
- White circular handles
- Direct numerical entry
- Keyboard adjustment
- Reset functionality

QUALITY

Create a collapsible section with diamond icon.

Render quality:
High (photoreal)

Anti-aliasing:
TAA (high)

Textures:
Ultra

Checkboxes:

[x] Shadows
[x] Reflections
[x] Global illumination

Every setting must control a real rendering feature.

If a feature is unavailable on the current device, disable it
with a clear explanation and provide an appropriate fallback.

Do not advertise basic ambient lighting as global illumination.

When an object is selected, display its appropriate editable
properties, including dimensions, placement, rotation, materials,
construction assemblies and existing specialized settings.

Maintain existing inspector functionality.

============================================================
7. BOTTOM STATUS BAR
============================================================

Match the reference status bar.

LEFT SIDE:

Level: Ground
Cursor coordinates
Zoom: 100%
Snap to containers
Grid snap
Grid

RIGHT SIDE:

Container count
Level count
Green saved status
Application version
Build number
Commit identifier

All values must update dynamically.

Preserve accurate save states.

Display:

- Saving
- All changes saved
- Unsaved changes
- Save failed
- Offline where applicable

Use compact spacing and subtle separators.

============================================================
8. PHOTOREALISTIC RENDERING ENGINE
============================================================

The 3D rendering must be substantially upgraded to match the
attached reference image.

The current basic simulator-style appearance must be replaced
with professional architectural visualization quality.

Inspect the existing rendering implementation.

If the current engine is Three.js or another capable engine,
upgrade and extend it rather than replacing it unnecessarily.

Implement a coordinated rendering pipeline supporting:

- Physically based materials
- Correct linear color calculations
- Correct sRGB texture handling
- HDR environment lighting
- Physically plausible light intensity
- Appropriate tone mapping
- Exposure control
- Filmic highlight handling
- Soft shadows
- Contact shadows
- Ambient occlusion
- Environment reflections
- Indirect illumination
- Normal maps
- Roughness maps
- Metalness maps
- Texture filtering
- Anisotropic filtering
- Anti-aliasing
- High-DPI rendering

Evaluate appropriate tone mapping options such as AgX and ACES
and tune against the reference.

Provide optional WebGPU acceleration where supported.

Maintain reliable WebGL2 rendering where supported.

Avoid unnecessary rendering passes.

Eliminate:

- Noisy grass
- Excessive grass reflections
- Jagged edges
- Pixelated shadows
- Washed-out interior walls
- Completely black exterior surfaces
- Flickering
- Z-fighting
- Incorrect normals
- Light leaks
- Floating objects
- Texture stretching
- Repetitive material patterns
- Unnatural clipping
- Visible shadow acne
- Excessive bloom
- Excessive saturation
- Artificial-looking ambient lighting

============================================================
9. EXACT REFERENCE LIGHTING AND ATMOSPHERE
============================================================

Create a dedicated lighting preset named:

Late afternoon (golden)

Make this preset visually match the attached image.

Reference characteristics:

- Warm golden sunlight entering from the upper left
- Long natural tree shadows across the lawn
- Bright but controlled highlights
- Soft illuminated interior walls
- Warm reflected light on wooden flooring
- Natural contrast between shaded and sunlit areas
- Detailed dark steel without crushed shadows
- Warm interior light fixtures
- Warm exterior wall sconces
- Illuminated garden pathway lights
- Subtle atmospheric depth
- Realistic ground contact shadows

Starting controls:

Sun direction: 315 degrees
Sun elevation: 38 degrees
Intensity: 1.00
Ambient light: 0.40

Calibrate visual output against the screenshot.

Maintain a documented coordinate system for solar direction.

Support:

- Adjustable sun elevation
- Adjustable sun azimuth
- Time of day
- Date
- Project location
- North orientation
- Environment intensity
- Exposure
- Shadow softness
- Color temperature
- Interior lights
- Exterior lights

Use HDR environments from verified redistributable sources.

Add appropriate indirect lighting techniques to reduce the
flat appearance of interior spaces.

Implement scalable shadow quality, including cascaded or
appropriately fitted directional shadows where beneficial.

When roofs or ceilings are hidden, provide an option to retain
their shadow and lighting contribution for realistic cutaways.

Do not allow the roof-off view to become uniformly overexposed.

============================================================
10. REALISTIC CONTAINER EXTERIORS
============================================================

The reference containers are dark graphite painted corrugated
steel with visible highlights and accurate surface detail.

Create an exterior material preset named:

Architectural Graphite

Provide:

- Detailed corrugated steel
- Correct corrugation depth
- Subtle painted surface roughness
- Soft highlights along steel profiles
- Realistic corner posts
- Top and bottom rails
- Corner castings
- Door framing
- Window framing
- Recessed openings
- Accurate visible wall thickness
- Subtle construction seams

Use physically appropriate painted-metal properties.

Do not treat painted steel as fully exposed reflective metal.

Support configurable finishes:

- Matte graphite
- Charcoal
- Satin black
- White
- Navy
- Forest green
- Beige
- Weathered steel
- Corten appearance
- Custom colors
- Wood cladding
- Composite siding
- Stucco
- Stone veneer
- Brick veneer

Users must be able to independently change individual container
materials and apply materials globally.

Keep construction geometry accurate.

Use optimized near-distance geometry and appropriate distant
level-of-detail models.

============================================================
11. INTERIOR ARCHITECTURAL FINISHES
============================================================

Reproduce the interior appearance shown in the reference.

WALLS

- Warm white painted drywall
- Subtle surface texture
- Realistic wall thickness
- Finished corners
- Baseboards
- Door trim
- Window trim
- Clean top surfaces in cutaway mode
- Soft contact shadows

FLOORS

- Natural light oak
- Realistic plank dimensions
- Distinct wood grain
- Randomized plank variation
- Correct texture orientation
- Subtle roughness
- Low-gloss finish
- Correct scale across different rooms

KITCHEN

- Natural wood cabinetry
- Individual cabinet doors
- Drawer fronts
- Handles
- Countertops
- Sink
- Faucet
- Cooktop
- Appliances
- Backsplash
- Warm under-cabinet lighting

BEDROOMS

- Detailed bed frames
- Mattresses
- Pillows
- Bedding
- Nightstands
- Lamps
- Wall art
- Wardrobes

LIVING AREAS

- Upholstered sofas
- Cushions
- Coffee tables
- Area rugs
- Side tables
- Indoor plants
- Wall artwork
- Floor lamps

DINING AREAS

- Detailed wood dining tables
- Individual chairs
- Table decorations
- Natural materials

BATHROOMS

- Detailed toilets
- Vanities
- Sinks
- Mirrors
- Showers
- Glass enclosures
- Faucets
- Tile surfaces

Use professional optimized architectural assets.

Existing furniture placed by users must be visually upgraded
without changing its intended size or placement.

Do not automatically add permanent design objects to user
projects without authorization.

Provide optional presentation staging that can add decorative
objects without affecting measurement calculations, material
takeoffs or construction estimates.

============================================================
12. WINDOWS, DOORS AND GLASS
============================================================

Match the quality of the reference image.

Implement:

- Realistic window frame depth
- Glass reflections
- Controlled transparency
- Glass thickness where practical
- Exterior window trim
- Interior window trim
- Window sills
- Recessed openings
- Mullions
- Sliding-door tracks
- Door handles
- Hinges
- Thresholds
- Wood grain entrance doors
- Exterior wall sconces

Create realistic glass materials with appropriate environment
reflection and transmission.

Ensure interior spaces remain visible through windows.

Prevent transparency sorting artifacts.

Provide operable door and window animation during walkthroughs
where supported.

Keep rough openings, clear openings and finished dimensions
independent and accurate.

============================================================
13. REALISTIC LANDSCAPING
============================================================

Replace the low-poly landscaping with realistic optimized assets
matching the reference image.

Create an environment preset named:

Wooded Residential — Golden Afternoon

Include:

- Realistic green lawn
- Natural grass color variation
- Detailed grass near camera
- Optimized distant grass
- Mature leafy trees
- Pine trees
- Shrubs
- Flowering bushes
- Ornamental grasses
- Pink and white flowers
- Timber planter boxes
- Dark horizontal privacy fence
- Natural stone walkway
- Timber entrance decking
- Warm illuminated black pathway lights

The environment should resemble the attached image with a
natural wooded property surrounding the home.

Eliminate the endless flat grass plane and artificial horizon.

Use:

- Terrain texture blending
- Appropriate grass roughness
- Ground normal maps
- Natural color variation
- Deterministic vegetation distribution
- Instanced vegetation
- Multiple vegetation levels of detail
- Alpha-tested foliage
- Correct foliage shadows
- Natural object placement
- Ground contact shadows

Ensure grass does not grow through:

- Container floors
- Interior spaces
- Decks
- Patios
- Driveways
- Walkways
- Foundation surfaces

Support editable landscaping objects.

Separate background scenery from user-placed construction objects.

Additional environment presets:

- Florida wooded acreage
- Florida residential
- Florida tropical
- Coastal property
- Rural property
- Suburban neighborhood
- Open field
- Mountain environment
- Desert environment
- Neutral architectural studio
- White presentation background

Support editable lot dimensions including 2-4 acre properties.

============================================================
14. ARCHITECTURAL CUTAWAY PRESENTATION
============================================================

The attached screenshot shows a clean elevated three-quarter
dollhouse view of a furnished container home.

Implement a dedicated architectural presentation camera preset.

Reproduce:

- Elevated perspective
- Similar camera angle
- Similar scene framing
- Visible exterior front walls
- Visible interior rooms
- Roof hidden
- Ceilings hidden
- Clean wall tops
- Clearly visible room separation
- Realistic furnished interiors
- Accurate exterior openings
- Appropriate landscaping around the building

Use the existing Three-bedroom E-shaped home sample as the
primary visual regression fixture.

Reference design:

8 containers
1 level
Approximately 2,559.6 square feet
10 doors
13 windows

Preserve the underlying E-shaped geometry.

Use the actual application design model as the source of truth.

Do not introduce geometry errors to reproduce inaccuracies that
may exist in the generated mockup.

Calculate camera framing dynamically for other designs.

Support:

- Perspective
- Orthographic projection
- Isometric projection
- Dollhouse view
- Adjustable wall cut height
- Horizontal section planes
- Vertical section planes
- Clean section caps
- Automatic foreground wall hiding
- Transparent exterior walls
- Exploded floors
- Floor isolation
- Structural visualization

Hide inappropriate floating ceiling fixtures when ceilings are
removed.

Provide realistic visible cut surfaces.

Maintain accurate object selection and editing in cutaway views.

============================================================
15. MATERIAL LIBRARY
============================================================

Create a centralized architectural material library.

Every applicable material must support:

- Name
- Category
- Thumbnail
- Base color
- Albedo texture
- Normal map
- Roughness map
- Metalness map
- Ambient occlusion map
- Texture scale
- Real-world dimensions
- Rotation
- Texture offset
- Finish
- Transparency
- Material source
- License information

Provide searchable categories for:

- Exterior steel
- Exterior siding
- Interior walls
- Flooring
- Tile
- Stone
- Concrete
- Cabinets
- Countertops
- Roofing
- Decking
- Glass
- Fabrics
- Ground surfaces
- Landscaping

Support:

- Material previews
- Favorites
- Recent materials
- Apply to one object
- Apply to selected objects
- Apply to room
- Apply to container
- Apply to level
- Apply to entire project
- Custom texture uploads
- Undo and redo

Allow visual-only material changes to remain separate from
construction assembly changes.

============================================================
16. RENDERING QUALITY PRESETS
============================================================

Implement these fully functional presets.

PERFORMANCE

- Integrated graphics support
- Reduced texture sizes
- Simplified vegetation
- Low-cost shadows
- Minimal post-processing
- Fast interaction

BALANCED

- Detailed materials
- Medium shadows
- Ambient occlusion
- Optimized vegetation
- Smooth editing

HIGH (PHOTOREAL)

- Reference screenshot target
- High-quality materials
- Detailed vegetation
- Soft directional shadows
- Contact shadows
- Improved reflections
- High-quality anti-aliasing
- Indirect light approximation

ULTRA

- Highest practical real-time quality
- High-resolution textures
- High-quality reflections
- Enhanced ambient occlusion
- Detailed shadows
- Improved indirect illumination
- Maximum practical vegetation detail

PROGRESSIVE RENDER

- High-quality stationary rendering
- Progressive sampling
- Optional GPU path tracing
- Physically based light transport where supported
- Denoising
- High-quality indirect illumination
- High-resolution output

Implement actual feature detection.

Provide an automatic benchmark and recommend a preset.

Allow users to override the recommendation.

Use dynamic quality reduction while orbiting or moving the
camera and restore quality when interaction stops.

Preserve user-selected settings between sessions.

============================================================
17. DEDICATED RENDER BUTTON
============================================================

The prominent blue Render button in the reference image must
open a complete rendering workspace.

Features:

- Current camera preview
- Saved camera positions
- Environment selection
- Time of day
- Lighting controls
- Quality selection
- Resolution
- Aspect ratio
- Transparent background
- Sampling controls where supported
- Denoising controls where supported
- Render progress
- Estimated completion time where measurable
- Cancel rendering
- Save image
- Batch rendering

Support:

- 1280x720
- 1920x1080
- 2560x1440
- 3840x2160
- 7680x4320 where supported
- Custom resolutions

Export formats:

- PNG
- JPEG
- WebP

Support tiled rendering to reduce GPU memory requirements
where appropriate.

Provide automatic camera presets:

- Front exterior
- Rear exterior
- Left exterior
- Right exterior
- Aerial perspective
- Courtyard
- Dollhouse
- Roof-off
- Furnished floor plan
- Kitchen
- Living room
- Bedroom
- Bathroom
- Sunset
- Night

Allow high-quality renders to be included in existing PDF
construction and presentation packages.

Render clean images without editor controls unless the user
specifically requests an interface screenshot.

All rendering must be generated from actual project geometry.

============================================================
18. WALKTHROUGH EXPERIENCE
============================================================

Apply the improved rendering pipeline to walkthrough mode.

Implement or improve:

- First-person movement
- Smooth camera motion
- Adjustable walking speed
- Adjustable eye height
- Adjustable field of view
- Collision detection
- Door interaction
- Stair navigation
- Natural exposure adaptation
- Interior lighting
- Exterior lighting
- Touch controls
- Mouse and keyboard controls
- Fullscreen mode
- Saved viewpoints
- Guided tours
- Camera paths

Prevent users from unintentionally walking through walls,
cabinets, floors and closed doors.

Maintain accurate physical scale.

============================================================
19. TWO-DIMENSIONAL EDITOR AND BLUEPRINT GRAPHICS
============================================================

Apply the new interface styling consistently throughout the
2D editor and Split view.

Upgrade:

- Grid rendering
- Object selection
- Snap indicators
- Architectural line weights
- Wall thickness representation
- Door swings
- Window symbols
- Furniture symbols
- Electrical symbols
- Plumbing symbols
- HVAC symbols
- Dimension labels
- Room labels
- Area labels
- Material hatching
- Section markers
- Drawing annotations

Provide display modes:

- Technical CAD
- Architectural
- Furnished
- Color presentation
- Real estate floor plan
- Electrical
- Plumbing
- HVAC
- Structural

Use high-DPI vector rendering where suitable.

Maintain construction drawing accuracy.

Integrate the improved rendering system into the existing
blueprint and PDF generation system without compromising its
technical accuracy.

============================================================
20. ASSETS, LICENSES AND SELF-HOSTING
============================================================

Obtain appropriate high-quality architectural assets and PBR
materials from verified sources.

Prioritize:

- Poly Haven
- ambientCG
- Verified CC0 libraries
- Other commercially redistributable asset sources

Verify each individual license.

Maintain an asset manifest containing:

- Asset name
- Source URL
- Original author
- License
- Attribution requirements
- Download date
- File integrity hash
- Optimized representation
- Texture resolutions

Optimize assets for web delivery.

Use locally hosted:

- Models
- Textures
- HDR environments
- Fonts
- Icons
- Rendering dependencies

Avoid external requests during ordinary application operation.

Do not introduce third-party tracking or telemetry.

Support offline and private self-hosted installations.

Use optimized glTF/GLB assets where applicable.

Validate imported files and enforce appropriate resource limits.

Implement an optional downloadable high-resolution asset package
if necessary to avoid excessive initial application size.

Do not require high-resolution assets to be loaded before the
editor becomes usable.

============================================================
21. PERFORMANCE AND RESOURCE MANAGEMENT
============================================================

The new graphics must remain usable on ordinary desktop computers
and laptops.

Implement:

- GPU instancing
- Shared geometry
- Shared materials
- Shared texture caching
- KTX2/Basis texture compression
- Optimized mesh compression
- Level-of-detail models
- Frustum culling
- Appropriate occlusion culling
- Lazy loading
- Background asset processing
- Efficient shadow management
- Adaptive pixel ratio
- Progressive texture loading
- Render-on-demand when idle
- GPU resource disposal
- WebGL context recovery

Avoid unnecessary memory allocations inside animation loops.

Prevent GPU memory leaks when:

- Opening another project
- Closing a project
- Switching views
- Changing materials
- Changing environments
- Repeatedly generating renders
- Changing quality presets

Provide an optional developer performance overlay displaying:

- FPS
- Frame time
- Draw calls
- Triangle count
- Active textures
- Estimated GPU memory
- Render resolution
- Active quality preset
- Rendering backend

Performance targets:

- 60 FPS during normal editing on suitable desktop GPUs.
- 30 FPS or better on supported lower-end devices using
  appropriate quality presets.
- Responsive UI while rendering.
- No continuous unnecessary full-quality rendering when idle.
- No progressive memory growth during repeated operations.

Record actual measured performance.

Do not claim targets were met without measurements.

============================================================
22. RESPONSIVE USER INTERFACE
============================================================

Test and support:

- 1366x768
- 1440x900
- 1536x864
- 1752x898
- 1920x1080
- 2560x1440
- 3840x2160

Support browser scaling:

- 100%
- 125%
- 150%
- 200%

Implement:

- Collapsible left sidebar
- Collapsible right sidebar
- Resizable sidebars
- Fullscreen viewport
- Responsive toolbar overflow
- Compact controls for smaller displays
- Touch-friendly alternatives
- Proper high-DPI scaling

Preserve the reference appearance at desktop resolutions.

Test that no controls overlap, become inaccessible or disappear
at smaller resolutions.

============================================================
23. AUTOMATED VISUAL REGRESSION TESTING
============================================================

THIS IS A REQUIRED ACCEPTANCE PHASE.

Use Playwright or the existing browser automation framework.

Create a deterministic visual test fixture using:

- Three-bedroom E-shaped home
- 8 containers
- 1 level
- Reference camera position
- Reference materials
- Reference landscaping
- Late afternoon golden lighting
- Presentation mode
- Roof off
- Ceilings off
- Grass ground
- High rendering quality
- Properties inspector open
- Lighting section expanded
- Quality section expanded
- Containers library selected

Control:

- Random seeds
- Vegetation placement
- Camera position
- Lighting
- Viewport dimensions
- Device pixel ratio
- Asset loading completion
- Animation state
- Font loading
- Temporal rendering convergence

Capture the application at exactly:

1752 x 898 pixels

Compare the resulting screenshot against the attached reference.

Generate separate comparisons for:

1. Entire application
2. Top navigation
3. Left sidebar
4. Container cards
5. Central viewport
6. Floating toolbar
7. Right properties panel
8. Lighting controls
9. Quality controls
10. Bottom status bar
11. Container exterior
12. Interior materials
13. Landscaping
14. Lighting and shadows

Use appropriate tools such as:

- Playwright screenshots
- Pixelmatch
- SSIM
- Perceptual image comparison
- DOM bounding-box measurements
- Computed CSS comparisons
- Color sampling
- Side-by-side visual inspection

Generate visual difference images.

For the UI, target:

- Major panel boundaries within approximately 2 pixels.
- Major component positions within approximately 4 pixels.
- Matching typography hierarchy.
- Matching button sizes.
- Matching selected states.
- Matching color palette.
- No clipped text.
- No unintended overlapping controls.
- No missing icons.
- No broken thumbnails.

For the 3D scene, evaluate:

- Camera and framing
- Building proportions
- Material appearance
- Lighting direction
- Shadow softness
- Color balance
- Interior visibility
- Vegetation quality
- Ground realism
- Furniture quality
- Overall architectural presentation

Recognize that different geometry and physically rendered assets
may prevent an exact pixel-for-pixel 3D match.

Do not fake an image comparison score.

Do not use a static copy of the reference image to pass tests.

Do not modify the original reference image to make tests pass.

Do not automatically replace failed visual baselines.

Fix identified discrepancies, regenerate screenshots and repeat
comparisons until the closest practical visual match is achieved.

============================================================
24. FUNCTIONAL AND REGRESSION TESTING
============================================================

Run all existing automated tests.

Add new tests covering:

USER INTERFACE

- Navigation
- File management
- Samples
- Wizard
- Build plans
- Undo and redo
- Authentication
- Settings
- Sidebar resizing
- Sidebar collapsing
- Object placement
- Drag and drop
- Object selection
- Property editing
- Rendering controls
- Lighting controls
- Quality presets
- Keyboard shortcuts

DESIGN OPERATIONS

- Create new project
- Load existing project
- Save project
- Reload project
- Import project
- Export project
- Duplicate project
- Delete test project
- Container placement
- Container rotation
- Container alignment
- Container stacking
- Wall removal
- Door placement
- Window placement
- Furniture placement
- Material changes
- Landscaping changes
- Multi-level designs

GRAPHICS

- Every lighting preset
- Every rendering preset
- Roof visibility
- Ceiling visibility
- Section planes
- Camera positioning
- Walkthrough
- Transparent materials
- Glass rendering
- Shadow quality
- Reflection quality
- Anti-aliasing
- Asset loading
- Missing asset fallback
- GPU context recovery
- Render cancellation
- High-resolution image export

CONSTRUCTION ACCURACY

Verify that visual changes do not introduce unintended changes to:

- Container dimensions
- Room dimensions
- Square footage
- Wall thickness
- Opening locations
- Structural modifications
- Electrical quantities
- Plumbing quantities
- HVAC quantities
- Bill of materials
- Construction estimates
- Code screening results
- Blueprint measurements
- PDF drawing scales

Compare the underlying design data before and after the visual
upgrade.

============================================================
25. MULTIPLE DESIGN TESTING
============================================================

Test the completed visual system against at least:

- Three-bedroom E-shaped home from the reference
- Eight-container Pinwheel courtyard home
- Single 20-foot container
- Single 40-foot high-cube container
- Two-container home
- L-shaped home
- U-shaped home
- Two-story home
- Mixed-size container project
- Large furnished project
- Large landscaped property
- Project with extensive glass
- Project with custom exterior cladding
- Legacy saved project

Generate representative screenshots of each.

Confirm that visual improvements work across all project types.

No design-specific rendering hacks.

============================================================
26. BROWSER AND SECURITY VERIFICATION
============================================================

Test in available supported browsers:

- Chrome
- Microsoft Edge
- Firefox
- Safari/WebKit where available

Test both hardware-accelerated rendering and supported fallback
modes.

Check:

- Browser console errors
- JavaScript exceptions
- WebGL warnings
- Shader compilation failures
- Missing assets
- Network errors
- Broken application routes
- Unexpected external requests
- Memory leaks
- Dependency vulnerabilities
- Production build failures
- Accessibility regressions

Run:

- Existing unit tests
- Integration tests
- End-to-end tests
- Visual regression tests
- Linting
- Type checking
- Dependency audit
- Production build
- Existing security checks

Fix regressions.

Do not disable existing tests, weaken security controls, suppress
errors or remove assertions to obtain passing results.

============================================================
27. DEVELOPMENT PHASES
============================================================

Implement in this order:

PHASE 1
Repository inspection, reference measurements, baseline
screenshots, existing functionality inventory and performance
benchmarks.

PHASE 2
Global design system, typography, colors, navigation, sidebars,
container thumbnails, status bar and floating toolbar.

PHASE 3
Rendering pipeline, anti-aliasing, color management, shadows,
lighting, reflections and ambient occlusion.

PHASE 4
PBR material library, realistic container geometry, glass,
doors, windows and interior finishes.

PHASE 5
Realistic furniture, fixtures, landscaping, trees, grass,
environment and outdoor lighting.

PHASE 6
Reference camera, dollhouse presentation, architectural
cutaways and walkthrough improvements.

PHASE 7
Rendering quality controls, progressive rendering, dedicated
Render workspace and exports.

PHASE 8
2D graphics, Split view and PDF presentation integration.

PHASE 9
Performance optimization, responsive behavior and compatibility.

PHASE 10
Complete automated testing, visual comparisons, corrective
iterations and final verification.

Do not stop between phases.

Update the persistent checklist after each completed phase.

Commit logically grouped, tested changes using existing repository
conventions.

Preserve unrelated uncommitted changes.

============================================================
28. FINAL DELIVERABLES AND ACCEPTANCE
============================================================

Before declaring the work complete, provide:

1. Working updated Contain3r application.

2. Original reference mockup.

3. Original application screenshot before development.

4. Actual application screenshot after development using the
   same E-shaped home and reference camera.

5. Side-by-side reference versus implemented screenshot.

6. Reference versus implemented visual difference images.

7. Screenshots of all major rendering presets.

8. Screenshots of additional project designs.

9. Day, golden afternoon and night screenshots.

10. Roof-on and roof-off screenshots.

11. Interior walkthrough screenshots.

12. Actual exported 4K rendering where supported.

13. UI measurement comparison report.

14. Actual performance benchmark results.

15. Automated test results including pass, failure and skipped
    counts.

16. Browser compatibility results.

17. Asset license manifest.

18. List of changed files.

19. Updated documentation.

20. Updated version, build number and changelog.

21. Git commit information.

22. Remaining limitations and unresolved differences.

All final screenshots must come from the actual running
application.

Do not substitute AI-generated concept images for actual
application screenshots.

Do not claim visual parity without comparing the implemented
application against the supplied reference.

Do not report functionality as complete unless it is implemented,
operational and tested.

Do not introduce placeholder implementations, fake statistics,
nonfunctional controls or temporary mock data into production.

If hardware prevents verification of an advanced rendering
feature, implement appropriate capability detection, test the
available fallback and document the unverified feature.

============================================================
FINAL OBJECTIVE
============================================================

When I open Contain3r, select the Three-bedroom E-shaped home,
choose Presentation mode, turn off the roof and ceilings, select
Late afternoon (golden) and enable High rendering quality, I want
the application to look immediately recognizable as the attached
approved mockup.

The user interface should closely reproduce the reference.

The architectural visualization should achieve the closest
practical match using real, editable, three-dimensional geometry,
real materials, real lighting and actual application functionality.

The same visual quality must extend to every other design created
in Contain3r.

Begin implementation now.

Continue through development, testing, visual comparison,
corrections and final verification.

Do not stop after the audit or implementation plan.
```
