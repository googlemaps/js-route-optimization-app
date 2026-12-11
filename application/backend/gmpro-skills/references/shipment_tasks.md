### Modeling Shipment Tasks

1.  Define pickups and deliveries under the `shipments` repeated field in the
    `ShipmentModel` configuration.
2.  For standard deliveries from a shared warehouse/depot, define a pickup
    request at the depot coordinates with `"duration": "0s"`, and a delivery
    request at the client location with the actual service duration (e.g.,
    `"duration": "300s"`).
3.  To restrict shipment eligibility (e.g. "Only John is certified for order
    1"), map the vehicle index identifier to the `allowedVehicleIndices`
    shipment field.

```json
{
  "shipments": [
    {
      "label": "Order 1",
      "allowedVehicleIndices": [0],
      "pickups": [
        {
          "arrivalLocation": { "latitude": 37.78, "longitude": -122.4 },
          "duration": "0s"
        }
      ],
      "deliveries": [
        {
          "arrivalLocation": { "latitude": 37.79, "longitude": -122.41 },
          "duration": "300s"
        }
      ]
    }
  ]
}
```
