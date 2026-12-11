### Modeling Route Distance & Mileage Limits

1.  Identify strict maximum mileage ranges per route (e.g. "no vehicle can
    travel more than 300km in a day").
2.  Model hard distance boundaries using `routeDistanceLimit.maxMeters` on the
    `Vehicle`.
3.  Model voluntary targets (e.g. "encourage routes under 150km, charging 5
    dollars per km overflow") using `routeDistanceLimit.softMaxMeters` paired
    with `costPerKilometerAboveSoftMax`. See below for details.

--------------------------------------------------------------------------------

**Message: `DistanceLimit`**

-   `maxMeters`: (string / `int64` as string in JSON, optional) A hard limit
    constraining the distance to be at most maxMeters (e.g., `"maxMeters":
    "300000"`).
-   `softMaxMeters`: (string / `int64` as string in JSON, optional) A soft limit
    not enforcing a maximum distance limit, but when violated results in a cost
    (e.g., `"softMaxMeters": "150000"`). If defined, `softMaxMeters` must be
    less than `maxMeters`.
-   `costPerKilometerAboveSoftMax`: (double, optional) Cost per kilometer
    incurred if distance is above `softMaxMeters`.

**Example: Hard 300km cap with soft 150km preference ($5/km overflow)**

```json
{
  "vehicles": [
    {
      "label": "Van 1",
      "routeDistanceLimit": {
        "maxMeters": "300000",
        "softMaxMeters": "150000",
        "costPerKilometerAboveSoftMax": 5.0
      }
    }
  ]
}
```
