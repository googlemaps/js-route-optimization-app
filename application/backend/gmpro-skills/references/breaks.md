### Modeling Breaks

1.  Define break rules under `breakRule` on the `Vehicle` object.
2.  Specify exact break scheduling windows using `breakRequests`.
3.  Specify periodic rest timings (e.g., rest after 4 hours) using
    `frequencyConstraints`. See below for details.

--------------------------------------------------------------------------------

**Message: `BreakRule`** Rules to generate time breaks for a vehicle (e.g. lunch
breaks).

-   `breakRequests`: (repeated BreakRequest, REQUIRED) Sequence of breaks that
    must occur, scheduled in the order they are specified.
    -   `earliestStartTime`: (string / RFC 3339 Timestamp, REQUIRED, e.g.
        `"2025-10-15T11:00:00Z"`)
    -   `latestStartTime`: (string / RFC 3339 Timestamp, REQUIRED, e.g.
        `"2025-10-15T13:00:00Z"`)
    -   `minDuration`: (string / Duration ending in `"s"`, REQUIRED, e.g.
        `"1800s"`)
-   `frequencyConstraints`: (repeated FrequencyConstraint, optional) Constrain
    frequency and duration of breaks.

    -   `minBreakDuration`: (string / Duration ending in `"s"`, REQUIRED, e.g.
        `"2700s"`)
    -   `maxInterBreakDuration`: (string / Duration ending in `"s"`, REQUIRED,
        e.g. `"18000s"`) Maximum interval of route time that does not include a
        break of at least `minBreakDuration`.

-   **Use case 1:** Each vehicle must take a 30-minute break between 11:00 and
    13:00 on October 15th, 2025.

```json
{
  "breakRule": {
    "breakRequests": [
      {
        "earliestStartTime": "2025-10-15T11:00:00Z",
        "latestStartTime": "2025-10-15T13:00:00Z",
        "minDuration": "1800s"
      }
    ]
  }
}
```

-   **Use case 2:** Drivers must take a 45-minute break every 5 hours of work.
    This rule ensures that if a route portion without a break of at least 45
    minutes exceeds 5 hours, a break will be scheduled. If multiple breaks may
    be needed (e.g. for routes > 10 hours), add multiple `breakRequests`.

```json
{
  "breakRule": {
    "breakRequests": [
      {
        "earliestStartTime": "2025-10-15T00:00:00Z",
        "latestStartTime": "2025-10-15T12:00:00Z",
        "minDuration": "2700s"
      }
    ],
    "frequencyConstraints": [
      {
        "minBreakDuration": "2700s",
        "maxInterBreakDuration": "18000s"
      }
    ]
  }
}
```
