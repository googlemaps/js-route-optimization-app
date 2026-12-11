### Modeling Capacities & Load Limits

1.  Model weight, volume, or pallet requirements by mapping keys under a
    vehicle's `loadLimits` and a shipment's `loadDemands`.
2.  Define vehicle capacities using `LoadLimit` and shipment load demands using
    `Load`.
3.  To count total pickups performed on a route (e.g., maximum of 3 pickups),
    apply a load demand of 1 on specific pickup `VisitRequest`s without setting
    demands on shipments. See below for details.

--------------------------------------------------------------------------------

**Loads** Vehicle and shipment loads are modeled using string keys to identify
load types (e.g. "weight", "volume", "pallets"). For each type, a vehicle can
have load limits, and a shipment can have load demands.

**Message: `LoadLimit`** This message is used in `Vehicle.loadLimits` to specify
capacity constraints for a vehicle. `Vehicle.loadLimits` is a map where keys are
load types and values are `LoadLimit` messages. If a load type is not present in
`Vehicle.loadLimits`, it means there is no limit for that load type (infinite
capacity).

-   `maxLoad`: (string / `int64` as string in JSON, optional) The maximum load
    amount the vehicle can carry for this load type at any point in time (e.g.,
    `"maxLoad": "12"`).

**Message: `Load`** This message specifies an amount for a load type. It can be
used in `Shipment.loadDemands` and/or `Shipment.VisitRequest.loadDemands`. If a
visit is a pickup, performing it *increases* the vehicle's load by `amount`. If
a visit is a delivery, performing it *decreases* the vehicle's load by `amount`.

-   `amount`: (string / `int64` as string in JSON, REQUIRED) The load demand
    amount. Must be >= 0 (e.g., `"amount": "3"`).

**`Shipment.loadDemands` vs `VisitRequest.loadDemands`** Load demands can be
specified at the `Shipment` level or the `VisitRequest` level. If specified at
both levels for the same key, they are summed for the purpose of calculating the
load change at the visit.

-   `Shipment.loadDemands`: If `Shipment.loadDemands[key] = { "amount": "A" }`,
    it implies that load `key` increases by `A` when *any* pickup for this
    shipment is visited, and decreases by `A` when *any* delivery is visited.
    This is the standard way to model vehicle capacity for items that are loaded
    and unloaded (e.g., weight, volume).
-   `VisitRequest.loadDemands`: If `VisitRequest.loadDemands[key] = { "amount":
    "B" }`, this amount applies *only* to this specific visit request. If the
    visit is a pickup, load `key` increases by `B`; if it's a delivery, load
    `key` decreases by `B`. This demand is added to any demand inherited from
    `Shipment.loadDemands`. By setting demands only on pickups, or only on
    deliveries, or setting different amounts on pickups vs deliveries for the
    same shipment, one can model more complex scenarios.

**Example 1: Weight limit (using `Shipment.loadDemands`)** A truck cannot carry
more than 12 tons. The model includes 5 shipments with weights between 3 and 4
tons. Visiting a pickup adds weight, visiting a delivery removes it.

```json
{
  "model": {
    "vehicles": [
      {
        "label": "Truck 1",
        "loadLimits": {
          "weight_tons": {
            "maxLoad": "12"
          }
        }
      }
    ],
    "shipments": [
      {
        "label": "Shipment 1",
        "loadDemands": { "weight_tons": { "amount": "3" } }
      },
      {
        "label": "Shipment 2",
        "loadDemands": { "weight_tons": { "amount": "3" } }
      },
      {
        "label": "Shipment 3",
        "loadDemands": { "weight_tons": { "amount": "4" } }
      },
      {
        "label": "Shipment 4",
        "loadDemands": { "weight_tons": { "amount": "3" } }
      },
      {
        "label": "Shipment 5",
        "loadDemands": { "weight_tons": { "amount": "3" } }
      }
    ]
  }
}
```

**Example 2: Pallet limit (using `Shipment.loadDemands`)** A truck cannot carry
more than 34 pallets. The model includes 3 shipments with 15 to 20 pallets each.

```json
{
  "model": {
    "vehicles": [
      {
        "label": "Truck 2",
        "loadLimits": {
          "pallets": {
            "maxLoad": "34"
          }
        }
      }
    ],
    "shipments": [
      {
        "label": "Shipment A",
        "loadDemands": { "pallets": { "amount": "15" } }
      },
      {
        "label": "Shipment B",
        "loadDemands": { "pallets": { "amount": "18" } }
      },
      {
        "label": "Shipment C",
        "loadDemands": { "pallets": { "amount": "20" } }
      }
    ]
  }
}
```

**Example 3: Limit the number of pickups (using `VisitRequest.loadDemands`)** A
driver cannot perform more than 3 pickups in their entire route. This can be
coded by adding a load demand of `"1"` for the type "pickup_count" to each
*pickup* `VisitRequest`, and setting a `maxLoad` of `"3"` for "pickup_count" on
the vehicle. Because no demand is specified for "pickup_count" in
`Shipment.loadDemands` or in delivery `VisitRequest`s, the load only increases
at pickups and never decreases, effectively counting pickups.

```json
{
  "model": {
    "vehicles": [
      {
        "label": "Driver 1",
        "loadLimits": {
          "pickup_count": {
            "maxLoad": "3"
          }
        }
      }
    ],
    "shipments": [
      {
        "label": "Order 1",
        "pickups": [
          {
            "loadDemands": { "pickup_count": { "amount": "1" } }
          }
        ],
        "deliveries": [{}]
      },
      {
        "label": "Order 2",
        "pickups": [
          {
            "loadDemands": { "pickup_count": { "amount": "1" } }
          }
        ],
        "deliveries": [{}]
      },
      {
        "label": "Order 3",
        "pickups": [
          {
            "loadDemands": { "pickup_count": { "amount": "1" } }
          }
        ],
        "deliveries": [{}]
      },
      {
        "label": "Order 4",
        "pickups": [
          {
            "loadDemands": { "pickup_count": { "amount": "1" } }
          }
        ],
        "deliveries": [{}]
      }
    ]
  }
}
```
