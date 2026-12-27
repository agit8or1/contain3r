# Graphics, rendering and visual quality directive (owner, 2026-12-26)

Verbatim. Progress: `../GRAPHICS-OVERHAUL-CHECKLIST.md`.

```text
CONTIN3R — COMPLETE 3D GRAPHICS, RENDERING AND VISUAL QUALITY OVERHAUL

Continue development of Contain3r.

Perform a comprehensive upgrade of the entire visual rendering
system, including 2D graphics, 3D graphics, walkthroughs, materials,
lighting, environments, landscaping, furniture, blueprint graphics
and exported presentation images.

The visual quality target should be comparable to modern web-based
architectural visualization applications such as Planner 5D,
SketchUp, HomeByMe and high-quality architectural renderers like
Twinmotion, within practical browser and hardware limitations.

Preserve all existing functionality, geometry accuracy, saved
designs, measurements, construction calculations and editing tools.

Apply improvements globally to every design.

Inspect the existing rendering engine and dependencies first.
Improve the existing architecture wherever practical.

Do not rebuild the entire application unnecessarily.

============================================================
1. MODERN RENDERING ENGINE
============================================================

Audit the existing rendering pipeline.

Implement or improve:

- Physically based rendering (PBR)
- Hardware-accelerated rendering
- Correct linear color workflow
- sRGB output
- HDR environment lighting
- Appropriate tone mapping
- Exposure controls
- Gamma correction
- Texture filtering
- Anisotropic filtering
- Anti-aliasing
- Ambient occlusion
- Contact shadows
- Soft directional shadows
- Environment reflections
- Indirect lighting approximations
- Normal mapping
- Roughness mapping
- Metalness mapping
- Displacement where appropriate

Use WebGL2 as a broadly compatible baseline where suitable.

Support optional WebGPU acceleration where supported and beneficial.

Provide reliable fallback rendering for older hardware.

Eliminate:

- Flickering
- Z-fighting
- Shimmering
- Grainy surfaces
- Excessive reflections
- Jagged edges
- Washed-out colors
- Overexposed walls
- Incorrect normals
- Light bleeding
- Floating geometry
- Texture stretching
- Incorrect texture orientation
- Unnatural black shadows

============================================================
2. RENDERING QUALITY PRESETS
============================================================

Implement selectable rendering presets.

PERFORMANCE

- Optimized for integrated graphics
- Reduced texture resolution
- Simplified vegetation
- Basic shadows
- Minimal post-processing
- Fast editing

BALANCED

- Detailed materials
- Medium-resolution shadows
- Ambient occlusion
- Optimized vegetation
- Smooth navigation

HIGH

- High-resolution textures
- Improved reflections
- Soft shadows
- Detailed landscaping
- Enhanced lighting
- High-quality anti-aliasing

ULTRA

- Maximum practical browser rendering quality
- High-resolution PBR materials
- Detailed vegetation
- High-quality ambient occlusion
- Enhanced reflections
- Advanced shadows
- Optional higher-quality global illumination techniques

PRESENTATION RENDER

- Progressive high-quality still image rendering
- Optional accelerated path tracing where supported
- Higher sample counts
- Denoising
- Improved indirect illumination
- High-quality glass and reflections
- High-resolution image export

Automatically recommend a quality preset based on actual device
capabilities.

Allow users to override all quality settings.

Temporarily reduce expensive rendering effects during interaction
and restore full quality when the camera stops moving.

============================================================
3. REALISTIC MATERIAL SYSTEM
============================================================

Create a centralized reusable architectural material library.

Every supported material should have configurable properties:

- Base color
- Texture
- Real-world texture dimensions
- Roughness
- Metalness
- Normal strength
- Reflectivity
- Transparency
- Finish
- Rotation
- Texture scale
- Texture offset

Support independent materials for interior and exterior surfaces.

CONTAINER EXTERIORS

- Painted corrugated steel
- Matte painted steel
- Satin painted steel
- Powder-coated steel
- Weathered steel
- Corten appearance
- Galvanized steel
- Wood cladding
- Composite cladding
- Stucco
- Stone veneer
- Brick veneer
- Fiber cement siding
- Vertical and horizontal siding

INTERIOR WALLS

- Painted drywall
- Textured drywall
- Wood panels
- Shiplap
- Exposed steel
- Brick
- Concrete
- Decorative panels
- Tile

FLOORING

- Hardwood
- Engineered hardwood
- Luxury vinyl plank
- Laminate
- Polished concrete
- Ceramic tile
- Porcelain tile
- Stone
- Carpet
- Epoxy

EXTERIOR SURFACES

- Concrete
- Pavers
- Gravel
- Asphalt
- Grass
- Soil
- Mulch
- Sand
- Timber decking
- Composite decking

Implement correct real-world texture scaling.

Prevent obvious repeated texture patterns using appropriate
texture variation and randomized offsets.

Include material previews and favorites.

Allow users to upload custom textures with appropriate validation.

============================================================
4. IMPROVE SHIPPING CONTAINER REALISM
============================================================

Improve shipping container models.

Include visually accurate:

- Corrugated steel profiles
- Corner castings
- Corner posts
- Top rails
- Bottom rails
- Door frames
- Cargo doors
- Locking bars
- Hinges
- Handles
- Door seals
- Weld seams
- Roof corrugation
- Floor structure
- Steel thickness where visible

Support selectable condition:

- New
- One-trip
- Used
- Weathered
- Refurbished
- Fully finished residential exterior

Provide optional subtle surface imperfections.

Allow users to maintain an industrial container appearance or
completely conceal containers behind residential exterior finishes.

Maintain accurate geometry when creating openings.

Provide realistic opening depth, exposed edges, framing, trim
and wall assemblies where configured.

Use level-of-detail optimization for small components.

============================================================
5. LIGHTING AND SHADOWS
============================================================

The current presentation view appears overly bright in some areas,
with flat interior lighting and unnatural surface reflections.

Implement:

- Physically plausible sunlight
- Skylight
- Environment lighting
- Soft shadows
- Contact shadows
- Ambient occlusion
- Indirect lighting approximations
- Interior light fixtures
- Exterior light fixtures
- Adjustable color temperatures
- Adjustable exposure
- Day and night rendering

Support adjustable:

- Time of day
- Date
- Project location
- North orientation
- Sun elevation
- Sun direction
- Cloud coverage
- Light intensity
- Interior lighting
- Exterior lighting

Provide presets:

- Morning
- Midday
- Afternoon
- Golden hour
- Sunset
- Dusk
- Night
- Overcast

Implement location-based solar positioning when sufficient location
and date information is available.

Allow users to visualize sunlight entering rooms throughout the day.

When roofs or ceilings are hidden for viewing, provide an option
to preserve their contribution to interior shadow calculations.

Prevent hidden roofs from causing misleading lighting in cutaway
views.

Ensure interior spaces remain visually readable without washing
out walls or flooring.

============================================================
6. REALISTIC LANDSCAPING AND ENVIRONMENTS
============================================================

Replace the current low-poly trees, simplistic shrubs and noisy
grass rendering with attractive optimized landscaping assets.

Include:

- Realistic grass
- Natural ground variation
- Trees
- Palm trees
- Oak trees
- Pine trees
- Shrubs
- Hedges
- Flowers
- Garden beds
- Decorative rocks
- Mulch
- Fences
- Privacy screens
- Driveways
- Sidewalks
- Pavers
- Patios
- Outdoor seating
- Fire pits
- Swimming pools
- Outdoor kitchens
- Outdoor lighting

Create selectable environment presets:

- Florida residential
- Florida wooded acreage
- Rural wooded property
- Suburban
- Coastal
- Tropical
- Mountain
- Desert
- Open countryside
- Urban
- Neutral architectural studio
- White presentation background

Improve:

- Natural horizon
- Sky rendering
- Clouds
- Atmospheric depth
- Distant terrain
- Ground texture transitions
- Vegetation size variation
- Vegetation color variation
- Object grounding and contact shadows

Support user-configurable lot dimensions and acreage.

Include a realistic 2-to-4-acre wooded Florida property preset
for container home visualization.

Provide landscaping density controls.

Separate decorative background scenery from actual project
materials, construction quantities and cost calculations.

============================================================
7. WINDOWS AND DOORS
============================================================

Upgrade window and door models.

Include:

- Realistic frame geometry
- Glass thickness where appropriate
- Glass reflections
- Controlled transparency
- Window recesses
- Interior trim
- Exterior trim
- Sills
- Mullions
- Handles
- Hinges
- Sliding tracks
- Door thresholds
- Weather stripping
- Adjustable frame colors

Support:

- Single-hung windows
- Double-hung windows
- Casement windows
- Awning windows
- Sliding windows
- Picture windows
- Floor-to-ceiling glazing
- Sliding glass doors
- French doors
- Pocket doors
- Hinged doors
- Folding doors

Provide open and closed states where appropriate.

Allow users to interact with operable doors and windows during
walkthrough mode.

Maintain accurate rough openings, clear openings and wall
thicknesses.

============================================================
8. FURNITURE AND INTERIOR MODELS
============================================================

Upgrade basic furniture and appliance geometry to detailed,
optimized architectural models.

Include:

- Sofas
- Sectionals
- Chairs
- Tables
- Beds
- Mattresses
- Dressers
- Nightstands
- Ceiling fans
- Televisions
- Desks
- Kitchen cabinets
- Countertops
- Kitchen islands
- Refrigerators
- Ranges
- Dishwashers
- Microwaves
- Sinks
- Toilets
- Showers
- Bathtubs
- Vanities
- Mirrors
- Washer and dryer
- Water heaters
- Mini-split equipment
- Light fixtures
- Rugs
- Curtains
- Blinds
- Indoor plants

Support different styles:

- Modern
- Contemporary
- Industrial
- Farmhouse
- Minimalist
- Traditional
- Luxury

Allow editable colors and materials.

Use real-world dimensions.

Preserve existing collision detection and placement behavior.

Separate decorative objects from construction materials and
permanent fixtures.

============================================================
9. IMPROVE 3D CUTAWAY AND FLOOR PLAN PRESENTATION
============================================================

Improve the existing roof-off and ceiling-off views.

Implement:

- Clean architectural dollhouse view
- Orthographic 3D floor plan
- Isometric view
- Perspective view
- Automatic camera framing
- Adjustable wall cut height
- Section clipping planes
- Horizontal section controls
- Vertical section controls
- Individual floor isolation
- Exploded floor views
- Transparent exterior walls
- Automatic camera-facing wall removal
- Clean wall cut surfaces
- Filled section caps
- Optional architectural outlines

Provide optional room labels and floor areas in 3D.

When roof and ceilings are hidden, eliminate floating fixtures
or provide a toggle to hide ceiling-mounted objects.

Make cut surfaces visually distinct and clean.

Add an architectural presentation mode featuring:

- Neutral background
- Soft shadows
- Clean outlined geometry
- White or user-selected wall finishes
- Realistic flooring
- Furnished interiors
- Minimal visual distractions

Provide a one-click real estate listing style 3D floor plan.

============================================================
10. WALKTHROUGH EXPERIENCE
============================================================

Upgrade first-person walkthrough mode.

Include:

- Smooth camera movement
- Configurable eye height
- Configurable field of view
- Natural acceleration and deceleration
- Collision detection
- Door interaction
- Stair navigation
- Floor transitions
- Room-to-room navigation
- Mouse and keyboard controls
- Touch controls
- Optional gamepad controls
- Fullscreen mode
- Automatic exposure adaptation
- Interior and exterior transitions

Provide saved camera positions.

Allow users to create:

- Guided walkthroughs
- Camera paths
- Room tours
- Exterior orbit presentations
- Before-and-after comparisons
- Saved viewpoints

Provide video export where technically supported.

Maintain correct physical scale throughout walkthroughs.

============================================================
11. MODERNIZE THE USER INTERFACE
============================================================

The current interface has numerous small buttons and dense
control groups.

Modernize the interface while preserving functionality.

Implement:

- Consistent professional icon library
- Improved typography
- Better spacing
- Collapsible sidebars
- Resizable panels
- Grouped toolbars
- Context-sensitive controls
- Improved material selectors
- Visual object thumbnails
- Searchable asset library
- Favorites
- Recent materials
- Tooltips
- Keyboard shortcuts
- Light mode
- Dark mode
- Fullscreen design mode
- Distraction-free presentation mode

Organize the 3D toolbar into logical groups:

- Camera
- Rendering
- Lighting
- Visibility
- Sections
- Environment
- Walkthrough
- Export

Move infrequently used options into organized popovers.

Include an orientation cube and clickable standard camera views.

Provide a cleaner uncluttered viewport.

Do not remove advanced tools or make existing functionality
difficult to access.

============================================================
12. UPGRADE 2D FLOOR PLAN GRAPHICS
============================================================

Provide selectable floor plan display styles:

- Technical CAD
- Architectural
- Furnished
- Color presentation
- Real estate listing
- Construction
- Electrical
- Plumbing
- HVAC
- Structural

Improve:

- Wall line weights
- Wall fills
- Material hatching
- Door swings
- Window graphics
- Furniture symbols
- Fixture symbols
- Dimension placement
- Room names
- Room areas
- Selection highlighting
- Snap indicators
- Grid appearance
- Zoom behavior
- Text readability

Support high-DPI displays.

Use vector rendering for crisp lines and text.

Maintain professional appearance at every zoom level.

============================================================
13. HIGH-QUALITY IMAGE AND PRESENTATION EXPORTS
============================================================

Create a dedicated Render and Export workspace.

Support:

- 1080p
- 1440p
- 4K
- 8K where hardware permits
- Custom resolutions
- Transparent background
- PNG
- JPEG
- WebP
- Vector PDF for technical drawings
- SVG where supported

Provide automatic generation of:

- Front exterior
- Rear exterior
- Left exterior
- Right exterior
- Aerial perspective
- Courtyard perspective
- Roof-off dollhouse
- Furnished floor plan
- Unfurnished floor plan
- Kitchen perspective
- Living room perspective
- Bedroom perspectives
- Bathroom perspectives
- Sunset exterior
- Night exterior

Allow users to save and reuse camera positions.

Provide a batch rendering queue with progress and cancellation.

Use tiled rendering when necessary to avoid GPU memory limits.

Generate a professional presentation PDF with:

- Cover image
- Project name
- Exterior renderings
- Interior renderings
- Furnished floor plans
- Architectural elevations
- Project statistics
- Material selections
- Estimated construction cost

Keep presentation exports separate from technical construction
documents.

Allow improved rendered images to be included in the existing
build-plans PDF.

============================================================
14. ASSET LICENSING AND SECURITY
============================================================

Use commercially compatible, redistributable assets.

Prioritize verified CC0 and appropriately licensed resources from
sources such as Poly Haven, ambientCG and other reputable libraries.

Verify each individual asset license before inclusion.

Maintain an asset attribution and license manifest.

Do not use copyrighted assets copied from commercial applications.

Do not introduce mandatory paid rendering APIs or subscriptions.

Store required assets locally within the application or provide
an optional self-hosted asset library.

Avoid runtime dependencies on third-party CDNs.

Support offline and self-hosted operation.

Validate imported models and textures.

Enforce file size, geometry complexity and texture resolution
limits.

Prevent unauthorized external resource loading through imported
models.

============================================================
15. PERFORMANCE OPTIMIZATION
============================================================

Implement where appropriate:

- GPU instancing
- Shared geometries
- Shared materials
- Texture caching
- Texture compression
- KTX2/Basis textures
- Optimized glTF/GLB assets
- Mesh compression
- Level-of-detail models
- Frustum culling
- Efficient shadow maps
- Lazy asset loading
- Background asset processing
- Adaptive resolution
- Render-on-demand when idle
- Proper GPU memory disposal

Avoid memory leaks when switching designs or rendering modes.

Provide an optional performance statistics panel showing:

- FPS
- Frame time
- Draw calls
- Triangle count
- Texture usage
- Estimated GPU memory
- Active rendering preset
- Render resolution

Target 60 FPS on suitable desktop hardware and at least 30 FPS
on supported lower-end systems during ordinary editing.

Measure actual performance and report hardware limitations honestly.

============================================================
16. OPTIONAL ADVANCED FEATURES
============================================================

Where practical, implement:

- Browser-based progressive path tracing
- High-quality offline rendering
- GLB export with embedded materials
- Blender-compatible export
- 360-degree panoramic rendering
- Virtual reality viewing where supported
- Interactive material comparison
- Before-and-after design slider
- Exploded construction assembly views
- Construction phase visualization
- Structural skeleton view
- Transparent wall utility inspection
- Sunlight and shadow studies
- Seasonal environment presets

Do not require cloud rendering services.

Implement advanced features behind capability detection and
optional settings.

============================================================
17. TESTING AND FINAL VERIFICATION
============================================================

Capture baseline screenshots before making changes.

Use identical designs, camera positions and lighting settings for
before-and-after comparisons where possible.

Test at minimum:

- Three-bedroom E-shaped home
- Eight-container Pinwheel courtyard home
- Single-container home
- Two-story container home
- Large furnished multi-container design
- Design with extensive landscaping
- Design with numerous glass openings

Test all rendering presets.

Verify:

- Exterior appearance
- Interior appearance
- Lighting
- Shadows
- Reflections
- Materials
- Texture scaling
- Window transparency
- Landscaping
- Camera controls
- Walkthrough collision
- Floor plan appearance
- PDF rendering
- Image exports
- Save and reload
- Existing project compatibility
- GPU memory cleanup
- Browser compatibility
- Mobile and integrated graphics fallback

Test Chrome, Edge and Firefox where available.

Run automated visual regression tests and inspect rendered output.

Verify that visual improvements do not change engineering geometry,
measurements, material quantities or construction estimates unless
the user explicitly changes a construction material or assembly.

Provide actual before-and-after screenshots and performance results.

Fix visual defects discovered during testing.

Update documentation, version number, build number and changelog.

Maintain a persistent development checklist.

Implement the work in phases, starting with rendering quality,
lighting, materials, shadows, landscaping and anti-aliasing because
these will produce the greatest immediate visual improvement.

Continue through all remaining phases without stopping for routine
approval.

Do not simply provide recommendations. Implement the changes,
test them, verify them and provide working results.
```
