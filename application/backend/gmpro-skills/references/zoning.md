### Modeling Zoning, Territories, & Zone Transit Penalties

1.  **Hard Zoning (Dedicated Zone Fleets — `Shipment.allowedVehicleIndices`)**:
    To strictly restrict each shipment to the vehicles dedicated to its
    geographic zone (or certified drivers), set `allowedVehicleIndices` on the
    shipment to the 0-based indices of that zone's vehicles in `model.vehicles`
    (no duplicates; omit if all vehicles are eligible).
2.  **Soft Zoning (Preferred Home Zone + Adjacent-Zone Overflow —
    `Shipment.costsPerVehicle` & `costsPerVehicleIndices`)**:
    *   **Home-zone vehicles**: Incur `0` assignment cost (omit their indices
        from `costsPerVehicleIndices`, as excluded vehicles default to cost
        `0`).
    *   **Adjacent-zone (overflow) vehicles**: Set `costsPerVehicleIndices` to
        their 0-based vehicle indices (no duplicates) and `costsPerVehicle` to
        their corresponding non-negative cross-zone assignment penalties (must
        match `costsPerVehicleIndices` in length). Alternatively, omit
        `costsPerVehicleIndices` and provide `costsPerVehicle` with one entry
        per vehicle in `model.vehicles`.
    *   **Excluding non-adjacent zones**: Set `allowedVehicleIndices` to the
        union of home-zone and adjacent-zone vehicle indices (or omit
        `allowedVehicleIndices` and assign a much higher penalty in
        `costsPerVehicle` to distant-zone vehicles).
    *   **Cost Model Requirement**: Whenever using `costsPerVehicle` or
        `transitionAttributes` costs, you **MUST omit `objectives`** and define
        vehicle operating/fixed costs on `vehicles` (see
        `references/cost_and_utility.md`).
3.  Label visits within specific territories or zones using tags (e.g.,
    "ZONE_A", "ZONE_B").
4.  Identify cross-zone transitions that carry costs (e.g., crossing from ZONE_A
    to ZONE_B).
5.  Create a `transitionAttributes` rule defining `srcTag` and `dstTag` to match
    target crossings.
6.  Apply a penalty cost using `cost` (fixed penalty) or `costPerKilometer`
    (proportional penalty).
7.  To discourage transitions exceeding a certain distance, use `distanceLimit`
    inside `transitionAttributes`.

--------------------------------------------------------------------------------

**Hard & Soft Vehicle-to-Zone Assignment (`Shipment`)**

Use `allowedVehicleIndices` to restrict which vehicles can serve a zone's
shipments, and `costsPerVehicle` + `costsPerVehicleIndices` to allow adjacent
zone vehicles as overflow at a fixed surcharge per shipment:

```json
{
  "model": {
    "vehicles": [
      { "label": "North-Zone-Van", "costPerHour": 30.0, "costPerKilometer": 1.0 },
      { "label": "Central-Zone-Van", "costPerHour": 30.0, "costPerKilometer": 1.0 },
      { "label": "South-Zone-Van", "costPerHour": 30.0, "costPerKilometer": 1.0 }
    ],
    "shipments": [
      {
        "label": "Strict South-Zone-Only Order (Hard Zoning)",
        "allowedVehicleIndices": [2],
        "deliveries": [
          {
            "arrivalLocation": { "latitude": 48.8282, "longitude": 2.3555 },
            "duration": "600s"
          }
        ]
      },
      {
        "label": "North Order Allowing Central Overflow for $50 (Soft Zoning)",
        "allowedVehicleIndices": [0, 1],
        "costsPerVehicleIndices": [1],
        "costsPerVehicle": [50.0],
        "deliveries": [
          {
            "arrivalLocation": { "latitude": 48.8924, "longitude": 2.3444 },
            "duration": "600s"
          }
        ]
      }
    ]
  }
}
```

--------------------------------------------------------------------------------

**Zone Transit Costs & Tolls**

The `cost` field adds a fixed penalty to any transition that matches the
`srcTag`/`dstTag` conditions. Unlike some constraints, adding a `cost` never
forbids a transition outright. However, it can be used to strongly discourage
certain transitions or create preferences.

The `costPerKilometer` field function is similar to `cost`, adding a penalty
proportional to the length of the travel for matching transitions, in addition
to vehicle-specific `costPerKilometer`.

**Example 1: Discourage transitions between Zone A and Zone B (Fixed toll
cost)** We have deliveries in ZONE_A, ZONE_B, and ZONE_C. Trips between ZONE_A
and ZONE B are difficult and should be penalized with an extra cost of 1000
units. We have 3 deliveries in ZONE_A, 3 in ZONE_B, and 2 in ZONE_C. Each visit
takes 5 minutes. Minimize total cost, with vehicle cost of 30 per hour, today
between 10am and 11am UTC on Nov 20, 2025.

```json
{
  "model": {
    "globalStartTime": "2025-11-20T10:00:00Z",
    "globalEndTime": "2025-11-20T11:00:00Z",
    "vehicles": [
      {
        "startLocation": { "latitude": 37.0, "longitude": -122.0 },
        "endLocation": { "latitude": 37.0, "longitude": -122.0 },
        "costPerHour": 30
      }
    ],
    "shipments": [
      {
        "deliveries": [
          {
            "arrivalLocation": { "latitude": 37.1, "longitude": -122.1 },
            "duration": "300s",
            "tags": ["ZONE_A"]
          }
        ]
      }
    ],
    "transitionAttributes": [
      {
        "srcTag": "ZONE_A",
        "dstTag": "ZONE_B",
        "cost": 1000
      },
      {
        "srcTag": "ZONE_B",
        "dstTag": "ZONE_A",
        "cost": 1000
      }
    ]
  }
}
```

**Example 2: Terrain-based Fuel/Operating Premium (Per-kilometer penalty)**
Travel within our 'MOUNTAIN' zone is expensive because of mountain fuel costs.
Any transition where both source and destination are in 'MOUNTAIN' should have
an additional cost of 3 per km. We have three deliveries in 'MOUNTAIN' and three
not in 'MOUNTAIN' between 8am and 10am UTC on Nov 20, 2025.

```json
{
  "model": {
    "globalStartTime": "2025-11-20T08:00:00Z",
    "globalEndTime": "2025-11-20T10:00:00Z",
    "vehicles": [
      {
        "startLocation": { "latitude": 34.0, "longitude": -118.0 },
        "endLocation": { "latitude": 34.0, "longitude": -118.0 },
        "costPerKilometer": 1,
        "costPerHour": 60
      }
    ],
    "shipments": [
      {
        "deliveries": [
          {
            "arrivalLocation": { "latitude": 34.1, "longitude": -118.2 },
            "duration": "300s",
            "tags": ["MOUNTAIN"]
          }
        ]
      }
    ],
    "transitionAttributes": [
      {
        "srcTag": "MOUNTAIN",
        "dstTag": "MOUNTAIN",
        "costPerKilometer": 3.0
      }
    ]
  }
}
```

**Example 3: Discourage transitions exceeding a distance limit** We want to
discourage trips over 50km between ZONE_X and ZONE_Y. Any transition between
ZONE_X and ZONE_Y that exceeds 50km should be penalized at a rate of 100 per
extra kilometer between 1pm and 5pm UTC on Nov 20, 2025.

```json
{
  "model": {
    "globalStartTime": "2025-11-20T13:00:00Z",
    "globalEndTime": "2025-11-20T17:00:00Z",
    "vehicles": [
      {
        "startLocation": { "latitude": 35.5, "longitude": -120.0 },
        "endLocation": { "latitude": 35.5, "longitude": -120.0 },
        "costPerKilometer": 1,
        "costPerHour": 60
      }
    ],
    "shipments": [
      {
        "deliveries": [
          {
            "arrivalLocation": { "latitude": 35.0, "longitude": -120.0 },
            "duration": "300s",
            "tags": ["ZONE_X"]
          }
        ]
      },
      {
        "deliveries": [
          {
            "arrivalLocation": { "latitude": 36.0, "longitude": -120.0 },
            "duration": "300s",
            "tags": ["ZONE_Y"]
          }
        ]
      }
    ],
    "transitionAttributes": [
      {
        "srcTag": "ZONE_X",
        "dstTag": "ZONE_Y",
        "distanceLimit": {
          "softMaxMeters": "50000",
          "costPerKilometerAboveSoftMax": 100
        }
      },
      {
        "srcTag": "ZONE_Y",
        "dstTag": "ZONE_X",
        "distanceLimit": {
          "softMaxMeters": "50000",
          "costPerKilometerAboveSoftMax": 100
        }
      }
    ]
  }
}
```
