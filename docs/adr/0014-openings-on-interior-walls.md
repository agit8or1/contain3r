# ADR 0014 — Doors and windows can be hosted on interior walls

- Status: Accepted (Phase 3, 2026-12-12).
- Context: Interior doors could only be "free" openings, which do not move with the wall and are
  not counted against it.
- Decision:
  - `HostedOpening.hostId` may name an interior wall on the same level. On a wall, `offsetMm` is
    measured from (x1, y1). `side` is `N` (the left-hand face going from x1 to x2) or `S`.
    Validation maps E/W to N/S, clamps the offset to the wall length and drops openings whose
    host is missing. The file format version is unchanged: older files never contain wall hosts.
  - Commands treat wall hosts like container hosts: placement, slide, re-host, delete and
    duplicate cascade, and re-clamping when the wall is edited or shortened.
  - 2D shows the swing towards the chosen face. 3D cuts through the wall. The vector drawings
    blank the wall at the opening.
  - A new design warning, `opening-blocked`, flags a door or window on a container side that
    another container on the same level touches (Phase 2 known issue 10).
- Consequences: interior door counts in the takeoff include wall-hosted doors. Older versions of
  Contain3r would drop such doors when opening a newer file (the validator removes unknown hosts).
