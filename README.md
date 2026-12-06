# FloorPlan Prototype v0.4

A browser prototype for registering educational land parcels and spaces.

## Run

Run from this directory with a local web server:

```bash
python -m http.server 8000
```

Open `http://localhost:8000`.

## DXF import workflow

1. Start **Register land** or **Register space** and choose **DXF**.
2. Select the CAD drawing unit (m, cm, or mm).
3. The importer reads closed `LWPOLYLINE`, closed 2D `POLYLINE` (including bulge segments), and `CIRCLE` entities from the DXF ENTITIES section.
4. If more than one closed boundary is found, choose its index when prompted.
5. Move the pointer over the map: the selected boundary follows the pointer as a ghost preview. With Snap enabled, DXF vertices automatically seek the nearest existing land vertex (priority) or land edge within 15 screen pixels. The preview changes to teal when a snap is active. Click to place the snapped preview.
6. The imported polygon is added to the active land/space layer and can be edited with Leaflet-Geoman.
7. After placement, hold **Alt** and drag to move the selected polygon; hold **Alt+Shift** and drag to rotate it. Vertex handles are rebuilt after the transform so they follow the polygon. Press Escape before placement to cancel.

The CAD drawing is treated as local Cartesian geometry. It is not assumed to contain geographic coordinates. Placement is a translation onto the map; this prototype does not yet perform rotation/scale fitting from multiple control points or full DXF block/INSERT, SPLINE, HATCH, or 3D entity interpretation.

## Current scope

- Separate land and space records.
- Land registration is fully independent: any number of legal parcels can be registered without creating a space. When registering a space, the user first declares whether it has land. A land-backed space can reuse one or more complete land polygons, or define a partial boundary by drawing, DXF, or CSV; in all cases its geometry must remain inside the selected land union. A no-land space is registered independently and is intended for later classification of its buildings as temporary.
- OSM and satellite basemaps.
- Polygon drawing/editing and basic snapping through Leaflet-Geoman.
- DXF placement snapping to existing land vertices and edges (15 px tolerance).
- Alt-drag translation and Alt+Shift-drag rotation with edit-handle refresh.
- DXF and CSV import, GeoJSON export.

This is a prototype. Data is held in browser memory and is not persisted to a database.


## DXF placement snap behavior

Snap is applied as a rigid translation to the entire imported ring; it never stretches or reshapes the CAD geometry. Vertex-to-vertex matches are preferred, followed by vertex-to-edge projection. The closest qualifying match within 15 screen pixels is used. The current prototype does not yet support edge-to-edge parallel alignment, angle snapping, or choosing among multiple snap candidates.


## Land and space relationship

- **Land** is the legal/title boundary. Registering land does not create or require a space.
- **Space** is the operational boundary of the school. It may reuse one complete land or several complete lands, or be a partial geometry inside one or more selected lands.
- To reuse whole lands, double-click a land polygon. Use Ctrl+click to select multiple lands, then double-click one selected land or use the toolbar action to create the space.
- For a partial space, Ctrl+click the relevant land parcels and choose **ترسیم محدوده بخشی از زمین‌ها**, then choose drawing, DXF, or CSV. The geometry is rejected if it is not fully contained in the union of the selected lands.
- If the answer to **آیا این فضا دارای زمین است؟** is no, the space is registered without land references. Building-level temporary status will be handled in the later building-registration stage.

Containment validation uses Turf.js (loaded from unpkg CDN). This prototype remains in-memory only; persistence and server-side validation are not included.


## Building registration (initial workflow)

- A building is linked to exactly one registered space; a space may contain multiple buildings.
- The user enters above-ground floor count (including ground floor) and basement floor count first.
- The application generates the ordered floor list from the lowest basement through ground floor and upper floors.
- Exactly one DXF file is assigned to each floor. The current DXF parser checks that the file contains at least one supported closed boundary and reports the number of detected closed polygons.
- This stage stores the selected browser File objects and their metadata in memory only. It does not yet extract floor footprints or room polygons into map layers, persist files, or export building/floor records.
