# FloorPlan – Map Geometry Prototype

Prototype v0.1: Leaflet mapping, OSM and Esri imagery layers, polygon drawing/editing, DXF and CSV import, GeoJSON export.

## Run
Open `index.html` in a browser (internet connection required for CDN libraries and map tiles). For best results use a local static server, e.g. `python -m http.server 8000` then visit `http://localhost:8000`.

## Current prototype scope / limitations
- DXF import is deliberately preliminary: it reads LINE and POLYLINE/LWPOLYLINE entities, and uses the first usable entity path as the placement outline. DXF has no assumed georeferencing; clicking the map places its local coordinates using the selected unit and approximate latitude-based conversion. This is not a proper control-point or affine georeferencing workflow yet.
- CSV format: two columns, longitude and latitude, one coordinate per line (header rows are currently not handled). Click the map once to commit the imported polygon.
- Snap prototype snaps new geometry vertices to existing vertices within screen-space distance. It does not yet snap to edges or dynamically snap during drawing.
- Alt-drag on selected polygon translates it. Alt+Shift-drag rotates it. Gestures are approximate and not yet fully integrated with Geoman toolbar state.
- Test in a dedicated branch; do not merge to main without review.
