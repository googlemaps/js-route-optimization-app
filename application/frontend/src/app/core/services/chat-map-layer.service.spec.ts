/*
Copyright 2026 Google LLC

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    https://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
*/

import { toChatMapData } from './chat-map-layer.service';

describe('toChatMapData', () => {
  const location = (
    latitude: number,
    longitude: number
  ): { latitude: number; longitude: number } => ({ latitude, longitude });
  const scenario = {
    model: {
      vehicles: [
        {
          label: 'Van A',
          startLocation: location(37.78, -122.42),
          endLocation: location(37.78, -122.42),
        },
        {
          travelMode: 'WALKING',
          startWaypoint: { location: { latLng: location(37.73, -122.39) } },
          endLocation: location(37.75, -122.4),
        },
        {},
      ],
      shipments: [
        {
          label: 'Ferry',
          pickups: [{ arrivalLocation: location(37.79, -122.39) }],
          deliveries: [{ arrivalWaypoint: { location: { latLng: location(37.81, -122.41) } } }],
        },
        { pickups: [{ arrivalLocation: location(37.76, -122.41) }] },
        {
          deliveries: [
            { arrivalLocation: location(37.75, -122.44) },
            { arrivalWaypoint: { placeId: 'abc' } },
          ],
        },
      ],
    },
  };

  it('should draw the scenario in the default color before it is solved', () => {
    const data = toChatMapData(scenario, null);

    expect(data.visits).toEqual([
      {
        position: [-122.39, 37.79],
        icon: 'pickup-blue-grey',
        tooltip: 'Shipment 0 (Ferry) pickup',
      },
      {
        position: [-122.41, 37.81],
        icon: 'dropoff-blue-grey',
        tooltip: 'Shipment 0 (Ferry) delivery',
      },
      { position: [-122.41, 37.76], icon: 'pickup-blue-grey', tooltip: 'Shipment 1 pickup' },
      { position: [-122.44, 37.75], icon: 'dropoff-blue-grey', tooltip: 'Shipment 2 delivery' },
    ]);
    expect(data.vehicles).toEqual([
      {
        position: [-122.42, 37.78],
        icon: 'four-wheel-blue-grey',
        tooltip: 'Vehicle 0 (Van A) start and end',
      },
      { position: [-122.39, 37.73], icon: 'walking-blue-grey', tooltip: 'Vehicle 1 start' },
      { position: [-122.4, 37.75], icon: 'walking-blue-grey', tooltip: 'Vehicle 1 end' },
    ]);
    expect(data.routes).toEqual([]);
  });

  it('should color routes and visits by vehicle and mark skipped shipments', () => {
    const decodePath = spyOn(google.maps.geometry.encoding, 'decodePath').and.returnValue([
      new google.maps.LatLng(37.78, -122.42),
      new google.maps.LatLng(37.73, -122.39),
    ]);
    // Index 0 and false are omitted from JSON responses
    const solution = {
      routes: [
        { routePolyline: { points: 'encoded' } },
        {
          vehicleIndex: 1,
          visits: [{ isPickup: true }, {}, { shipmentIndex: 1, isPickup: true }],
          routePolyline: { points: 'encoded' },
        },
        { vehicleIndex: 2 },
      ],
      skippedShipments: [{ index: 2 }],
    };

    const data = toChatMapData(scenario, solution);

    expect(data.visits.map(({ icon, tooltip }) => ({ icon, tooltip }))).toEqual([
      { icon: 'pickup-blue', tooltip: 'Shipment 0 (Ferry) pickup, Vehicle 1' },
      { icon: 'dropoff-blue', tooltip: 'Shipment 0 (Ferry) delivery, Vehicle 1' },
      { icon: 'pickup-blue', tooltip: 'Shipment 1 pickup, Vehicle 1' },
      { icon: 'dropoff-blue-grey-skipped', tooltip: 'Shipment 2 delivery, skipped' },
    ]);
    expect(data.vehicles.map(({ icon }) => icon)).toEqual([
      'four-wheel-blue-grey',
      'walking-blue',
      'walking-blue',
    ]);
    expect(decodePath).toHaveBeenCalledTimes(2);
    expect(data.routes).toEqual([
      {
        path: [
          [-122.42, 37.78],
          [-122.39, 37.73],
        ],
        color: [211, 47, 47],
        strokeColor: [183, 28, 28],
        tooltip: 'Route of Vehicle 0 (Van A)',
      },
      {
        path: [
          [-122.42, 37.78],
          [-122.39, 37.73],
        ],
        color: [25, 118, 210],
        strokeColor: [13, 71, 161],
        tooltip: 'Route of Vehicle 1',
      },
    ]);
  });
});
