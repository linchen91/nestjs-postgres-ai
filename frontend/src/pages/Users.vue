<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import api, { errorDetail } from '../api';
import type { Role, User } from '../types';

const users = ref<User[]>([]);
const roles = ref<Role[]>([]);
const loading = ref(true);
const error = ref('');

interface UserForm {
  Id: number | null;
  Account: string;
  Pwd: string;
  Name: string;
  Email: string;
  RoleId: number;
  IsActive: boolean;
}

const form = reactive<UserForm>({
  Id: null,
  Account: '',
  Pwd: '',
  Name: '',
  Email: '',
  RoleId: 1,
  IsActive: true,
});

function resetForm(): void {
  form.Id = null;
  form.Account = '';
  form.Pwd = '';
  form.Name = '';
  form.Email = '';
  form.RoleId = roles.value[0]?.Id ?? 1;
  form.IsActive = true;
}

async function loadUsers(): Promise<void> {
  const res = await api.get<User[]>('/users');
  users.value = res.data;
}

async function loadRoles(): Promise<void> {
  const res = await api.get<Role[]>('/roles');
  roles.value = res.data;
}

async function handleSubmit(): Promise<void> {
  error.value = '';
  const data: Record<string, unknown> = { ...form };
  if (!data.Pwd) delete data.Pwd;

  try {
    if (form.Id) {
      await api.put(`/users/${form.Id}`, data);
    } else {
      await api.post('/users', data);
    }
    resetForm();
    await loadUsers();
  } catch (err) {
    error.value = errorDetail(err, 'Operation failed');
  }
}

async function handleDelete(id: number): Promise<void> {
  if (!window.confirm('Are you sure to delete the user?')) return;
  error.value = '';
  try {
    await api.delete(`/users/${id}`);
    await loadUsers();
  } catch (err) {
    error.value = errorDetail(err, 'Delete failed');
  }
}

function handleEdit(user: User): void {
  Object.assign(form, user, { Pwd: '' });
}

onMounted(async () => {
  try {
    await Promise.all([loadUsers(), loadRoles()]);
    form.RoleId = roles.value[0]?.Id ?? 1;
  } catch (err) {
    error.value = errorDetail(err, 'Failed to load data');
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <div class="container-fluid mt-4">
    <div v-if="loading" class="p-4">Loading...</div>

    <template v-else>
      <div class="card p-3 mb-4">
        <h4>{{ form.Id ? 'Edit User' : 'Add User' }}</h4>
        <div v-if="error" class="alert alert-danger py-2 mt-2">{{ error }}</div>
        <div class="row g-3">
          <div class="col-md-6">
            <label class="form-label">Account</label>
            <input v-model="form.Account" class="form-control" />
          </div>
          <div class="col-md-6">
            <label class="form-label">Name</label>
            <input v-model="form.Name" class="form-control" />
          </div>
          <div class="col-md-6">
            <label class="form-label">Email</label>
            <input v-model="form.Email" class="form-control" />
          </div>
          <div class="col-md-6">
            <label class="form-label">Password</label>
            <input v-model="form.Pwd" type="password" class="form-control" />
          </div>
          <div class="col-md-6">
            <label class="form-label">RoleId</label>
            <select v-model.number="form.RoleId" class="form-select">
              <option v-for="role in roles" :key="role.Id" :value="role.Id">{{ role.Name }}</option>
            </select>
          </div>
          <div class="col-md-6">
            <label class="form-label">Active</label>
            <select v-model="form.IsActive" class="form-select">
              <option :value="true">Yes</option>
              <option :value="false">No</option>
            </select>
          </div>
        </div>
        <div class="mt-3">
          <button class="btn btn-primary" @click="handleSubmit">
            {{ form.Id ? 'Update User' : 'Add User' }}
          </button>
        </div>
      </div>

      <table class="table table-bordered">
        <thead class="table-light">
          <tr>
            <th>Account</th>
            <th>Name</th>
            <th>Email</th>
            <th>Role</th>
            <th>Active</th>
            <th>Operate</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="u in users" :key="u.Id">
            <td>{{ u.Account }}</td>
            <td>{{ u.Name }}</td>
            <td>{{ u.Email }}</td>
            <td>{{ roles.find((r) => r.Id === u.RoleId)?.Name || u.RoleId }}</td>
            <td>{{ u.IsActive ? 'Yes' : 'No' }}</td>
            <td>
              <button class="btn btn-sm btn-secondary me-2" @click="handleEdit(u)">Edit</button>
              <button class="btn btn-sm btn-danger" @click="handleDelete(u.Id)">Delete</button>
            </td>
          </tr>
        </tbody>
      </table>
    </template>
  </div>
</template>
