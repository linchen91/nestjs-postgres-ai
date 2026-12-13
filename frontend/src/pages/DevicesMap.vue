<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import L from 'leaflet';
import api from '../api';
import BaseModal from '../components/BaseModal.vue';
import { parseParams } from '../utils';
import type { Device } from '../types';

const mapEl = ref<HTMLElement | null>(null);
const devices = ref<Device[]>([]);
const liveUrl = ref('');
const showLive = ref(false);

let map: L.Map | null = null;
let markerLayer: L.LayerGroup | null = null;

const cameraIcon = L.divIcon({
  className: '',
  iconSize: [38, 38],
  iconAnchor: [19, 19],
  popupAnchor: [0, -20],
  tooltipAnchor: [0, -14],
  html: '<svg xmlns="http://www.w3.org/2000/svg" width="38" height="38" viewBox="0 0 64 64" style="display:block"><path fill="#3167ad" d="M60,10H49.656l-6.828-6.828C42.078,2.422,41.062,2,40,2H24c-1.062,0-2.078,0.422-2.828,1.172L14.344,10H4c-2.211,0-4,1.789-4,4v44c0,2.211,1.789,4,4,4h56c2.211,0,4-1.789,4-4V14C64,11.789,62.211,10,60,10z M32,50c-8.836,0-16-7.164-16-16s7.164-16,16-16s16,7.164,16,16S40.836,50,32,50z"/><circle fill="#3167ad" cx="32" cy="34" r="8"/></svg>',
});

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function openLive(device: Device): void {
  const params = parseParams(device.Params);
  const url = params?.VideoStream || '';
  if (!url) {
    alert('No Device Parameters (Params.VideoStream).');
    return;
  }
  liveUrl.value = String(url);
  showLive.value = true;
}

function renderMarkers(): void {
  const currentMap = map;
  if (!currentMap || !markerLayer) return;
  markerLayer.clearLayers();
  const points: Array<[number, number]> = [];

  for (const d of devices.value) {
    const lat = d.Lat as number;
    const lng = d.Lng as number;
    points.push([lat, lng]);
    const marker = L.marker([lat, lng], { icon: cameraIcon });

    const tooltip = document.createElement('div');
    tooltip.style.fontSize = '12px';
    tooltip.style.lineHeight = '1.2';
    tooltip.innerHTML =
      `<div><b>${escapeHtml(d.Name || d.Code)}</b></div>` +
      `<div>Type: ${escapeHtml(d.DeviceType || 'Camera')}</div>` +
      `<div>State: ${d.IsActive ? 'Online' : 'Offline'}</div>` +
      (d.Status ? `<div>Status: ${escapeHtml(d.Status)}</div>` : '');
    marker.bindTooltip(tooltip, { direction: 'top', offset: [0, -18] });

    const popup = document.createElement('div');
    popup.style.minWidth = '240px';
    popup.innerHTML =
      `<div class="fw-bold mb-1">${escapeHtml(d.Name || d.Code)}</div>` +
      `<div class="mb-1">Type: ${escapeHtml(d.DeviceType || 'Camera')}</div>` +
      `<div class="mb-1">Position: ${d.Lat}, ${d.Lng}</div>` +
      `<div class="mb-1">State: <span class="${d.IsActive ? 'text-success' : 'text-danger'}">${d.IsActive ? 'Online' : 'Offline'}</span>` +
      (d.Status ? ` <span class="ms-2 badge bg-secondary">${escapeHtml(d.Status)}</span>` : '') +
      `</div><div class="d-flex justify-content-center mt-3"><button class="btn btn-sm btn-outline-primary" type="button">▶ Live Stream</button></div>`;

    popup.querySelector('button')?.addEventListener('click', () => openLive(d));
    marker.bindPopup(popup);
    marker.addTo(markerLayer);
  }

  setTimeout(() => {
    currentMap.invalidateSize();
    if (points.length) {
      currentMap.fitBounds(L.latLngBounds(points), { padding: [40, 40] });
    }
  }, 300);
}

async function loadDevices(): Promise<void> {
  try {
    const account = localStorage.getItem('account');
    const url = account
      ? `/devices?user_account=${encodeURIComponent(account)}`
      : '/devices';
    const res = await api.get<Device[]>(url);
    devices.value = (res.data || []).filter(
      (d) =>
        typeof d.Lat === 'number' &&
        !Number.isNaN(d.Lat) &&
        typeof d.Lng === 'number' &&
        !Number.isNaN(d.Lng),
    );
    renderMarkers();
  } catch (err) {
    console.error('loadDevices error: ', err);
  }
}

onMounted(async () => {
  const element = mapEl.value;
  if (!element) return;
  map = L.map(element, {
    center: [48.1402, 11.5583],
    zoom: 12,
    scrollWheelZoom: true,
  });
  const street = L.tileLayer(
    'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    {
      attribution: '&copy; OpenStreetMap contributors',
    },
  ).addTo(map);
  const satellite = L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    { attribution: '&copy; Esri, Maxar, Earthstar Geographics' },
  );
  L.control
    .layers({ Street: street, Satellite: satellite }, {}, { position: 'topright' })
    .addTo(map);
  markerLayer = L.layerGroup().addTo(map);

  await loadDevices();
});

onBeforeUnmount(() => {
  map?.remove();
  map = null;
});
</script>

<template>
  <div class="card">
    <div ref="mapEl" class="card-body p-0" style="height: calc(100vh - 100px)" />

    <BaseModal v-model="showLive" title="Live" size="lg">
      <div class="text-center">
        <img
          v-if="liveUrl"
          :src="liveUrl"
          alt="live"
          style="max-width: 100%; max-height: 80vh; object-fit: contain"
        />
        <div v-else class="text-muted">No Live Address</div>
      </div>
    </BaseModal>
  </div>
</template>
