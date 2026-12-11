### Modeling Site Setup & Gated Delays

1.  Identify gated areas, buildings, or campuses requiring a setup/arrival delay
    (e.g., a "gated campus" requiring 5 mins check-in).
2.  Model this by adding a specific tag (e.g. "CAMPUS" or "BLDG_A") to all visit
    requests inside that zone.
3.  Use `transitionAttributes` to apply a `delay` when transiting into or out of
    the tag group.
4.  For entry/arrival delays (e.g. security gate), use `excludedSrcTag` pointing
    to the target tag paired with `dstTag` pointing to the target tag (e.g.,
    `excludedSrcTag: "CAMPUS"`, `dstTag: "CAMPUS"`).
5.  For departure/loading delays, use `srcTag` paired with `excludedDstTag`. See
    below for details.

--------------------------------------------------------------------------------

**Typical usages of `delay`**

The `delay` field introduces a time penalty when transitioning between different
kinds of visits or locations. Its uses can be classified as follows:

1.  **Modeling Physical Delays:** Use `delay` to represent actual time spent due
    to operational constraints.

    *   **Arrival delays:** Time spent parking, waiting for security or gate
        access at a closed campus, or finding packages in the truck before a
        visit. These depend on the destination and are often modeled using
        `excludedSrcTag` and `dstTag` to apply the delay only when *entering* a
        zone defined by `dstTag`.
    *   **Departure delays:** Time spent completing paperwork, loading a
        package, or planning the next steps after a visit. These depend on the
        source and are often modeled using `srcTag` and `excludedDstTag` to
        apply the delay only when *leaving* a zone defined by `srcTag` for a
        different zone.

2.  **Modeling Preferences:** The time penalty added by `delay` can both make
    some transitions infeasible (e.g. when coupled with time window constraints)
    or make some transitions more costly (when time-based costs like
    `costPerHour` or time-based objectives like `MIN_WORKING_TIME` are used).

**Example 1: Gated Campus Security Checkin** We deliver to several buildings on
a secure campus, all tagged 'CAMPUS'. The first time a vehicle arrives at any
'CAMPUS' location from outside, there is a 5-minute delay for the driver to
check in at the security gate. If the driver travels between two 'CAMPUS'
locations or leaves the campus, no security delay is incurred. We have 3
deliveries on campus: (37.42, -122.15), (37.421, -122.151), (37.422, -122.15).
We have 1 delivery off campus: (37.4, -122.1). The vehicle starts and ends at
(37.4, -122.1) and we want to minimize total duration between 8am and 5pm on Nov
18, 2025 UTC. Each delivery takes 5 minutes.

```json
{
  "model": {
    "globalStartTime": "2025-11-18T08:00:00Z",
    "globalEndTime": "2025-11-18T17:00:00Z",
    "vehicles": [
      {
        "startLocation": { "latitude": 37.4, "longitude": -122.1 },
        "endLocation": { "latitude": 37.4, "longitude": -122.1 }
      }
    ],
    "shipments": [
      {
        "deliveries": [
          {
            "arrivalLocation": { "latitude": 37.42, "longitude": -122.15 },
            "duration": "300s",
            "tags": ["CAMPUS"]
          }
        ]
      },
      {
        "deliveries": [
          {
            "arrivalLocation": { "latitude": 37.421, "longitude": -122.151 },
            "duration": "300s",
            "tags": ["CAMPUS"]
          }
        ]
      },
      {
        "deliveries": [
          {
            "arrivalLocation": { "latitude": 37.422, "longitude": -122.15 },
            "duration": "300s",
            "tags": ["CAMPUS"]
          }
        ]
      },
      {
        "deliveries": [
          {
            "arrivalLocation": { "latitude": 37.4, "longitude": -122.1 },
            "duration": "300s"
          }
        ]
      }
    ],
    "transitionAttributes": [
      {
        "dstTag": "CAMPUS",
        "excludedSrcTag": "CAMPUS",
        "delay": "300s"
      }
    ],
    "objectives": [
      { "type": "MIN_WORKING_TIME" }
    ]
  }
}
```

**Example 2: Gated Parking / Navigating large buildings** We perform many
deliveries in large buildings ('BLDG_A', 'BLDG_B'). For each delivery, about 10
minutes of the service time is for parking, finding the entrance, and navigating
the building, which doesn't need to be repeated if multiple deliveries in the
same building are done back-to-back. Visits themselves take 5 minutes. We have 2
deliveries in BLDG_A (37.794, -122.394) and 2 in BLDG_B (37.774, -122.419).
Vehicle starts and ends at depot (37.78, -122.4). Minimize total working time
today from 9am to 5pm UTC Nov 18 2025.

```json
{
  "model": {
    "globalStartTime": "2025-11-18T09:00:00Z",
    "globalEndTime": "2025-11-18T17:00:00Z",
    "vehicles": [
      {
        "startLocation": { "latitude": 37.78, "longitude": -122.4 },
        "endLocation": { "latitude": 37.78, "longitude": -122.4 }
      }
    ],
    "shipments": [
      {
        "deliveries": [
          {
            "arrivalLocation": { "latitude": 37.794, "longitude": -122.394 },
            "duration": "300s",
            "tags": ["BLDG_A"]
          }
        ]
      },
      {
        "deliveries": [
          {
            "arrivalLocation": { "latitude": 37.794, "longitude": -122.394 },
            "duration": "300s",
            "tags": ["BLDG_A"]
          }
        ]
      },
      {
        "deliveries": [
          {
            "arrivalLocation": { "latitude": 37.774, "longitude": -122.419 },
            "duration": "300s",
            "tags": ["BLDG_B"]
          }
        ]
      },
      {
        "deliveries": [
          {
            "arrivalLocation": { "latitude": 37.774, "longitude": -122.419 },
            "duration": "300s",
            "tags": ["BLDG_B"]
          }
        ]
      }
    ],
    "transitionAttributes": [
      {
        "excludedSrcTag": "BLDG_A",
        "dstTag": "BLDG_A",
        "delay": "600s"
      },
      {
        "excludedSrcTag": "BLDG_B",
        "dstTag": "BLDG_B",
        "delay": "600s"
      }
    ],
    "objectives": [
      { "type": "MIN_WORKING_TIME" }
    ]
  }
}
```
