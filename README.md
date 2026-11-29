# FloorPlan prototype — Land / Space levels

Prototype focused on separating land (Land) and operational space (Space), with buildings and rooms intentionally postponed.

## Run
Serve this folder locally (e.g. `python -m http.server 8000`) and open http://localhost:8000. Network access is required for map tiles and CDN libraries.

## Current features
- Map panel is confined to the workspace; map no longer occupies the entire page.
- Separate land and space registration entry points, each initially asks the geometry-import method: draw, DXF, or CSV.
- Space can reference one or more existing lands (checkbox multi-select), copy their geometry into a multi-part space, or use independent / manually drawn / imported geometry.
- OSM and satellite layer choices.
- DXF polyline import and map-anchor placement preview; CSV longitude/latitude import.
- Polygon editing and snap configuration via Leaflet Geoman; basic Alt-drag move, Alt+Shift rotate.
- GeoJSON export includes record types and space-to-land references.

## Known limitations
This is an early prototype, not a verified production GIS editor. DXF import currently uses the first polyline and simple map anchoring, not a full georeferencing workflow. Space geometry based on selected lands is represented as multiple polygons (not dissolved). Snap behavior and drawing completion should be tested in-browser. The imported CSV format is rows of longitude,latitude.
