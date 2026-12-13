# ADR 0001 — Python/FastAPI backend

- Status: **Superseded by ADR 0018** (owner, 2026-12-13). Was accepted 2026-12-12.
- Context: Phase 4 needs an API, a job worker and persistence. The engineering-heavy parts
  (takeoff, code-rule evaluation, PDF and DXF output, and later analysis and AI tooling) are
  best served by Python's numeric and geospatial ecosystem: shapely, pyproj, ezdxf,
  reportlab and pandas.
- Decision: The backend is Python 3.13 + FastAPI + SQLAlchemy/Alembic on PostgreSQL/PostGIS,
  with a worker for long jobs. Front-end calculations that must run offline stay in TypeScript
  (`packages/*`). Any calculation that runs on both sides gets a shared golden-fixture suite.
- Consequences: two languages in CI. JSON schemas are generated from the TypeScript model
  (`packages/model`) and validated in Python. Nothing is built before Phase 4.
