<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import api, { errorDetail } from '../api';
import type { Device, Role } from '../types';

const roles = ref<Role[]>([]);
const devices = ref<Device[]>([]);
const error = ref('');

interface RoleForm {
  Id: number | null;
  Name: string;
  DeviceIds: number[];
}

const form = reactive<RoleForm>({
  Id: null,
  Name: '',
  DeviceIds: [],
});

async function loadRoles(): Promise<void> {
  const res = await api.get<Role[]>('/roles');
  roles.value = res.data;
}

async function loadDevices(): Promise<void> {
  const res = await api.get<Device[]>('/devices');
  devices.value = res.data;
}

function resetForm(): void {
  form.Id = null;
  form.Name = '';
  form.DeviceIds = [];
}

async function handleSubmit(): Promise<void> {
  error.value = '';
  const data = { Name: form.Name, DeviceIds: form.DeviceIds };

  try {
    if (form.Id) {
      await api.put(`/roles/${form.Id}`, data);
    } else {
      await api.post('/roles', data);
    }
    resetForm();
    await loadRoles();
  } catch (err) {
    error.value = errorDetail(err, 'Operation failed');
  }
}

function handleEdit(role: Role): void {
  form.Id = role.Id;
  form.Name = role.Name ?? '';
  form.DeviceIds = role.Devices?.map((d) => d.Id) ?? [];
}

async function handleDelete(id: number): Promise<void> {
  if (!window.confirm('Are you sure to delete the role?')) return;
  error.value = '';
  try {
    await api.delete(`/roles/${id}`);
    await loadRoles();
  } catch (err) {
    error.value = errorDetail(err, 'Delete failed');
  }
}

function handleDeviceSelection(event: Event): void {
  const select = event.target as HTMLSelectElement;
  form.DeviceIds = Array.from(select.selectedOptions).map((opt) =>
    parseInt(opt.value, 10),
  );
}

onMounted(async () => {
  try {
    await Promise.all([loadRoles(), loadDevices()]);
  } catch (err) {
    error.value = errorDetail(err, 'Failed to load data');
  }
});
</script>

<template>
  <div class="container-fluid mt-4">
    <div class="card p-3 mb-4">
      <h4>{{ form.Id ? 'Edit Role' : 'Add Role' }}</h4>
      <div v-if="error" class="alert alert-danger py-2 mt-2">{{ error }}</div>
      <div class="row g-3">
        <div class="col-md-6">
          <label class="form-label">Role Name</label>
          <input v-model="form.Name" class="form-control" />
        </div>
        <div class="col-md-12">
          <label class="form-label">Relate Devices (Multiple)</label>
          <select
            class="form-select"
            multiple
            size="5"
            :value="form.DeviceIds"
            @change="handleDeviceSelection"
          >
            <option v-for="d in devices" :key="d.Id" :value="d.Id">{{ d.Name }} ({{ d.Code }})</option>
          </select>
        </div>
      </div>
      <div class="mt-3">
        <button class="btn btn-primary" @click="handleSubmit">
          {{ form.Id ? 'Update Role' : 'Add Role' }}
        </button>
      </div>
    </div>

    <table class="table table-bordered">
      <thead class="table-light">
        <tr>
          <th>Role Name</th>
          <th>Relate Devices</th>
          <th>Operate</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="r in roles" :key="r.Id">
          <td>{{ r.Name }}</td>
          <td>
            <template v-if="r.Devices && r.Devices.length > 0">
              {{ r.Devices.map((d) => d.Name).join('; ') }}
            </template>
            <span v-else class="text-muted">Empty</span>
          </td>
          <td>
            <button class="btn btn-sm btn-secondary me-2" @click="handleEdit(r)">Edit</button>
            <button class="btn btn-sm btn-danger" @click="handleDelete(r.Id)">Delete</button>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
