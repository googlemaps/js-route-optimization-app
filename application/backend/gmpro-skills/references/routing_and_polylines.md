### Modeling Routing Mode & Route Polylines

1.  **Default (Road Network + Polylines)**: At the top level of
    `OptimizeToursRequest` (outside `model`), set `"populatePolylines": true` so
    `ShipmentRoute.routePolyline` is returned, and omit `useGeodesicDistances` /
    `geodesicMetersPerSecond`.
2.  **Per-Leg Polylines**: Set `"populateTransitionPolylines": true` only if
    per-leg polylines or route tokens (`Transition.routePolyline` /
    `routeToken`) are requested.
3.  **Straight-Line / Geodesic Exception**: Only set `"useGeodesicDistances":
    true` (with `"geodesicMetersPerSecond"` `>= 1.0`) if the user explicitly
    requests straight-line / geodesic distances. Note that `populatePolylines`,
    `populateTransitionPolylines`, `considerRoadTraffic`, `vehicle `travelMode`
    and `routeModifiers` are incompatible with `useGeodesicDistances` set to
    true.

```json
{
  "populatePolylines": true,
  "model": {
    "vehicles": [
      { "startLocation": { "latitude": 37.7749, "longitude": -122.4194 } }
    ],
    "shipments": [
      {
        "deliveries": [
          { "arrivalLocation": { "latitude": 37.7897, "longitude": -122.4014 } }
        ]
      }
    ]
  }
}
```
