### Address Geocoding & Place Resolution (MCP & REST API)

Use these guidelines when Route Optimization requests specify locations using
postal addresses, street names, or landmark names instead of explicit
latitude-longitude coordinates or Place IDs.

--------------------------------------------------------------------------------

#### 1. Check MCP Availability

Before attempting to geocode any address:

1.  **Check MCP Availability**: Check whether the **Maps Experience Agent
    Tools** MCP tool (`resolve_names`) is available. Depending on your client,
    it may carry a server-name prefix, or the server may be listed as configured
    with tools loaded on demand; treat either as installed.
2.  **No Self-Installation**: **NEVER** attempt to modify or install MCP server
    configurations on behalf of the user.
3.  **Use the MCP Server, Not the REST API**: If the Maps Experience Agent Tools
    MCP (`resolve_names`) is installed, call `resolve_names`. Otherwise, don't
    call the geocoding HTTP/REST APIs (`curl`, Python `requests`, etc.)
    yourself; follow **Section 3** below to provide installation instructions
    and self-service API alternatives to the user.

--------------------------------------------------------------------------------

#### 2. Workflow A: When `resolve_names` MCP IS Installed

If `resolve_names` on the Maps Experience Agent Tools MCP server
(`mapstools.googleapis.com`) is available:

1.  **Step 1: Normalize Addresses**:
    -   Normalize each address or landmark string into standard format for the
        country/region (street, city, state/region, postal code, country).
    -   Examples: `"1600 Amphitheatre Parkway, Mountain View, CA 94043"`,
        `"Eiffel Tower, Paris, France"`.
2.  **Step 2: Invoke `resolve_names`**:

    -   **Request Parameters**:

        -   `queries` (required, array of objects): Up to 20 queries:

            ```json
            [
              { "text": "1600 Amphitheatre Pkwy, Mountain View, CA 94043" },
              { "text": "100 Winchester Blvd, San Jose, CA 95128" }
            ]
            ```
        -   `regionCode` (optional, string): Two-letter CLDR region code (e.g.,
            `"US"`, `"FR"`, `"DE"`).
    -   **Inspect Response**:

        -   `results[i].entity.place`: Returns the resolved place resource name,
            e.g., `"places/ChIJ2eUgeAK6j4ARbn5u_nAGqWA"`.
        -   Extract the Place ID by stripping the leading `places/` prefix
            (e.g., `"ChIJ2eUgeAK6j4ARbn5u_nAGqWA"`).
        -   Check `results[i].confidence` (`"HIGH"`, `"MEDIUM"`, `"LOW"`). If a
            query fails (`failedRequests[i]`), ask the user for clarification or
            explicit coordinates.
3.  **Populate Place ID in Route Optimization JSON Model**:

    -   **For Deliveries / Pickups (`VisitRequest`)**:

        ```json
        "arrivalWaypoint": {
          "placeId": "ChIJ2eUgeAK6j4ARbn5u_nAGqWA"
        }
        ```
    -   **For Vehicle Start and End Locations (`Vehicle`)**:

        ```json
        "startWaypoint": {
          "placeId": "ChIJ2eUgeAK6j4ARbn5u_nAGqWA"
        },
        "endWaypoint": {
          "placeId": "ChIJ2eUgeAK6j4ARbn5u_nAGqWA"
        }
        ```

        *(Note: Mixed models containing both `placeId` and `location.latLng` are
        fully supported.)*

--------------------------------------------------------------------------------

#### 3. Workflow B: When `resolve_names` MCP is NOT Installed

If the Maps Experience Agent Tools (`resolve_names`) MCP tool is not installed:

1.  **Inform the User**: Tell the user:

    > *"The geocoding MCP tool (Maps Experience Agent Tools / `resolve_names`)
    > is currently not installed. Here are the instructions to install it, or
    > alternatively you can run the geocoding requests yourself via the API (or
    > provide coordinates/Place IDs directly) and upload the results."*

2.  **Option 1 (Optional): Instructions for the User to Install the Public
    Geocoding MCP**: Only needed if the user wants the agent to resolve street
    addresses or place names automatically instead of providing coordinates or
    Place IDs directly. Consult `references/route_optimization_api_and_mcp.md`
    (Section 3, Option 1) and give the user the setup instructions for the
    **Maps Experience Agent Tools MCP Server
    (`https://mapstools.googleapis.com/mcp`)**.

3.  **Option 2: Alternative — User Runs API Request Themselves & Uploads
    Results**: Provide the user with a ready-to-run `curl` command using the
    **Maps Tools Resolution API
    (`POST https://mapstools.googleapis.com/v1:resolveNames`)** so they can
    resolve up to 20 addresses in a single batch call at no charge ($0 under the
    Places API Text Search Essentials IDs-Only SKU; requires billing and
    `mapstools.googleapis.com` enabled on the project) and paste/upload the
    output (or provide `(latitude, longitude)` coordinates directly):

    ```bash
    curl -X POST "https://mapstools.googleapis.com/v1:resolveNames" \
      -H "Authorization: Bearer $(gcloud auth application-default print-access-token)" \
      -H "X-Goog-User-Project: YOUR_GCP_PROJECT_ID" \
      -H "Content-Type: application/json" \
      -d '{
        "queries": [
          { "text": "1600 Amphitheatre Pkwy, Mountain View, CA 94043" },
          { "text": "100 Winchester Blvd, San Jose, CA 95128" }
        ]
      }'
    ```

    *(Note: Authenticate with ADC using `gcloud auth application-default login
    --scopes=https://www.googleapis.com/auth/cloud-platform,https://www.googleapis.com/auth/maps-platform.mapstools`,
    or pass `-H "X-Goog-Api-Key: YOUR_API_KEY"` instead of the `Authorization`
    and `X-Goog-User-Project` headers. If the user instead prefers to call the
    Google Maps Places API `https://places.googleapis.com/v1/places:searchText`
    or Geocoding API directly, warn them that requesting fields beyond
    `places.id` incurs Google Maps Platform billing charges on their GCP
    project.)*

    Once the user provides the resolved Place IDs (`results[i].entity.place`
    with the leading `places/` prefix stripped, or `places.id`) or coordinates
    (`latitude`, `longitude`), incorporate them into the `OptimizeToursRequest`
    JSON model.
