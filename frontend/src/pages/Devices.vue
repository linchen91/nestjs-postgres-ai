<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import api, { errorDetail } from '../api';
import BaseModal from '../components/BaseModal.vue';
import { parseParams } from '../utils';
import type { Device } from '../types';

const devices = ref<Device[]>([]);
const error = ref('');

const videoUrl = ref('');
const showLive = ref(false);

const mapUrl = ref('');
const showMap = ref(false);

const showTraffic = ref(false);
const trafficImg = ref('');
const trafficCount = ref(0);
const trafficLoading = ref(false);
const trafficErr = ref('');

interface DeviceForm {
  Id: number | null;
  Code: string;
  Name: string;
  DeviceType: string;
  Params: string;
  Lat: string;
  Lng: string;
  IsActive: boolean;
  Status: string;
}

const form = reactive<DeviceForm>({
  Id: null,
  Code: '',
  Name: '',
  DeviceType: 'camera',
  Params: '',
  Lat: '',
  Lng: '',
  IsActive: true,
  Status: 'active',
});

function resetForm(): void {
  form.Id = null;
  form.Code = '';
  form.Name = '';
  form.DeviceType = 'camera';
  form.Params = '';
  form.Lat = '';
  form.Lng = '';
  form.IsActive = true;
  form.Status = 'active';
}

async function loadDevices(): Promise<void> {
  const account = localStorage.getItem('account');
  const url = account
    ? `/devices?user_account=${encodeURIComponent(account)}`
    : '/devices';
  const res = await api.get<Device[]>(url);
  devices.value = res.data;
}

function normalizeParamsForSend(val: unknown): string {
  if (val == null) return '';
  if (typeof val === 'string') return val;
  try {
    return JSON.stringify(val);
  } catch {
    return String(val);
  }
}

async function handleSubmit(): Promise<void> {
  error.value = '';
  const data: Record<string, unknown> = {
    ...form,
    Params: normalizeParamsForSend(form.Params),
  };

  if (data.Lat !== '' && data.Lat !== null) data.Lat = parseFloat(String(data.Lat));
  if (data.Lng !== '' && data.Lng !== null) data.Lng = parseFloat(String(data.Lng));

  if (!data.Code || !data.Name) {
    alert('Please enter Code and Name');
    return;
  }

  try {
    if (form.Id) {
      await api.put(`/devices/${form.Id}`, data);
    } else {
      await api.post('/devices', data);
    }
    resetForm();
    await loadDevices();
  } catch (err) {
    error.value = errorDetail(err, 'Operation failed');
  }
}

function handleEdit(device: Device): void {
  form.Id = device.Id;
  form.Code = device.Code ?? '';
  form.Name = device.Name ?? '';
  form.DeviceType = device.DeviceType || 'camera';
  form.Params = device.Params || '';
  form.Lat = device.Lat != null ? String(device.Lat) : '';
  form.Lng = device.Lng != null ? String(device.Lng) : '';
  form.IsActive = !!device.IsActive;
  form.Status = device.Status || 'active';
}

async function handleDelete(id: number): Promise<void> {
  if (!window.confirm('Are you sure to delete the device?')) return;
  error.value = '';
  try {
    await api.delete(`/devices/${id}`);
    await loadDevices();
  } catch (err) {
    error.value = errorDetail(err, 'Delete failed');
  }
}

function openLive(device: Device): void {
  const params = parseParams(device.Params);
  const url = params?.VideoStream;
  if (!url) {
    alert('No video stream URL found for this device');
    return;
  }
  videoUrl.value = String(url);
  showLive.value = true;
}

function openMap(device: Device): void {
  mapUrl.value = `https://www.google.de/maps?q=${device.Lat},${device.Lng}&output=embed`;
  showMap.value = true;
}

async function openTraffic(device: Device): Promise<void> {
  trafficImg.value = '';
  trafficErr.value = '';
  trafficCount.value = 0;

  const params = parseParams(device.Params);
  const url = params?.VideoStream;
  if (!url) {
    alert('No video stream URL found for this device');
    return;
  }

  showTraffic.value = true;
  trafficLoading.value = true;
  try {
    const res = await api.post<{ image_base64?: string; vehicles?: number }>(
      '/ai/traffic/cars',
      { url },
    );
    trafficImg.value = res.data?.image_base64 || '';
    trafficCount.value = res.data?.vehicles ?? 0;
  } catch (err) {
    trafficErr.value = errorDetail(err, 'Failed to analyze traffic');
  } finally {
    trafficLoading.value = false;
  }
}

onMounted(async () => {
  try {
    await loadDevices();
  } catch (err) {
    error.value = errorDetail(err, 'Load failed');
  }
});
</script>

<template>
  <div class="container-fluid mt-4">
    <div class="card p-3 mb-4">
      <h4>{{ form.Id ? 'Edit Device' : 'Add Device' }}</h4>
      <div v-if="error" class="alert alert-danger py-2 mt-2">{{ error }}</div>
      <div class="row g-3">
        <div class="col-md-3">
          <label class="form-label">Code</label>
          <input v-model="form.Code" class="form-control" />
        </div>
        <div class="col-md-3">
          <label class="form-label">Device Name</label>
          <input v-model="form.Name" class="form-control" />
        </div>
        <div class="col-md-3">
          <label class="form-label">Device Type</label>
          <input v-model="form.DeviceType" class="form-control" />
        </div>
        <div class="col-md-3">
          <label class="form-label">Status</label>
          <input v-model="form.Status" class="form-control" />
        </div>
        <div class="col-md-12">
          <label class="form-label">Parameters</label>
          <textarea v-model="form.Params" class="form-control" rows="2" />
        </div>
        <div class="col-md-3">
          <label class="form-label">Lat</label>
          <input v-model="form.Lat" class="form-control" />
        </div>
        <div class="col-md-3">
          <label class="form-label">Lng</label>
          <input v-model="form.Lng" class="form-control" />
        </div>
        <div class="col-md-3">
          <label class="form-label">Active</label>
          <select v-model="form.IsActive" class="form-select">
            <option :value="true">Yes</option>
            <option :value="false">No</option>
          </select>
        </div>
      </div>
      <div class="mt-3">
        <button class="btn btn-primary" @click="handleSubmit">
          {{ form.Id ? 'Update Device' : 'Add Device' }}
        </button>
      </div>
    </div>

    <table class="table table-bordered">
      <thead class="table-light">
        <tr>
          <th>Code</th>
          <th>Name</th>
          <th>Type</th>
          <th>Active</th>
          <th>Status</th>
          <th>Live Stream</th>
          <th>View Map</th>
          <th>Traffic Analysis</th>
          <th>Operate</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="d in devices" :key="d.Id">
          <td>{{ d.Code }}</td>
          <td>{{ d.Name }}</td>
          <td>{{ d.DeviceType }}</td>
          <td>{{ d.IsActive ? 'Yes' : 'No' }}</td>
          <td>{{ d.Status }}</td>
          <td>
            <button class="btn btn-sm btn-outline-primary" @click="openLive(d)">Live Stream</button>
          </td>
          <td>
            <button class="btn btn-sm btn-outline-success" @click="openMap(d)">View Map</button>
          </td>
          <td>
            <button class="btn btn-sm btn-outline-warning" @click="openTraffic(d)">View Traffic</button>
          </td>
          <td>
            <button class="btn btn-sm btn-secondary me-2" @click="handleEdit(d)">Edit</button>
            <button class="btn btn-sm btn-danger" @click="handleDelete(d.Id)">Delete</button>
          </td>
        </tr>
      </tbody>
    </table>

    <BaseModal v-model="showLive" title="Live Stream" size="lg">
      <div class="text-center">
        <video
          v-if="videoUrl"
          :src="videoUrl"
          autoplay
          controls
          style="max-width: 100%; max-height: 80vh"
        />
      </div>
    </BaseModal>

    <BaseModal v-model="showMap" title="Map" size="lg" body-class="p-0">
      <iframe
        v-if="mapUrl"
        :src="mapUrl"
        style="width: 100%; height: 70vh; border: 0"
        allowfullscreen
        loading="lazy"
        referrerpolicy="no-referrer-when-downgrade"
        title="map"
      />
    </BaseModal>

    <BaseModal v-model="showTraffic" title="Traffic Analysis" size="xl">
      <div class="text-center">
        <div v-if="trafficLoading">Loading traffic analysis...</div>
        <div v-if="trafficErr" class="text-danger">{{ trafficErr }}</div>
        <div class="d-flex align-items-center justify-content-center gap-3 mb-3">
          <span>Detected Vehicles: {{ trafficCount }}</span>
        </div>
        <div v-if="!trafficLoading && !trafficErr && trafficImg">
          <img :src="trafficImg" alt="Traffic Analysis" style="max-width: 100%; max-height: 80vh" />
        </div>
      </div>
    </BaseModal>
  </div>
</template>
