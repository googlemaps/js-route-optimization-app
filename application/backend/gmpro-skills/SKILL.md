---
name: route-optimization-api
description: >-
  Build, geocode, and validate Google Maps Route Optimization
  (OptimizeToursRequest) models from business requirements, and diagnose/repair
  Route Optimization API validation errors (ValidationError).
metadata:
  version: "v1009559836"
  required_tools:
    - resolve_names
    - optimize_tours
    - optimize_tours_long_running
    - get_operation
---

### Route Optimization Agent Skill

This skill covers the end-to-end lifecycle for Google Maps Route Optimization:

1.  **Address Geocoding & Resolution (MCP)**: Resolving postal addresses and
    place names to Google Maps Place IDs using the Maps Experience Agent Tools
    MCP server (`resolve_names`).
2.  **Model Construction**: Translating natural-language operational
    requirements into valid `OptimizeToursRequest` JSON models.
3.  **Model Solving & Validation (MCP)**: Solving and validating models directly
    via the Route Optimization MCP server (`optimize_tours` /
    `optimize_tours_long_running`).
4.  **Validation Error Repair**: Diagnosing and fixing `ValidationError`
    responses.

--------------------------------------------------------------------------------

### Required Tools & MCP Server Integrations

This skill relies on the following tools (configured via Agent tool definitions
or MCP servers):

*   **File access**: The ability to save `OptimizeToursRequest` JSON
    specifications and generated solutions to files.

*   **MCP Server Integrations (Optional / Checked at Runtime)**:

    *   **Important Policy**: Never attempt to install or modify MCP server
        configurations yourself. Use the MCP servers rather than calling the
        Google Maps HTTP/REST APIs directly (`curl` / Python). Always check
        whether each MCP server is installed before calling it.
    *   **CRITICAL BILLING RULE (Warn BEFORE Solving)**: Before solving a model
        via `optimize_tours` / `optimize_tours_long_running` with
        `DEFAULT_SOLVE`, you **MUST first warn the user about GCP billing
        charges and wait for their confirmation BEFORE invoking the tool** (do
        not call the billable tool in the same turn as the warning unless the
        user has already explicitly confirmed billing). Note: calling
        `optimize_tours` with `solvingMode: "VALIDATE_ONLY"` is free and may be
        used to verify syntax before asking the user to confirm solving.
        Geocoding via `resolve_names` is free.
    *   **Google Maps Experience Agent Tools MCP** (`resolve_names`): If
        installed, resolves textual addresses and place names to
        `places/{place_id}`. If not installed, provide user installation
        instructions for this public MCP server (see
        `references/route_optimization_api_and_mcp.md`) or how they can call the
        Maps Tools Resolution API (`resolveNames`) or Places API to resolve the
        addresses themselves (see `references/address_geocoding.md`).
    *   **Google Maps Route Optimization MCP** (`optimize_tours`,
        `optimize_tours_long_running`, `get_operation`): If installed, validates
        and solves `OptimizeToursRequest` models. If not installed, save the
        JSON request and instruct the user how to validate or solve it
        themselves via a regular REST API call (see
        `references/route_optimization_api_and_mcp.md`).

--------------------------------------------------------------------------------

### Workflow 1: Building and Solving a Route Optimization Model

Follow these steps to construct and solve a valid `OptimizeToursRequest` JSON:

1.  **Address Geocoding & Place ID Resolution**: If the input specifies
    locations with addresses or place names instead of coordinates:

    -   Read `references/address_geocoding.md`.
    -   Check if the Maps Experience Agent Tools MCP (`resolve_names`) is
        installed.
    -   **If installed**: Call `resolve_names` to resolve addresses to Place IDs
        (`places/<place_id>`), and set `arrivalWaypoint.placeId`,
        `startWaypoint.placeId`, or `endWaypoint.placeId` in the JSON request.
    -   **If NOT installed**: Inform the user that the geocoding MCP tool is not
        installed, provide instructions to install the public Maps Experience
        Agent Tools MCP server (see
        `references/route_optimization_api_and_mcp.md`), and offer the
        alternative to run a `resolveNames` (or Places API) `curl` request
        themselves or provide coordinates, and upload the results (see
        `references/address_geocoding.md`).

2.  **Format JSON Keys (`camelCase`), Dates, Times, Durations, Enums, & 64-bit
    Integers (`int64`)**:

    -   **JSON Field Naming**: All JSON keys in `OptimizeToursRequest` and MCP
        tool payloads **MUST use `camelCase`** (e.g., `globalStartTime`,
        `arrivalWaypoint`, `loadDemands`, `maxLoad`, `routeDistanceLimit`).
    -   **Timestamps** (`globalStartTime`, `globalEndTime`, `startTime`,
        `endTime`, etc.): Express as RFC 3339 / ISO 8601 UTC strings (e.g.,
        `"2025-10-15T08:00:00Z"`).
    -   **Global Time Horizon (`globalStartTime` and `globalEndTime`)**:
        Whenever a model uses any timestamps or time windows (on vehicles,
        visits, or breaks), always set `model.globalStartTime` and
        `model.globalEndTime` (if unset, the API defaults them to
        `1970-01-01T00:00:00Z` and `1971-01-01T00:00:00Z`, causing
        `TIME_WINDOW_OUTSIDE_GLOBAL_TIME_WINDOW` validation errors). When
        `globalStartTime` and/or `globalEndTime` are missing from the prompt or
        request, infer them from the vehicles: set `globalStartTime` to the
        **earliest vehicle start time** across all vehicles and `globalEndTime`
        to the **latest vehicle end time** across all vehicles (ensuring
        `[globalStartTime, globalEndTime]` spans all vehicle, visit, and break
        time windows).
    -   **Durations** (`duration`, `minDuration`, `maxDuration`, `delay`,
        `offsetDuration`, etc.): Express as strings ending in `"s"` (e.g.,
        `"300s"`, `"1800s"`, `"0s"`).
    -   **Enums** (`solvingMode`, `searchMode`, `travelMode`, `unloadingPolicy`,
        `Objective.type`, `incompatibilityMode`, `requirementMode`,
        `Relaxation.level`): Express as `UPPER_SNAKE_CASE` enum name strings
        (e.g., `"travelMode": "DRIVING"`, `"solvingMode": "VALIDATE_ONLY"`,
        `"type": "MIN_DISTANCE"`), not numerical values.
    -   **64-bit Integers (`int64`)**: Per Google Protobuf JSON encoding and the
        MCP schema, all `int64` fields (`Load.amount`, `LoadLimit.maxLoad`,
        `LoadLimit.softMaxLoad`, `DistanceLimit.maxMeters`,
        `DistanceLimit.softMaxMeters`, etc.) **must be formatted as strings**
        (e.g., `"maxLoad": "12"`, `"amount": "3"`, `"maxMeters": "300000"`).

3.  **Define Fleet**:

    -   Configure vehicles using `references/vehicle_fleet.md`.

4.  **Define Shipments & Tasks**:

    -   Configure shipments, pickups, and deliveries using
        `references/shipment_tasks.md`.

5.  **Apply Operational Constraints (Progressive Disclosure)**: Load the
    relevant reference file for any requested constraints:

    *   Routing & Polylines (default `"populatePolylines": true`, avoid
        `useGeodesicDistances` unless requested):
        `references/routing_and_polylines.md`
    *   Time Windows (hard/soft): `references/time_windows.md`
    *   Capacity Limits: `references/capacity_limits.md`
    *   Driver Shifts / Work Limits: `references/driver_shift_limits.md`
    *   Mileage / Distance Limits: `references/mileage_limits.md`
    *   Breaks: `references/breaks.md`
    *   Task Ordering & Precedence: `references/precedence_rules.md`
    *   Zoning, Territories, & Zone Transit Penalties (hard/soft vehicle-to-zone
        assignment, adjacent-zone overflow surcharges, and cross-zone travel
        tolls): `references/zoning.md`
    *   Proximity Clustering (condensing routes, prioritizing nearby or
        walking-distance stops back-to-back on the same vehicle):
        `references/proximity_clustering.md`
    *   Site Setup / Parking Delays: `references/site_setup_delays.md`
    *   Route Optimization API & MCP Solving/Validation:
        `references/route_optimization_api_and_mcp.md`

6.  **Configure Objectives and Costs**:

    -   Define what to optimize using `references/cost_and_utility.md`.
    -   **Crucial:** Costs and objectives cannot coexist in the same model
        (`OBJECTIVE_INCOMPATIBLE_WITH_COST_IN_MODEL`).

7.  **Label the Request & Save the Model to a File**:

    -   **Request Attribution Label (`label`)**: Always set the top-level
        `label` field on `OptimizeToursRequest` (and pass it when calling
        `optimize_tours` or `optimize_tours_long_running`):
        -   If the request has no top-level `label`, set `"label": "Using skills
            (v1009559836)"`.
        -   If the request already has a top-level `label` (`<existing_label>`),
            prepend `"Using skills (v1009559836): "` so it becomes `"label": "Using
            skills (v1009559836): <existing_label>"` (do not duplicate the prefix if
            already present).
    -   Save the `OptimizeToursRequest` JSON to a file as soon as it is
        constructed, before attempting MCP validation or solving.

8.  **Validate & Solve (`references/route_optimization_api_and_mcp.md`)**:

    -   Read `references/route_optimization_api_and_mcp.md` and check if the
        `routeoptimization` MCP server is installed.
    -   **If installed**:
        1.  **Determine the GCP Project ID**: Calling `optimize_tours` requires
            `parent: "projects/<PROJECT_ID>"`.
        2.  **Validate (`VALIDATE_ONLY` — Free)**: Once you have the GCP project
            ID, call `optimize_tours` with `solvingMode: "VALIDATE_ONLY"` and
            `parent: "projects/<PROJECT_ID>"` to verify the model is valid. If
            validation errors are returned, fix them and update the saved file.
        3.  **Warn the user about GCP billing charges and wait for their
            confirmation BEFORE actually solving** (`solvingMode:
            "DEFAULT_SOLVE"` or `optimize_tours_long_running`). Do not invoke
            the billable solve tool in the same turn as the warning unless the
            user has already explicitly confirmed billing.
        4.  Once confirmed, call `optimize_tours` (or
            `optimize_tours_long_running` + `get_operation` for large fleets) to
            solve the model, and save any requested solution to a file.
    -   **If NOT installed**: Provide the user with self-service REST API
        (`curl`) instructions so they can validate or solve the saved request
        themselves (use the MCP server rather than calling the REST API
        directly).

--------------------------------------------------------------------------------

### Workflow 2: Repairing Validation Errors

When an `OptimizeToursRequest` returns validation errors from `optimize_tours`
or from a user-executed API call:

1.  **Inspect Error Details & Original Request**:

    -   Inspect the validation error response (error codes, field paths, and
        messages) and the failing `model` payload.

2.  **Diagnose & Repair**:

    -   Consult `references/validation_errors.md` for diagnostic rules (syntax
        errors, logic conflicts, or incompatible fields).
    -   Load corresponding constraint references in `references/` (e.g.
        `time_windows.md`, `capacity_limits.md`, `cost_and_utility.md`) to
        verify valid schema patterns.

3.  **Label & Save the Corrected Request**:

    -   Apply the **Request Attribution Label (`label`)** from Workflow 1, Step
        7 (`"Using skills (v1009559836)"` or `"Using skills (v1009559836):
        <existing_label>"`) and save the repaired `OptimizeToursRequest` to a
        file right away.

4.  **Verify Fix**:

    -   If the `routeoptimization` MCP is installed, determine the GCP project
        ID from the prompt or, failing that, from the `x-goog-user-project`
        header configured for the Route Optimization MCP server in your MCP
        client (see `references/route_optimization_api_and_mcp.md`; never list
        projects or accounts to search for one). If found, re-call
        `optimize_tours` with `solvingMode: "VALIDATE_ONLY"` on the repaired
        model to confirm the error is resolved (and update the saved file if
        further fixes are needed). If no GCP project ID can be found, ask the
        user for their GCP project ID if they would like you to validate the
        repaired model via MCP. Otherwise, provide the user with the updated
        request to run against the REST API.
