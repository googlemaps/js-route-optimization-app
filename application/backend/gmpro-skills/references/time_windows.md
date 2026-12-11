### Modeling Time Windows & Preferences

1.  Format all dates and times directly as RFC 3339 / ISO 8601 UTC timestamp
    strings (e.g., `"2025-10-15T13:00:00Z"`).
2.  Set workday constraints using `globalStartTime` and `globalEndTime` at the
    model level (`ShipmentModel`), inferring them from the earliest/latest
    vehicle start/end times when omitted (see `SKILL.md` Step 2).
3.  **Hard limits:** Set `startTime` and `endTime` directly in a visit's
    `timeWindows` or a vehicle's `startTimeWindows`/`endTimeWindows`.
4.  **Soft window preferences:** Specify `softStartTime` or `softEndTime` along
    with late penalties (`costPerHourAfterSoftEndTime`) or early penalties
    (`costPerHourBeforeSoftStartTime`) on the visit window. See below for
    details.

--------------------------------------------------------------------------------

**Advanced Feature: Soft Time Windows**

This feature lets you express a *preference* for an event to happen within a
time range, applying a penalty cost if the event occurs outside it.

**Key Rules:**

*   You **MUST** use a cost-based model (the `objectives` field cannot be used).
*   Can only be applied to a `timeWindows` block if it is the **only** one in
    the list for that visit or vehicle start or end.
*   `softStartTime` must be paired with `costPerHourBeforeSoftStartTime`.
*   `softEndTime` must be paired with `costPerHourAfterSoftEndTime`.

**How to Set Costs** The key is to balance the soft time window penalties
against other operational costs. The solver will always choose the path with the
lowest total cost.

*   **Scenario:** Imagine the solver must choose between:

    1.  Being **30 minutes late** for Shipment B.
    2.  **Skipping** Shipment A, which has a `penaltyCost` of 50.

*   **Outcome:**

    *   **IF** `costPerHourAfterSoftEndTime` for Shipment B is less than 100 the
        solver will choose to be late as the cost incurred by lateness will be
        lower than the penalty cost for skipping.
    *   **IF** `costPerHourAfterSoftEndTime` for Shipment B is greater than 100,
        the solver will choose to skip Shipment A (cost = 50 < "30 minutes
        lateness cost").

**Use Case 1: Preferred Pickup or Delivery Time on a Visit** To model a delivery
preferred between 2pm and 3pm but possible between 1pm and 4pm on October 15,
2025, with a penalty of 30 dollars/hour for being late and 20 dollars per hour
for being early:

```json
{
  "deliveries": [
    {
      "arrivalLocation": { "latitude": 48.85, "longitude": 2.35 },
      "timeWindows": [
        {
          "startTime": "2025-10-15T13:00:00Z",
          "endTime": "2025-10-15T16:00:00Z",
          "softStartTime": "2025-10-15T14:00:00Z",
          "softEndTime": "2025-10-15T15:00:00Z",
          "costPerHourBeforeSoftStartTime": 20,
          "costPerHourAfterSoftEndTime": 30
        }
      ]
    }
  ]
}
```

**Use Case 2: Optional Pickup or Delivery Time on a Visit** To model a delivery
preferred between 2pm and 5pm but possible anytime on October 15, 2025, with a
penalty of 30 dollars/hour for being late and 20 dollars per hour for being
early, remove the `startTime` and `endTime` fields altogether:

```json
{
  "deliveries": [
    {
      "arrivalLocation": { "latitude": 48.85, "longitude": 2.35 },
      "timeWindows": [
        {
          "softStartTime": "2025-10-15T14:00:00Z",
          "softEndTime": "2025-10-15T17:00:00Z",
          "costPerHourBeforeSoftStartTime": 20,
          "costPerHourAfterSoftEndTime": 30
        }
      ]
    }
  ]
}
```

**Use Case 3: Preferred Start Time on a Vehicle** To model a driver who prefers
to start after 9 AM, but can start earlier by paying a 15 dollars/hour "early
start" penalty:

```json
{
  "vehicles": [
    {
      "label": "Early Start Possible",
      "startTimeWindows": [
        {
          "softStartTime": "2025-10-15T09:00:00Z",
          "costPerHourBeforeSoftStartTime": 15
        }
      ]
    }
  ]
}
```
