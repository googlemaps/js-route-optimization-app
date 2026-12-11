### Modeling the Vehicle Fleet

1.  Check user input to identify the list of available vehicles, their labels,
    and their starting and ending depots.
2.  Define them under the `vehicles` repeated field in the `ShipmentModel`
    configuration.
3.  If the starting or ending depot/location is not specified, omit the
    `startLocation` / `startWaypoint` or `endLocation` / `endWaypoint` fields.
    (The solver will allow a vehicle to start or end at its first/last visit).
4.  Do NOT set dynamic travel/operating costs on the vehicle unless specifically
    mapped by the `cost_and_utility.md` reference, as scaling operating costs is
    technical and depends on the target optimization objective.

```json
{
  "vehicles": [
    {
      "label": "Van 1",
      "startLocation": { "latitude": 37.78, "longitude": -122.4 },
      "endLocation": { "latitude": 37.78, "longitude": -122.4 },
      "startTimeWindows": [
        {
          "startTime": "2025-10-15T08:00:00Z",
          "endTime": "2025-10-15T09:00:00Z"
        }
      ],
      "endTimeWindows": [
        {
          "startTime": "2025-10-15T16:00:00Z",
          "endTime": "2025-10-15T18:00:00Z"
        }
      ]
    }
  ]
}
```
