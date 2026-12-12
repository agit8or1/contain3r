# ADR 0013 — Rooms are derived from spaces and interior walls

- Status: Accepted (Phase 3, 2026-12-12).
- Context: Phase 2 spaces were containers joined by "combine". Interior walls did not split
  them, so room areas and sizes were wrong once walls were drawn (Phase 2 known issue).
- Decision:
  - `detectRooms(design, spaces)` in `packages/geometry/src/rooms.ts` is a pure function. It is
    recomputed with the other derived data after every change.
  - The floor of a space is its container interiors (typical published sizes, unverified),
    plus the strips between the interiors of combined boxes. Axis-aligned interior walls are
    obstacles at full thickness. Their ends are extended by `WALL_CLOSE_MM` (100 mm), so a
    wall drawn to the inside face closes a room.
  - Rooms come from an exact grid decomposition (every distinct edge coordinate) and a flood
    fill. Areas are exact for rectilinear plans. A room is "rectangular" when it fills its
    bounding box. Only then are width × depth shown.
  - Diagonal walls are not used to split rooms. They are reported, and the Rooms panel says so.
  - Room keys stay stable while the walls that bound them stay the same. Use tags (bedroom,
    kitchen, …) are stored per key, as space tags were. A single-room space keeps the space
    key, so Phase 2 tags carry over.
- Consequences: net areas exclude wall thickness and depend on typical interior sizes. They are
  planning figures, labelled as such, and not measured or code floor areas.
