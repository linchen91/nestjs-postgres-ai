<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import {
  Chart as ChartJS,
  ArcElement,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
  type ChartOptions,
} from 'chart.js';
import { Pie, Bar } from 'vue-chartjs';
import api, { errorDetail } from '../api';
import AISummary from '../components/AISummary.vue';
import { formatDate } from '../utils';
import type { Device, Role, User } from '../types';

ChartJS.register(ArcElement, CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

const users = ref<User[]>([]);
const roles = ref<Role[]>([]);
const devices = ref<Device[]>([]);
const error = ref('');

const stats = computed(() => {
  const deviceCounts = devices.value.length;
  const activeCount = devices.value.filter(
    (d) => (d.Status || '').toLowerCase() === 'active',
  ).length;
  const errorCount = devices.value.filter(
    (d) => (d.Status || '').toLowerCase() === 'error',
  ).length;
  const offlineCount = devices.value.filter(
    (d) => (d.Status || '').toLowerCase() === 'offline',
  ).length;

  const recUpdDevices = [...devices.value]
    .sort(
      (a, b) =>
        new Date(b.UpdatedDate ?? 0).getTime() -
        new Date(a.UpdatedDate ?? 0).getTime(),
    )
    .slice(0, 5)
    .map((d) => ({
      Name: d.Name || '_',
      Status: d.Status || (d.IsActive ? 'active' : 'offline'),
      UpdatedDate: d.UpdatedDate || '_',
    }));

  return { deviceCounts, activeCount, errorCount, offlineCount, RecUpdDevices: recUpdDevices };
});

const deviceStates = computed(() => {
  const counts = new Map<string, number>();
  for (const device of devices.value) {
    const key = device.Status || 'unknown';
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return Array.from(counts, ([label, value]) => ({ label, value }));
});

const roleDeviceStates = computed(() =>
  roles.value.map((r) => ({
    label: r.Name || `Role #${r.Id}`,
    value: (r.Devices || []).length,
  })),
);

const recentDevices = computed(() => {
  const seen = new Set<number>();
  return [...devices.value]
    .filter((d) => {
      if (seen.has(d.Id)) return false;
      seen.add(d.Id);
      return true;
    })
    .sort(
      (a, b) =>
        new Date(b.UpdatedDate ?? 0).getTime() -
        new Date(a.UpdatedDate ?? 0).getTime(),
    )
    .slice(0, 5);
});

function colorForStatus(status?: string | null): string {
  const s = (status || '').toString().toLowerCase();
  if (s === 'active') return '#28a745';
  if (s === 'offline') return '#6c757d';
  if (s === 'error') return '#dc3545';
  return '#ffc107';
}

function statusBadgeClass(status?: string | null): string {
  const s = (status || '').toString().toLowerCase();
  if (s === 'active' || s === 'enable') return 'badge bg-success';
  if (s === 'offline') return 'badge bg-secondary';
  if (s === 'error') return 'badge bg-danger';
  return 'badge bg-warning text-dark';
}

function statusLabel(device: Device): string {
  return device.Status || (device.IsActive ? 'active' : 'offline');
}

const pieData = computed(() => ({
  labels: deviceStates.value.map((it) => it.label),
  datasets: [
    {
      data: deviceStates.value.map((it) => it.value),
      backgroundColor: deviceStates.value.map((it) => colorForStatus(it.label)),
      borderWidth: 1,
    },
  ],
}));

const pieOptions: ChartOptions<'pie'> = {
  maintainAspectRatio: false,
  responsive: true,
  plugins: { legend: { position: 'bottom' } },
};

const barData = computed(() => ({
  labels: roleDeviceStates.value.map((it) => it.label),
  datasets: [
    {
      label: 'Devices Number',
      data: roleDeviceStates.value.map((it) => it.value),
      backgroundColor: '#0d6efd',
    },
  ],
}));

const barOptions: ChartOptions<'bar'> = {
  maintainAspectRatio: false,
  responsive: true,
  plugins: { legend: { display: false } },
  scales: { y: { type: 'linear', beginAtZero: true, ticks: { precision: 0 } } },
};

onMounted(async () => {
  try {
    const [u, r, d] = await Promise.all([
      api.get<User[]>('/users'),
      api.get<Role[]>('/roles'),
      api.get<Device[]>('/devices'),
    ]);
    users.value = Array.isArray(u.data) ? u.data : [];
    roles.value = Array.isArray(r.data) ? r.data : [];
    devices.value = Array.isArray(d.data) ? d.data : [];
  } catch (err) {
    error.value = errorDetail(err, 'Load Failed');
  }
});
</script>

<template>
  <div class="container">
    <div v-if="error" class="alert alert-danger">{{ error }}</div>

    <div class="row mb-4 mt-3">
      <div class="col-md-3 mb-3">
        <div class="card bg-primary p-3 text-center text-white">
          <h5>AI Summary</h5>
          <div class="fs-6"><AISummary :stats="stats" /></div>
        </div>
      </div>
      <div class="col-md-3 mb-3">
        <div class="card bg-primary p-3 text-center text-white">
          <h5>Total Users</h5>
          <div class="fs-2 fw-bold">{{ users.length }}</div>
        </div>
      </div>
      <div class="col-md-3 mb-3">
        <div class="card bg-success p-3 text-center text-white">
          <h5>Total Roles</h5>
          <div class="fs-2 fw-bold">{{ roles.length }}</div>
        </div>
      </div>
      <div class="col-md-3 mb-3">
        <div class="card bg-warning p-3 text-center text-white">
          <h5>Total Devices</h5>
          <div class="fs-2 fw-bold">{{ devices.length }}</div>
        </div>
      </div>
    </div>

    <div class="row mb-4">
      <div class="col-md-6">
        <div class="card p-3 h-100">
          <h5 class="mb-3">Device States</h5>
          <div v-if="deviceStates.length > 0" style="height: 250px">
            <Pie :data="pieData" :options="pieOptions" />
          </div>
          <div v-else class="text-muted">No Data</div>
        </div>
      </div>
      <div class="col-md-6">
        <div class="card p-3 h-100">
          <h5 class="mb-3">Devices per Role</h5>
          <div v-if="roleDeviceStates.length > 0" style="height: 250px">
            <Bar :data="barData" :options="barOptions" />
          </div>
          <div v-else class="text-muted">No Data</div>
        </div>
      </div>
    </div>

    <div class="card p-3">
      <h5>Recent Devices</h5>
      <table class="table table-bordered mt-2">
        <thead class="table-light">
          <tr>
            <th>Name</th>
            <th>Status</th>
            <th>Updated Time</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(d, idx) in recentDevices" :key="d.Id || idx">
            <td>{{ d.Name || '_' }}</td>
            <td><span :class="statusBadgeClass(statusLabel(d))">{{ statusLabel(d) }}</span></td>
            <td>{{ formatDate(d.UpdatedDate) }}</td>
          </tr>
          <tr v-if="recentDevices.length === 0">
            <td colspan="3" class="text-muted">No Device</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
