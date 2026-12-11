### Modeling Task Orderings, Sequences, and Time Gaps

Use precedence rules to enforce ordering or specific time gaps between shipment
tasks.

1.  **Basic Ordering**: Enforce sequence dependencies where a specific shipment
    task must occur before another (e.g., "deliver order 1 before picking up
    order 2").
    *   Model this using `precedenceRules` under the model.
    *   Link tasks by index (`firstIndex` and `secondIndex`), specifying task
        states (`firstIsDelivery` or `secondIsDelivery`).
2.  **Time Gaps**: Model rest windows or mandatory gaps between specific tasks
    (e.g., "leave 30 minutes after daycare pickup before beginning dance school
    dropoff").
    *   Implement this by adding `offsetDuration` to the `precedenceRules`
        definition, showing the required time gap between the first and second
        tasks.
    *   `offsetDuration` can be positive (to enforce a gap) or negative.

--------------------------------------------------------------------------------

**Message: `PrecedenceRule` (Indices & Sequences)**

-   `firstIndex`: (int32, REQUIRED) Shipment index of the "first" event.
-   `firstIsDelivery`: (bool, optional) If true, indicates that the "first"
    event is a delivery. If false, indicates that it is a pickup.
-   `secondIndex`: (int32, REQUIRED) Shipment index of the "second" event.
-   `secondIsDelivery`: (bool, optional) If true, indicates that the "second"
    event is a delivery. If false, indicates that it is a pickup.
-   `offsetDuration`: (string / Duration ending in `"s"`, optional) The offset
    between the "first" and "second" event start times. If you want to ensure
    that the second event starts after the first event, provide a positive
    duration. It can also be negative. Example: `"offsetDuration": "3600s"`

**Example 1: Time Offset between Daycare and Dance school** We pick up the
daughter and her friends from school between 3:00pm and 3:15pm UTC on Oct 15,
2025 and bring them home. We also bring the daughter to dance drop-off between
3:45pm and 4:00pm UTC. We need to ensure the daughter leaves for dance at least
30 minutes (`"1800s"`) after she arrives home from school.

```json
{
  "model": {
    "globalStartTime": "2025-10-15T14:00:00Z",
    "globalEndTime": "2025-10-15T18:00:00Z",
    "vehicles": [
      {
        "label": "Family Vehicle",
        "startLocation": { "latitude": 49.280426, "longitude": -123.135477 },
        "endLocation": { "latitude": 49.280426, "longitude": -123.135477 }
      }
    ],
    "shipments": [
      {
        "label": "School Pickup",
        "pickups": [
          {
            "arrivalLocation": { "latitude": 49.293375, "longitude": -123.132642 },
            "duration": "300s",
            "timeWindows": [
              {
                "startTime": "2025-10-15T15:00:00Z",
                "endTime": "2025-10-15T15:15:00Z"
              }
            ]
          }
        ],
        "deliveries": [
          {
            "arrivalLocation": { "latitude": 49.280426, "longitude": -123.135477 }
          }
        ]
      },
      {
        "label": "Dance Dropoff",
        "pickups": [
          {
            "arrivalLocation": { "latitude": 49.280426, "longitude": -123.135477 }
          }
        ],
        "deliveries": [
          {
            "arrivalLocation": { "latitude": 49.279984, "longitude": -123.114231 },
            "timeWindows": [
              {
                "startTime": "2025-10-15T15:45:00Z",
                "endTime": "2025-10-15T16:00:00Z"
              }
            ]
          }
        ]
      }
    ],
    "precedenceRules": [
      {
        "firstIndex": 0,
        "firstIsDelivery": true,
        "secondIndex": 1,
        "secondIsDelivery": false,
        "offsetDuration": "1800s"
      }
    ]
  }
}
```
