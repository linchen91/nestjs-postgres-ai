<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import L from 'leaflet';

const props = defineProps<{
  lat: number;
  lon: number;
}>();

const el = ref<HTMLElement | null>(null);
let map: L.Map | null = null;

const positionIcon = L.divIcon({
  className: '',
  iconSize: [28, 40],
  iconAnchor: [14, 40],
  popupAnchor: [0, -40],
  tooltipAnchor: [0, -36],
  html: '<div style="margin:0;padding:0;width:28px;height:40px;line-height:0"><svg xmlns="http://www.w3.org/2000/svg" width="28" height="40" viewBox="0 0 28 40" style="display:block"><path fill="#e53935" d="M14 0C6.3 0 0 6.3 0 14c0 10.5 14 26 14 26s14-15.5 14-26C28 6.3 21.7 0 14 0z"/><circle fill="#fff" cx="14" cy="14" r="5"/></svg></div>',
});

onMounted(() => {
  const element = el.value;
  if (!element) return;

  const currentMap = L.map(element, {
    center: [48.14, 11.56],
    zoom: 6,
    scrollWheelZoom: true,
  });
  map = currentMap;

  const street = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors',
  }).addTo(currentMap);
  const satellite = L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    { attribution: '&copy; Esri, Maxar, Earthstar Geographics' },
  );
  L.control
    .layers({ Street: street, Satellite: satellite }, {}, { position: 'topright' })
    .addTo(currentMap);

  L.marker([props.lat, props.lon], { icon: positionIcon }).addTo(currentMap);

  setTimeout(() => {
    currentMap.invalidateSize();
    currentMap.fitBounds(L.latLngBounds([[props.lat, props.lon]]), {
      padding: [40, 40],
      maxZoom: 13,
    });
  }, 300);
});

onBeforeUnmount(() => {
  map?.remove();
  map = null;
});
</script>

<template>
  <div ref="el" style="height: 100%; width: 100%" />
</template>
