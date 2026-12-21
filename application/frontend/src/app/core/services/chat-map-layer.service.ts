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

import { Injectable, OnDestroy } from '@angular/core';
import { GoogleMapsOverlay } from '@deck.gl/google-maps';
import { IconLayer, PathLayer } from '@deck.gl/layers';
import { decodePath } from 'src/app/util';
import { AgentScenario, AgentSolution } from './agent-chat.service';
import { VEHICLE_ICON_ORDER } from './base-vehicle-layer.service';
import { VISIT_REQUEST_ICON_ORDER } from './base-visit-request-layer.service';
import { MATERIAL_COLORS, MATERIAL_COLORS_SELECTED } from './map-theme.service';

type Position = [longitude: number, latitude: number];
type Color = typeof MATERIAL_COLORS.BlueGrey;

interface LatLng {
  latitude?: number;
  longitude?: number;
}

interface Waypoint {
  location?: { latLng?: LatLng };
}

interface VisitRequest {
  arrivalLocation?: LatLng;
  arrivalWaypoint?: Waypoint;
}

interface Shipment {
  label?: string;
  pickups?: VisitRequest[];
  deliveries?: VisitRequest[];
}

interface Vehicle {
  label?: string;
  travelMode?: string;
  startLocation?: LatLng;
  startWaypoint?: Waypoint;
  endLocation?: LatLng;
  endWaypoint?: Waypoint;
}

interface Visit {
  shipmentIndex?: number;
  isPickup?: boolean;
  visitRequestIndex?: number;
}

interface Route {
  vehicleIndex?: number;
  visits?: Visit[];
  routePolyline?: { points?: string };
}

export interface ChatMapMarker {
  position: Position;
  icon: string;
  tooltip: string;
}

export interface ChatMapRoute {
  path: Position[];
  color: number[];
  strokeColor: number[];
  tooltip: string;
}

export interface ChatMapData {
  visits: ChatMapMarker[];
  vehicles: ChatMapMarker[];
  routes: ChatMapRoute[];
}

const DEFAULT_COLOR = MATERIAL_COLORS.BlueGrey;

const MIN_FIT_SPAN_DEGREES = 0.01;

const TOOLTIP_STYLE = {
  backgroundColor: '#616161',
  color: '#fff',
  fontSize: '12px',
  padding: '4px 8px',
  borderRadius: '4px',
  width: 'max-content',
  maxWidth: '320px',
};

const VISIT_ICON_MAPPING = buildVisitIconMapping();
const VEHICLE_ICON_MAPPING = buildVehicleIconMapping();

/** Matches BaseVisitRequestLayer: one column of 64x44 icons. */
function buildVisitIconMapping(): Record<string, object> {
  const mapping = {};
  VISIT_REQUEST_ICON_ORDER.forEach((icon, i) => {
    mapping[icon] = { x: 0, y: 44 * i, width: 64, height: 43 };
  });
  return mapping;
}

/** Matches BaseVehicleLayer: two columns of 48x48 icons. */
function buildVehicleIconMapping(): Record<string, object> {
  const mapping = {};
  const columnLength = VEHICLE_ICON_ORDER.length / 2;
  VEHICLE_ICON_ORDER.forEach((icon, i) => {
    mapping[icon] = {
      x: 48 * Math.floor(i / columnLength),
      y: 48 * (i % columnLength),
      width: 48,
      height: 48,
    };
  });
  return mapping;
}

function toPosition(location?: LatLng, waypoint?: Waypoint): Position | null {
  const latLng = location ?? waypoint?.location?.latLng;
  if (!latLng) {
    return null;
  }
  return [latLng.longitude ?? 0, latLng.latitude ?? 0];
}

function routeColor(vehicleIndex: number): Color {
  return MATERIAL_COLORS_SELECTED[vehicleIndex % MATERIAL_COLORS_SELECTED.length];
}

function describe(kind: string, index: number, label?: string): string {
  return label ? `${kind} ${index} (${label})` : `${kind} ${index}`;
}

function visitKey(shipmentIndex: number, isPickup: boolean, visitRequestIndex: number): string {
  return `${shipmentIndex}-${isPickup ? 'pickup' : 'delivery'}-${visitRequestIndex}`;
}

/** Converts the chat scenario and solution into markers and route paths for the chat map. */
export function toChatMapData(
  scenario: AgentScenario,
  solution: AgentSolution | null
): ChatMapData {
  const model = (scenario.model ?? {}) as { shipments?: Shipment[]; vehicles?: Vehicle[] };
  const shipments = model.shipments ?? [];
  const vehicles = model.vehicles ?? [];
  const routes = (solution?.routes ?? []) as Route[];
  const skippedShipments = (solution?.skippedShipments ?? []) as { index?: number }[];

  // Index 0 and false are omitted from the JSON, hence the defaults
  const usedVehicles = new Set<number>();
  const visitVehicles = new Map<string, number>();
  routes.forEach((route) => {
    const vehicleIndex = route.vehicleIndex ?? 0;
    const visits = route.visits ?? [];
    if (visits.length > 0) {
      usedVehicles.add(vehicleIndex);
    }
    visits.forEach((visit) => {
      const key = visitKey(
        visit.shipmentIndex ?? 0,
        visit.isPickup ?? false,
        visit.visitRequestIndex ?? 0
      );
      visitVehicles.set(key, vehicleIndex);
    });
  });
  const skipped = new Set(skippedShipments.map((shipment) => shipment.index ?? 0));

  const visitMarkers: ChatMapMarker[] = [];
  shipments.forEach((shipment, shipmentIndex) => {
    const name = describe('Shipment', shipmentIndex, shipment.label);
    const visitRequests = [
      { isPickup: true, requests: shipment.pickups ?? [] },
      { isPickup: false, requests: shipment.deliveries ?? [] },
    ];
    visitRequests.forEach(({ isPickup, requests }) => {
      requests.forEach((request, visitRequestIndex) => {
        const position = toPosition(request.arrivalLocation, request.arrivalWaypoint);
        if (!position) {
          return;
        }
        const iconType = isPickup ? 'pickup' : 'dropoff';
        let tooltip = `${name} ${isPickup ? 'pickup' : 'delivery'}`;
        let icon = `${iconType}-${DEFAULT_COLOR.name}`;
        const vehicleIndex = visitVehicles.get(
          visitKey(shipmentIndex, isPickup, visitRequestIndex)
        );
        if (vehicleIndex !== undefined) {
          icon = `${iconType}-${routeColor(vehicleIndex).name}`;
          tooltip += `, ${describe('Vehicle', vehicleIndex, vehicles[vehicleIndex]?.label)}`;
        } else if (skipped.has(shipmentIndex)) {
          icon = `${iconType}-${DEFAULT_COLOR.name}-skipped`;
          tooltip += ', skipped';
        }
        visitMarkers.push({ position, icon, tooltip });
      });
    });
  });

  const vehicleMarkers: ChatMapMarker[] = [];
  vehicles.forEach((vehicle, vehicleIndex) => {
    const color = usedVehicles.has(vehicleIndex) ? routeColor(vehicleIndex) : DEFAULT_COLOR;
    const travelMode = vehicle.travelMode === 'WALKING' ? 'walking' : 'four-wheel';
    const icon = `${travelMode}-${color.name}`;
    const name = describe('Vehicle', vehicleIndex, vehicle.label);
    const start = toPosition(vehicle.startLocation, vehicle.startWaypoint);
    const end = toPosition(vehicle.endLocation, vehicle.endWaypoint);
    if (start && end && start[0] === end[0] && start[1] === end[1]) {
      vehicleMarkers.push({ position: start, icon, tooltip: `${name} start and end` });
      return;
    }
    if (start) {
      vehicleMarkers.push({ position: start, icon, tooltip: `${name} start` });
    }
    if (end) {
      vehicleMarkers.push({ position: end, icon, tooltip: `${name} end` });
    }
  });

  const routePaths: ChatMapRoute[] = [];
  routes.forEach((route) => {
    const points = route.routePolyline?.points;
    if (!points) {
      return;
    }
    const vehicleIndex = route.vehicleIndex ?? 0;
    const color = routeColor(vehicleIndex);
    routePaths.push({
      path: decodePath(points).map((latLng): Position => [latLng.lng(), latLng.lat()]),
      color: color.rgb,
      strokeColor: color.strokeRgb,
      tooltip: `Route of ${describe('Vehicle', vehicleIndex, vehicles[vehicleIndex]?.label)}`,
    });
  });

  return { visits: visitMarkers, vehicles: vehicleMarkers, routes: routePaths };
}

function getBounds(data: ChatMapData): google.maps.LatLngBounds {
  const bounds = new google.maps.LatLngBounds();
  const positions = [
    ...data.visits.map((marker) => marker.position),
    ...data.vehicles.map((marker) => marker.position),
    ...data.routes.flatMap((route) => route.path),
  ];
  positions.forEach(([lng, lat]) => bounds.extend({ lat, lng }));
  if (bounds.isEmpty()) {
    return bounds;
  }
  const center = bounds.getCenter();
  const span = bounds.toSpan();
  if (span.lat() < MIN_FIT_SPAN_DEGREES && span.lng() < MIN_FIT_SPAN_DEGREES) {
    const half = MIN_FIT_SPAN_DEGREES / 2;
    bounds.extend({ lat: center.lat() - half, lng: center.lng() - half });
    bounds.extend({ lat: center.lat() + half, lng: center.lng() + half });
  }
  return bounds;
}

/** Draws the chat scenario and solution on the chat map, independently of the main app's map layers. */
@Injectable()
export class ChatMapLayer implements OnDestroy {
  private readonly overlay = new GoogleMapsOverlay({
    getTooltip: ({ object }) => object && { text: object.tooltip, style: TOOLTIP_STYLE },
  });
  private map?: google.maps.Map;
  private data: ChatMapData = { visits: [], vehicles: [], routes: [] };

  setMap(map: google.maps.Map): void {
    this.map = map;
    this.overlay.setMap(map);
  }

  render(scenario: AgentScenario | null, solution: AgentSolution | null): void {
    const data = scenario
      ? toChatMapData(scenario, solution)
      : { visits: [], vehicles: [], routes: [] };
    this.data = data;
    this.overlay.setProps({
      layers: [
        new PathLayer({
          id: 'chat-routes-outline',
          data: data.routes,
          widthUnits: 'pixels',
          capRounded: true,
          jointRounded: true,
          getPath: (d) => d.path,
          getWidth: 6,
          getColor: (d) => d.strokeColor,
        }),
        new PathLayer({
          id: 'chat-routes',
          data: data.routes,
          widthUnits: 'pixels',
          capRounded: true,
          jointRounded: true,
          getPath: (d) => d.path,
          getWidth: 4,
          getColor: (d) => d.color,
          pickable: true,
        }),
        new IconLayer({
          id: 'chat-vehicles',
          data: data.vehicles,
          iconAtlas: './assets/images/vehicle_sprite.png',
          iconMapping: VEHICLE_ICON_MAPPING,
          getIcon: (d) => d.icon,
          getPosition: (d) => d.position,
          sizeUnits: 'meters',
          sizeMinPixels: 28,
          sizeMaxPixels: 60,
          getSize: 28,
          sizeScale: 12,
          pickable: true,
        }),
        new IconLayer({
          id: 'chat-visits',
          data: data.visits,
          iconAtlas: './assets/images/dropoff_pickup_sprite.png',
          iconMapping: VISIT_ICON_MAPPING,
          getIcon: (d) => d.icon,
          getPosition: (d) => d.position,
          getSize: 10,
          sizeScale: 1.75,
          pickable: true,
        }),
      ],
    });
  }

  /** Fits the map to everything drawn, keeping the given padding in pixels clear. */
  fitBounds(padding: google.maps.Padding): void {
    const bounds = getBounds(this.data);
    if (this.map && !bounds.isEmpty()) {
      this.map.fitBounds(bounds, padding);
    }
  }

  ngOnDestroy(): void {
    this.overlay.finalize();
  }
}
