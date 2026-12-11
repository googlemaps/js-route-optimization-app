**STRATEGY: CONTEXT-AWARE FIXING** You must distinguish between Syntax Errors
and Semantic Failures.

**Type 1: Syntax/Format Errors**

-   **Issue:** Format violations against the Protobuf JSON / MCP schema:
    -   `snake_case` keys (`"global_start_time"` instead of
        `"globalStartTime"`).
    -   Unquoted `int64` values (`"maxLoad": 4000` instead of `"4000"`), or
        wrongly quoted `double`/`int32`/`bool` values (`"costPerKilometer":
        "1.5"` instead of `1.5`).
    -   Object or epoch timestamps (`{ "seconds": 1760515200 }`) instead of RFC
        3339 UTC strings (`"2025-10-15T08:00:00Z"`).
    -   Object or numeric durations (`{ "seconds": 1800 }` or `1800`) instead of
        `"s"`-suffixed strings (`"1800s"`).
    -   Numeric or lowercase enum values (`"travelMode": 1` or `"driving"`
        instead of `"DRIVING"`, `"solvingMode": 1` instead of `"VALIDATE_ONLY"`,
        `"type": 1` instead of `"MIN_DISTANCE"`).
-   **Fix:** Apply the data format rules in `SKILL.md` (Workflow 1, Step 2)
    and verify by calling the `optimize_tours` MCP tool (if installed) with
    `solvingMode: "VALIDATE_ONLY"`.

**Type 2: Logic & Intent Conflicts**

-   **Issue:** The validation error implies a field or value violates an API
    domain invariant (e.g., `TIME_WINDOW_INVALID_START_TIME` when `startTime >
    endTime`, `TIME_WINDOW_OUTSIDE_GLOBAL_TIME_WINDOW`, or
    `BREAK_REQUEST_LATEST_END_TIME_AFTER_GLOBAL_END_TIME` when `latestStartTime
    +   minDuration > globalEndTime`).
-   **The Trap:** Simply deleting a constraint or flipping a goal can violate
    the user's operational requirements.
-   **The Fix:** Repair the offending field while preserving the user's intent
    (e.g., fix inverted `startTime`/`endTime` bounds, infer missing
    `globalStartTime`/`globalEndTime` from vehicle shift bounds, or adjust
    `latestStartTime` so `latestStartTime + minDuration <= globalEndTime`).
    Consult the relevant file in `references/` (`time_windows.md`, `breaks.md`,
    `precedence_rules.md`, `capacity_limits.md`) for valid schema patterns.

**Type 3: Incompatible Fields**

-   **Issue:** `OBJECTIVE_INCOMPATIBLE_WITH_COST_IN_MODEL`.
-   **Fix:** Objectives and costs cannot coexist in the same model. Choose which
    one to keep based on the user's natural-language instructions and whether
    the model uses cost-only features:
    -   **Keep `objectives` and remove vehicle costs** when the model only has
        basic vehicle cost fields (`costPerKilometer`, `costPerHour`,
        `costPerTraveledHour`, `fixedCost`) with **no** cost-only features (no
        shipment `penaltyCost`, `costsPerVehicle`, soft time window costs, soft
        capacity/duration/distance limit costs, or `transitionAttributes` costs)
        and the user's natural-language prompt does not explicitly ask to keep
        custom dollar cost rates.
    -   **Remove `objectives` and use a cost-based model** when the model uses
        **cost-only features** (such as optional shipment `penaltyCost`,
        `costsPerVehicle`, soft time window costs, soft
        capacity/duration/distance limit costs, or `transitionAttributes` costs)
        or the user's natural-language prompt explicitly asks for custom dollar
        rates. If the vehicles already define explicit cost rates (e.g.,
        `costPerKilometer`, `costPerHour`), keep those existing vehicle cost
        rates and remove `objectives`; otherwise, translate `objectives` into
        vehicle cost rates using the mapping table in
        `references/cost_and_utility.md`.
-   **Issue:** `REQUEST_OPTIONS_POPULATE_POLYLINES_AND_GEODESIC_DISTANCE` or
    `REQUEST_OPTIONS_TRAFFIC_OR_TRAVEL_MODE_AND_GEODESIC_DISTANCE`.
-   **Fix:** Remove `useGeodesicDistances` and `geodesicMetersPerSecond` and
    keep `populatePolylines: true` (unless straight-line distances were
    explicitly requested; see `references/routing_and_polylines.md`).

--------------------------------------------------------------------------------

### Route Optimization MCP & REST API Error Handling

When calling `optimize_tours` via the MCP server or inspecting user-returned
REST API responses (see `references/route_optimization_api_and_mcp.md`), errors
are returned with standard gRPC / HTTP error formats:

1.  **Extract Error Details**:

    -   `error.code`: Usually `INVALID_ARGUMENT` (code 3 / HTTP 400).
    -   `error.message`: Detailed explanation of the failure.
    -   `error.details`: Contains `google.rpc.BadRequest.FieldViolation` entries
        with:
        -   `field`: The field path that caused the violation (e.g.,
            `model.vehicles[0].breakRule`).
        -   `description`: The specific constraint rule violated.

2.  **Iterative Repair Workflow**:

    -   Locate the offending field using `field` path.
    -   Apply the appropriate strategy above (Type 1, 2, or 3).
    -   If `routeoptimization` MCP is installed, re-call `optimize_tours` to
        verify the fix. Otherwise, save the repaired JSON to a file and instruct
        the user to re-run their REST API request.
