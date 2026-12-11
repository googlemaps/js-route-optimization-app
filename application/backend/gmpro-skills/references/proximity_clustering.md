### Modeling Proximity Clustering & Condensed Routes

Use proximity clustering when you want to **condense routes** by prioritizing
nearby stops to be served **back-to-back and by the same vehicle**, or when
grouping stops within walking distance / building bounds.

1.  **Match All Transitions (`excludedSrcTag` + `excludedDstTag`)**:
    -   Configure a `transitionAttributes` entry that applies to **every**
        transition in the model by setting both `excludedSrcTag` and
        `excludedDstTag` to a dummy tag that does **not** appear on any visit's
        `tags` or vehicle's `startTags`/`endTags` (e.g., `"UNUSED_TAG"` or
        `"DUMMY"`). Leave `srcTag` and `dstTag` unset.
2.  **Configure a Soft `distanceLimit` (`maxMeters` is NOT Supported)**:
    -   In `transitionAttributes.distanceLimit`, **only soft distance limits are
        supported** — never set `maxMeters` (hard distance limits on transitions
        fail validation with
        `TRANSITION_ATTRIBUTES_DISTANCE_LIMIT_MAX_METERS_UNSUPPORTED`).
    -   Set `distanceLimit.softMaxMeters` (as a string, e.g., `"100"`) to the
        proximity threshold. If the user does not specify a distance, use
        `"100"` (100 meters, roughly one city block).
    -   Set `distanceLimit.costPerKilometerBelowSoftMax` to a high cost (e.g.,
        `50` or `10`), and optionally set
        `distanceLimit.costPerKilometerAboveSoftMax` to a much lower value
        (e.g., `1`, or leave it unset).
    -   **Why this works**: `costPerKilometerBelowSoftMax` must be **strictly
        greater** than `costPerKilometerAboveSoftMax`. Charging a steep per-km
        rate on the first `softMaxMeters` of every transition makes short
        transitions (< `softMaxMeters`) much cheaper than medium/long
        transitions, incentivizing the solver to chain nearby stops back-to-back
        on the same vehicle and consolidate long travel into fewer inter-cluster
        legs.
3.  **Cost Model Requirement (Omit `objectives`)**:
    -   Because `transitionAttributes.distanceLimit` uses a cost field, you
        **must** omit (or remove) the `objectives` block from `model`
        (`OBJECTIVE_INCOMPATIBLE_WITH_COST_IN_MODEL`) and express baseline
        routing goals via vehicle cost rates (`costPerHour`,
        `costPerKilometer`).

--------------------------------------------------------------------------------

**Example 1: Walking-distance proximity clustering (explicit threshold & cost)**
Encourage visits within 200m to be performed consecutively by adding a cost of
10 per km for distances up to 200m across all transitions (capped above 200m).
We have 4 deliveries: (40.0, -120.0), (40.001, -120.001), (40.1, -120.1), and
(40.101, -120.101). One vehicle starts/ends at (40.0, -120.0) from 2025-11-20
08:00 to 09:00 UTC with `costPerKilometer: 1` and `costPerHour: 60`.

```json
{
  "model": {
    "globalStartTime": "2025-11-20T08:00:00Z",
    "globalEndTime": "2025-11-20T09:00:00Z",
    "vehicles": [
      {
        "startLocation": { "latitude": 40.0, "longitude": -120.0 },
        "endLocation": { "latitude": 40.0, "longitude": -120.0 },
        "costPerKilometer": 1,
        "costPerHour": 60
      }
    ],
    "shipments": [
      {
        "deliveries": [
          {
            "arrivalLocation": { "latitude": 40.0, "longitude": -120.0 },
            "duration": "60s"
          }
        ]
      },
      {
        "deliveries": [
          {
            "arrivalLocation": { "latitude": 40.001, "longitude": -120.001 },
            "duration": "60s"
          }
        ]
      },
      {
        "deliveries": [
          {
            "arrivalLocation": { "latitude": 40.1, "longitude": -120.1 },
            "duration": "60s"
          }
        ]
      },
      {
        "deliveries": [
          {
            "arrivalLocation": { "latitude": 40.101, "longitude": -120.101 },
            "duration": "60s"
          }
        ]
      }
    ],
    "transitionAttributes": [
      {
        "excludedSrcTag": "DUMMY",
        "excludedDstTag": "DUMMY",
        "distanceLimit": {
          "softMaxMeters": "200",
          "costPerKilometerBelowSoftMax": 10
        }
      }
    ]
  }
}
```

**Example 2: Condense routes so nearby visits are served back-to-back by the
same vehicle** When asked to make routes more "condensed" by prioritizing nearby
visits to be delivered back-to-back and by the same vehicle (without a specific
meter threshold), add a universal `transitionAttributes` entry with
`softMaxMeters: "100"`, `costPerKilometerBelowSoftMax: 50`, and
`costPerKilometerAboveSoftMax: 1` (and ensure `objectives` is omitted):

```json
{
  "model": {
    "transitionAttributes": [
      {
        "excludedSrcTag": "UNUSED_TAG",
        "excludedDstTag": "UNUSED_TAG",
        "distanceLimit": {
          "softMaxMeters": "100",
          "costPerKilometerBelowSoftMax": 50,
          "costPerKilometerAboveSoftMax": 1
        }
      }
    ]
  }
}
```
