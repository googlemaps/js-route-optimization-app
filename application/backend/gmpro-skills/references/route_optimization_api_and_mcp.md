### Route Optimization Model Validation & Solving (MCP & REST API)

Use these guidelines to validate and solve `OptimizeToursRequest` models once
constructed.

--------------------------------------------------------------------------------

#### 1. Check MCP Availability

Before attempting to validate or solve an `OptimizeToursRequest` model:

1.  **Check MCP Availability**: Check whether the **`routeoptimization`** MCP
    tools (`optimize_tours`, `optimize_tours_long_running`, `get_operation`) are
    available. Depending on your client, they may carry a server-name prefix, or
    the server may be listed as configured with tools loaded on demand; treat
    either as installed.
2.  **No Self-Installation**: **NEVER** attempt to modify or install MCP server
    configurations on behalf of the user.
3.  **Use the MCP Server, Not the REST API**: Use the Route Optimization MCP
    server rather than calling the HTTP/REST API directly (`curl`, Python
    `requests`, `urllib`, etc.). If the MCP server is not installed, follow
    **Workflow B** below so the user can run the request themselves.
4.  **Billing Warning & Confirmation BEFORE Solving**: Solving models via the
    Google Maps Route Optimization MCP (`optimize_tours` with `DEFAULT_SOLVE`,
    or `optimize_tours_long_running`) incurs Google Maps Platform billing
    charges on the user's GCP project (`VALIDATE_ONLY` is free). **CRITICAL**:
    You **MUST warn the user about GCP billing charges and wait for their
    explicit confirmation BEFORE executing a solve call** (`DEFAULT_SOLVE` or
    `optimize_tours_long_running`). Never invoke a billable solve tool in the
    same turn as your warning unless the user has already explicitly confirmed
    billing.

--------------------------------------------------------------------------------

#### 2. Workflow A: When `routeoptimization` MCP IS Installed

If the `routeoptimization` MCP tools are available, follow this exact sequence:

1.  **Step 1: Save the Request File First**:
    -   Always save the constructed `OptimizeToursRequest` to a file **before**
        calling any MCP validation or solve tool.
2.  **Step 2: Determine GCP Project ID & Validate (`VALIDATE_ONLY` — Free)**:
    -   Calling `optimize_tours` requires `parent: "projects/<PROJECT_ID>"`.
    -   **How to find `<PROJECT_ID>`**:
        1.  Check if the user provided a GCP project ID in the prompt or
            conversation.
        2.  If not, use the project your MCP client is configured to send to the
            Route Optimization MCP server: the `x-goog-user-project` header on
            the server entry for `https://routeoptimization.googleapis.com/mcp`
            in your MCP client configuration. Use only that value and don't echo
            other settings (they may include credentials).
        3.  If a valid project ID is still not found in either place (or is a
            placeholder like `"YOUR_GCP_PROJECT_ID"`): **NEVER** search for or
            list GCP projects or accounts (for example with `gcloud` or
            account-listing tools), and do **not** call `optimize_tours` with a
            placeholder project ID. Instead, inform the user that the request
            file has been saved and **ask them for their GCP project ID** (along
            with billing confirmation if they want to solve) so you can validate
            or solve the model via the MCP server.
    -   **Once `<PROJECT_ID>` is known**: Call `optimize_tours` with
        `solvingMode: "VALIDATE_ONLY"` and `parent: "projects/<PROJECT_ID>"` to
        verify that the `OptimizeToursRequest` is valid and free of
        schema/constraint errors. If validation errors are returned, repair them
        and overwrite the saved file.
3.  **Step 3: Warn About Billing & Wait for Confirmation BEFORE Solving**:
    -   Before calling `optimize_tours` (with `DEFAULT_SOLVE`) or
        `optimize_tours_long_running`, **stop and warn the user** that solving
        the model will incur Google Maps Platform billing charges on their GCP
        project (`x-goog-user-project`).
    -   Ask the user: *"Would you like me to proceed with solving this model via
        the Route Optimization MCP server (note: this will incur GCP billing
        charges)?"*
    -   **Do NOT call the solve tool until the user confirms** (unless the user
        already explicitly confirmed billing in their prompt).
4.  **Step 4: Solve After Confirmation**: Once the user confirms (and you have
    the GCP project ID), call the appropriate tool below:

##### A. Synchronous Validation & Solving (`optimize_tours`)

Use `optimize_tours` for standard-sized problems (fleets of 1 to ~15 vehicles,
up to tens of shipments, solve timeout under 60 seconds).

*   **Input Arguments**:
    *   `parent` (`string`, required): GCP project resource path, e.g.
        `"projects/YOUR_GCP_PROJECT_ID"`. Find the project ID as described in
        Workflow A, Step 2.
    *   `model` (`object`, required): The complete `ShipmentModel` JSON object
        containing `shipments`, `vehicles`, `globalStartTime`, `globalEndTime`,
        etc.
    *   `solvingMode` (`enum`, optional):
        *   `"DEFAULT_SOLVE"`: Validates and solves the model (incurs GCP
            billing — requires prior user confirmation).
        *   `"VALIDATE_ONLY"`: Checks model validity without solving (free of
            charge).
    *   `timeout` (`string`, optional): Duration string specifying maximum solve
        time (e.g., `"30s"`).
*   **Output**:
    *   `routes` (`list`): Assigned `ShipmentRoute` objects detailing vehicle
        visits, transitions, arrival times, and breaks.
    *   `skippedShipments` (`list`): Unscheduled shipments with penalty costs
        and reasons.
    *   `metrics` (`object`): Aggregated costs, travel distances, travel
        durations, and waiting times.

##### B. Asynchronous Solving for Large Fleets (`optimize_tours_long_running` & `get_operation`)

Use `optimize_tours_long_running` (after user confirmation) for large fleets (>
15 vehicles or > 50 shipments) or high-complexity models requiring extended
solve times (> 60 seconds).

1.  Call `optimize_tours_long_running` with `parent`, `model`, and `timeout`.
2.  Wait 5–10 seconds between polls.
3.  Call `get_operation(name=operation_name)` using the `name` returned by
    `optimize_tours_long_running`.
4.  Once `done: true`, inspect `response` (or `error`).

##### C. Handling Validation Errors

*   If the MCP tool returns `INVALID_ARGUMENT` (HTTP 400), inspect the
    `FieldViolation` entries (`field` and `description`) and consult
    `references/validation_errors.md` to diagnose and repair the model.

--------------------------------------------------------------------------------

#### 3. Workflow B: When MCP Servers Are NOT Installed (MCP Setup & Self-Service REST API)

If the `routeoptimization` or Maps Experience Agent Tools (`resolve_names`) MCP
server is not installed in your environment:

1.  **Inform the User**: Let the user know which MCP server is not installed, so
    they will need to either install it or run the request themselves.
2.  **Option 1: Connect the MCP Servers**: Setup differs by MCP client (config
    location, format, and authentication), so give the user these details and
    links instead of a client-specific config:

    -   **Route Optimization MCP Server
        (`https://routeoptimization.googleapis.com/mcp`)**:

        -   **Prerequisites**: The user's Google Cloud project must be enabled
            for the Route Optimization MCP server (they can ask their Google
            representative). Without it, the server connects but lists no tools.
            The project also needs the Route Optimization API enabled, and the
            user needs the Route Optimization Editor role
            (`roles/routeoptimization.editor`).
        -   **Server**: `https://routeoptimization.googleapis.com/mcp`
            (Streamable HTTP), OAuth scope
            `https://www.googleapis.com/auth/cloud-platform`, header
            `x-goog-user-project: <PROJECT_ID>` (plus
            `Authorization: Bearer <TOKEN>` unless the MCP client attaches the
            OAuth token automatically, such as Antigravity).
        -   **Setup guides**:
            [AI agent skills and MCP](https://developers.google.com/maps/tt/route-optimization/experimental/agent-skills-mcp/make-request)
            walks through Route Optimization setup in Antigravity (partner
            sign-in required). For other clients, see Google Cloud's
            [client-specific MCP instructions](https://docs.cloud.google.com/mcp/configure-mcp-ai-application#client-specific-guidance).

    -   **Maps Experience Agent Tools MCP Server — Address Lookup (optional,
        `https://mapstools.googleapis.com/mcp`)**: Only needed when requests use
        street addresses or place names instead of user-provided coordinates or
        Place IDs.

        -   **Prerequisites**: A Google Cloud project with billing enabled and
            the **Maps Experience Agent Tools API (`mapstools.googleapis.com`)**
            enabled:

            ```bash
            gcloud services enable mapstools.googleapis.com --project=YOUR_GCP_PROJECT_ID
            ```

            When authenticating with OAuth / Application Default Credentials
            (ADC) and sending `x-goog-user-project`, the user also needs the
            Service Usage Consumer role
            (`roles/serviceusage.serviceUsageConsumer`, or a project-level
            Editor/Owner role) on that project.
        -   **Server**: `https://mapstools.googleapis.com/mcp` (Streamable
            HTTP).
        -   **Authentication**: An API key (`X-Goog-Api-Key` header) or OAuth
            with scope `https://www.googleapis.com/auth/maps-platform.mapstools`
            and header `x-goog-user-project: <PROJECT_ID>` (plus
            `Authorization: Bearer <TOKEN>` unless the MCP client attaches the
            OAuth token automatically, such as Antigravity).
        -   **Setup guides**:
            [Maps Experience Agent Tools setup instructions](https://developers.google.com/maps/ai/maps-experience-agent-tools#configure_llms_to_use_the_mcp_server)
            and Google Cloud's
            [client-specific MCP instructions](https://docs.cloud.google.com/mcp/configure-mcp-ai-application#client-specific-guidance).

    -   **Credentials (Application Default Credentials)**: Clients with built-in
        Google Application Default Credentials (ADC) support (such as
        Antigravity) can reuse the user's `gcloud` login automatically; other
        clients can pass the access token in the header `Authorization: Bearer
        $(gcloud auth application-default print-access-token)` (along with
        `x-goog-user-project: <PROJECT_ID>`). Pass both scopes when logging in
        to cover both the Route Optimization and Maps Experience Agent Tools MCP
        servers:

        ```bash
        gcloud auth application-default login \
          --scopes=https://www.googleapis.com/auth/cloud-platform,https://www.googleapis.com/auth/maps-platform.mapstools
        ```

    -   **No Google Cloud project or credentials yet?** Point the user to
        Google's
        [`google-cloud-recipe-onboarding`](https://github.com/google/skills/tree/main/skills/cloud/google-cloud-recipe-onboarding)
        and
        [`google-cloud-recipe-auth`](https://github.com/google/skills/tree/main/skills/cloud/google-cloud-recipe-auth)
        skills.

3.  **Save Request JSON**: Save the complete `OptimizeToursRequest` JSON payload
    to a file (e.g., `request.json`). Ensure the top-level JSON object contains
    `"model": { ... }` (and optionally `"solvingMode": "VALIDATE_ONLY"` or
    `"timeout": "30s"`).

4.  **Option 2: Self-Service REST API Instructions & Billing Warning**:

    *   Warn the user that calling the Route Optimization API incurs Google Maps
        Platform billing charges on their GCP project.
    *   Provide the following `curl` commands so the user can validate or solve
        the request themselves:

    **To Validate Only (`VALIDATE_ONLY`):**

    ```bash
    curl -X POST "https://routeoptimization.googleapis.com/v1/projects/YOUR_GCP_PROJECT_ID:optimizeTours" \
      -H "Authorization: Bearer $(gcloud auth print-access-token)" \
      -H "X-Goog-User-Project: YOUR_GCP_PROJECT_ID" \
      -H "Content-Type: application/json" \
      -d @request.json
    ```

    *(Note: Include `"solvingMode": "VALIDATE_ONLY"` at the top level of
    `request.json` to validate without solving, or `"solvingMode":
    "DEFAULT_SOLVE"` to solve.)*

    **To Solve and Save Response:**

    ```bash
    curl -X POST "https://routeoptimization.googleapis.com/v1/projects/YOUR_GCP_PROJECT_ID:optimizeTours" \
      -H "Authorization: Bearer $(gcloud auth print-access-token)" \
      -H "X-Goog-User-Project: YOUR_GCP_PROJECT_ID" \
      -H "Content-Type: application/json" \
      -d @request.json -o response.json
    ```

5.  **Invite Follow-up**: Invite the user to upload or paste `response.json` (or
    any validation error output) back into the chat so you can analyze the
    solution or diagnose and repair any `ValidationError` findings using
    `references/validation_errors.md`.
