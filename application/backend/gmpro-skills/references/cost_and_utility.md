### Modeling Costs, Utility, & Optimization Objectives

1.  Understand the optimization objective. Are we minimizing cost, or maximizing
    utility (e.g. "complete as many visits as possible")?
2.  **Incompatibility Rule & Defaults
    (`OBJECTIVE_INCOMPATIBLE_WITH_COST_IN_MODEL`)**:
    *   Costs and `objectives` cannot coexist in the same model.
    *   If the model requires any cost field (explicit vehicle rates,
        `costsPerVehicle`, optional shipment `penaltyCost`, soft time window
        penalties, soft duration/distance/capacity limit penalties, or
        `transitionAttributes` costs), **omit `objectives`** and express any
        high-level optimization goals as vehicle costs (see **Translating
        `Objective` to Vehicle Costs** below).
    *   **Defaults**: If the user does not specify any `objectives` or costs
        (including `penaltyCost`), add one `MIN_DISTANCE` objective with
        `weight: 1.0`. If the model only specifies `penaltyCost` and no other
        costs or objectives, omit `objectives` and set `costPerHour: 1` on all
        vehicles.
3.  **Shipment Priorities & Mandatory vs. Optional (`Shipment.penaltyCost`)**:
    *   **Mandatory ("must-deliver")**: Omit `penaltyCost` (leave unset) on the
        `Shipment`; unset `penaltyCost` is treated as an infinite penalty, so
        performing the shipment takes strict priority over any shipment with a
        specified `penaltyCost` as well as any route costs (e.g., using more
        vehicles, extra driving, or exceeding soft limits).
    *   **Optional & Priority Tiers**: Set a finite `penaltyCost` on the
        `Shipment`, using larger values for higher-priority tiers; the solver
        uses `penaltyCost` to decide the trade-off between not performing the
        shipment and any extra costs that performing it incurs (e.g., extra
        vehicles, more time or distance, or going over soft limits).

--------------------------------------------------------------------------------

**Message: `Objective` (How to set goals)** High-level optimization goals
(repeated field; only valid when no cost fields are set in the model):

-   **Fields:**
    -   `type`: (Enum, REQUIRED) The type of objective to use.
    -   `weight`: (double, optional) The importance of this objective relative
        to others. Defaults to 1.0.
-   **Enum `Type` Values:**
    -   `MIN_DISTANCE`: To minimize the total distance traveled by all vehicles.
    -   `MIN_WORKING_TIME`: To minimize total time (travel + waiting + service).
    -   `MIN_TRAVEL_TIME`: To minimize only the time spent traveling.
    -   `MIN_NUM_VEHICLES`: To minimize the number of vehicles used.
-   **Correct Syntax Example:** If a user wants to "minimize total time", this
    is the correct JSON block to add inside the `model`:

    ```json
    "objectives": [
      { "type": "MIN_WORKING_TIME" }
    ]
    ```

-   **Multi-Objective Example:** To strongly prioritize minimizing vehicles, but
    also consider distance:

    ```json
    "objectives": [
      { "type": "MIN_NUM_VEHICLES", "weight": 10.0 },
      { "type": "MIN_DISTANCE", "weight": 1.0 }
    ]
    ```

**Translating `Objective` to Vehicle Costs:** **Only if you need to** convert a
set of `objectives` into explicit vehicle costs (because the model also requires
cost fields that cannot coexist with `objectives`, or the user explicitly asks
for the underlying cost rates — do **not** convert when `objectives` can be used
on their own), replace `objectives` with vehicle costs (scaled relative to other
costs in the model as needed) using either method below:

1.  **Via the Route Optimization MCP (`solvingMode:
    "TRANSFORM_AND_RETURN_REQUEST"`, Experimental — Free)**:
    -   If the `routeoptimization` MCP server is installed and a GCP project ID
        is available (from the prompt or the `x-goog-user-project` header in
        your MCP client configuration; see
        `references/route_optimization_api_and_mcp.md`), you can call
        `optimize_tours` with `solvingMode: "TRANSFORM_AND_RETURN_REQUEST"` (no
        billing charges; no user confirmation needed) on a **costless** model
        containing `vehicles` and `objectives` (before adding other cost fields
        like `penaltyCost` or soft-limit penalties).
    -   The response's `processedRequest.model.vehicles` will be populated with
        the exact vehicle cost fields (`costPerKilometer`, `costPerHour`,
        `costPerTraveledHour`, `fixedCost`) for those `objectives`. Use those
        vehicle costs in your model and **omit `objectives`**.
2.  **Fallback Mapping Table (when MCP is unavailable)**:
    -   `DEFAULT` objective: Baseline, used for all. The following "swap"
        reasoning is used to set the values:
        -   we're willing to trade 1 hour of travel for 300 less km:
            `costPerKilometer` = (`costPerHour` + `costPerTraveledHour`) / 300
        -   `costPerHour` = `costPerTraveledHour`
        -   typical vehicle costs:
            *   `costPerKilometer`: 0.2
            *   `costPerHour`: 30
            *   `costPerTraveledHour`: 30
            *   `fixedCost`: 0
    -   `MIN_DISTANCE`: **add to the baseline** `costPerKilometer`: 2
        (multiplied by `weight`, default 1.0)
    -   `MIN_WORKING_TIME`: **add to the baseline** `costPerHour`: 300
        (multiplied by `weight`, default 1.0)
    -   `MIN_TRAVEL_TIME`: **add to the baseline** `costPerTraveledHour`: 300
        (multiplied by `weight`, default 1.0)
    -   `MIN_NUM_VEHICLES`: **add to the baseline** `fixedCost`: 180 (multiplied
        by `weight`, default 1.0)
