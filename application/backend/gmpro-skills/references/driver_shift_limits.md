### Modeling Driver Shift & Work Limits

1.  Identify daily shift limits (e.g. "drivers can work at most 8 hours").
2.  Model absolute caps on total working hours (driving + waiting + service)
    using `routeDurationLimit.maxDuration` on the `Vehicle` object.
3.  Model absolute caps on driving/travel time only using
    `travelDurationLimit.maxDuration`.
4.  For soft shift bounds (e.g. preferred shift is 8 hours but can be exceeded
    at 45 dollars/hour overtime penalty), define `softMaxDuration` and
    `costPerHourAfterSoftMax` inside `routeDurationLimit`. See below for
    details.

--------------------------------------------------------------------------------

**Advanced Feature: Maximum route duration or working time** A route's duration
can be limited in two ways, either limiting the total travel or driving time, or
limiting the total working time (travel time + waiting time + visit time).

**Common Fields:**

-   `Vehicle.routeDurationLimit`: to limit the total duration of the route.
-   `Vehicle.travelDurationLimit`: to limit the total travel or driving time of
    the route.

In both cases, the DurationLimit message is used.

**Message: `DurationLimit`**

-   `maxDuration`: (string / Duration ending in `"s"`, optional) The hard
    maximum duration. Example: `"maxDuration": "28800s"` (8 hours)
-   `softMaxDuration`: (string / Duration ending in `"s"`, optional) The soft
    maximum duration which can be violated at a cost. This should not be used if
    a strict limit is desired. Example: `"softMaxDuration": "28800s"`
-   `costPerHourAfterSoftMax`: (double, optional) The cost per hour for the time
    after the soft maximum. Example: `"costPerHourAfterSoftMax": 45.0`

**Example: Hard 10-hour shift cap with soft 8-hour preference ($45/hr overtime)
and 6-hour driving cap**

```json
{
  "vehicles": [
    {
      "label": "Driver 1",
      "routeDurationLimit": {
        "maxDuration": "36000s",
        "softMaxDuration": "28800s",
        "costPerHourAfterSoftMax": 45.0
      },
      "travelDurationLimit": {
        "maxDuration": "21600s"
      }
    }
  ]
}
```
