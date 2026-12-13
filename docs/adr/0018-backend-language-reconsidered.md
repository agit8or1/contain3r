# ADR 0018 — Backend language: TypeScript on Node.js

- Status: **Accepted by the owner, 2026-12-13** ("Approve ADR 0018. Use TypeScript and Node.js for the
  backend, superseding the previous Python backend decision."). **Supersedes ADR 0001.**
  Implementation choices: ADR 0021.
- Context: ADR 0001 (2026-12-12) chose Python/FastAPI for its GIS and document ecosystem, before
  any domain code existed. Since then the project has built ~10,000 lines of tested TypeScript
  domain code (model, geometry, takeoff, rooms, drawing sheets) and now the catalog, pricing,
  purchase and comparison engines. The master directive requires the same calculations in the
  browser (offline design and live estimates) and on the server (reports, scheduled price
  refresh, procurement, AI tools). No backend code exists yet, so changing course is cheap now
  and expensive later.
- Options:
  1. **Python/FastAPI (ADR 0001).** Strong GIS (Shapely, pyproj, GDAL). But every calculation
     that must match the browser has to be re-implemented in Python or run in a Node sidecar,
     and kept identical by shared golden fixtures. Divergence between a browser estimate and a
     server estimate is a correctness risk for prices and quantities.
  2. **TypeScript on Node 22 (proposed).** One implementation of every calculation and schema,
     used by browser and server. Candidate libraries, all FOSS and self-hostable: Fastify (MIT),
     Kysely (MIT) on node-postgres, pg-boss (MIT, PostgreSQL-backed job queue, like
     Procrastinate), node-argon2 (MIT), Zod schemas already shared, OpenAPI from Zod, turf.js
     (MIT) and proj4js (MIT) for GIS; FEMA and ASCE hazard services are REST/JSON. Weaker than
     Python for heavy raster GIS; a small Python worker can be added later for that if needed.
- Recommendation: option 2. The shared-calculation requirement is the deciding factor.
- Consequences: ADR 0001 superseded; ARCHITECTURE §3 updated; CI stays one
  language for the core; PostgreSQL + PostGIS unchanged.
