# PSA Technical Roadmap: Closing the Gap with ETAP & PSAT

Phased evolution of **Power System Analysis Tool (PSA)** from a browser-native screening
workbench into an industrial-grade power system modeling and analysis suite, combining
**ETAP's** one-line diagram ergonomics and standards compliance with **PSAT's** deep
electromechanical and control-system dynamics.

**Status:** Milestone 1.1 and 1.2 are implemented (see `src/lib/routing.ts` and
`src/lib/routing.test.ts`). Everything else is planned work, tracked below.

---

## Milestone 1: CAD-Grade One-Line Diagram (SLD) & Line Routing Flexibility
**Goal:** Eliminate rigid straight-line overlaps and give engineers full CAD control over complex industrial and utility schematics.

- [x] **1.1 Branch Routing Data Model (`src/types/`, `src/lib/project.ts`)**
  - `routingMode: 'straight' | 'orthogonal'` — new branches default to `orthogonal`;
    files written before routing existed load as `straight`, so opening an old `.psa`
    does not reshuffle the drawing.
  - `waypoints: { x, y }[]` for user-defined bend vertices.
  - `fromAnchor?` / `toAnchor?` (`0..1` normalized offset) to distribute feeders along
    an extended busbar.
  - The fields live on `Line`, `Transformer` and `GenericComponent` through the shared
    `BranchRouting` interface, so undo/redo picks them up with the rest of the branch.
- [x] **1.2 Orthogonal Auto-Router & Busbar Port Distribution (`src/lib/routing.ts`)**
  - Manhattan polyline routing that leaves a horizontal busbar from its top or bottom
    edge and a vertical one from its side (`Bus.orientation`).
  - `assignBusbarAnchors` spreads parallel branches evenly when no explicit anchor is
    set, and keeps explicit anchors untouched.
  - Only the terminal segments are recomputed from bus positions, so interior waypoints
    stay where the user put them when a bus is dragged.
- [x] **1.3 Interactive Drawing & Vertex Editing (`src/components/Canvas.tsx`, `src/components/PropertiesPanel.tsx`)**
  - [x] Branches render through the router, so orthogonal routes and waypoints are visible on the diagram.
  - [x] Rubber-band preview during click-to-connect follows the same orthogonal router.
  - [x] Routing mode, anchor offsets, bend count and "Reset route" in the properties panel (lines and transformers).
  - [x] Pure editing helpers — `nearestSegment`, `insertWaypoint`, `removeWaypoint` — with unit tests.
  - [x] Draggable vertex handles and segment midpoint handles: dragging a bend moves it, dragging a
    segment midpoint inserts a bend there and keeps dragging it, double-clicking a bend removes it.
    Handles render only for the selected branch and respect grid snapping.
  - [ ] Mid-line component dropping (dropping a bus, breaker or switch on a line splits it into two branches).
  - [ ] `Shift`/`Tab` mode toggle during connect with port snap highlighting.
  - [ ] Draggable vertex handles (double-click deletes) and segment midpoint handles (drag inserts a bend).
  - [x] Mid-line component dropping: dropping a bus, breaker or switch onto a branch inserts a bus at the
    drop point and splits the branch into two halves through it, impedance apportioned by the drop position.
  - [x] `Shift`/`Tab` toggles the rubber band between orthogonal and straight while connecting, and the
    preview snaps to a bus port within 0.75 grid units, ringing the port it will connect to.
- [ ] **1.4 Verification**
  - Unit tests for orthogonal geometry, busbar port spacing and legacy `.psa` migration — **done in this PR**.
  - E2E tests (Playwright) for click-to-connect routing, vertex dragging and mid-line splitting — pending 1.3.

---

## Milestone 2: ETAP-Style Visualization, Overlays & Interactive TCC Coordination
**Goal:** Deliver high-density on-diagram engineering feedback, multi-scenario workflows, and interactive protection coordination.

- [ ] **2.1 Configurable On-Diagram Result Data Blocks**
- [ ] **2.2 Dark Schematic Theme & Large-Grid Mini-Map**
- [ ] **2.3 Interactive Time-Current Curve (TCC) Plot**
- [ ] **2.4 Multi-Scenario Configuration Manager**

---

## Milestone 3: Standards-Compliant Fault, Arc Flash & Contingency Solvers (ETAP Parity)
**Goal:** Replace screening approximations with full sequence-network fault analysis, IEEE 1584-2018 arc flash, and automated N-1 screening.

- [ ] **3.1 Sequence Networks & IEC 60909 / ANSI Short Circuit**
- [ ] **3.2 IEEE 1584-2018 Arc Flash Engine**
- [ ] **3.3 Load Flow Controls & Automated N-1 Contingency Runner**

---

## Milestone 4: Full DAE Dynamics & Standard Format Interoperability (PSAT Parity)
**Goal:** Unlock full electromechanical transient stability with active control loops and seamless import/export with standard power system benchmarks.

- [ ] **4.1 Higher-Order Synchronous Machines & DAE Solver**
- [ ] **4.2 Standard Benchmark Importers & Exporters (MATPOWER, IEEE CDF)**
- [ ] **4.3 Documentation & Benchmark Suite**
