<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import api, { errorDetail } from '../api';
import { auth, clearAuth } from '../auth';
import { eventState } from '../events';
import BaseModal from './BaseModal.vue';
import type { User } from '../types';

const router = useRouter();
const showModal = ref(false);
const saving = ref(false);
const loadingUser = ref(false);
const account = ref(localStorage.getItem('account') || auth.account || '');

interface ProfileForm {
  Id: number | null;
  Account: string;
  Name: string;
  Email: string;
  Pwd: string;
}

const form = reactive<ProfileForm>({
  Id: null,
  Account: '',
  Name: '',
  Email: '',
  Pwd: '',
});

onMounted(() => {
  const stored = localStorage.getItem('account');
  if (stored) account.value = stored;
});

async function openEditModal(): Promise<void> {
  const jwt = localStorage.getItem('token');
  if (!jwt) {
    alert('Not Login or Token expired');
    return;
  }
  loadingUser.value = true;
  try {
    const res = await api.get<User[]>('/users');
    const me = (res.data || []).find((u) => u.Account === account.value);
    if (!me) {
      alert('No User from Current Account');
      return;
    }
    form.Id = me.Id;
    form.Account = me.Account;
    form.Name = me.Name || '';
    form.Email = me.Email || '';
    form.Pwd = '';
    showModal.value = true;
  } catch {
    alert('Load User failed');
  } finally {
    loadingUser.value = false;
  }
}

async function handleSave(): Promise<void> {
  if (!form.Id) {
    alert('Invalid: No User Id');
    return;
  }
  saving.value = true;
  try {
    const data: Record<string, unknown> = { ...form };
    if (!data.Pwd) delete data.Pwd;
    await api.put(`/users/${form.Id}`, data);
    alert('Update Finished');
    showModal.value = false;

    if (account.value !== form.Account) {
      account.value = form.Account;
      localStorage.setItem('account', form.Account);
      auth.account = form.Account;
    }
  } catch (error) {
    alert(`Save failed: ${errorDetail(error)}`);
  } finally {
    saving.value = false;
  }
}

function handleLogout(): void {
  clearAuth();
  void router.push('/');
}
</script>

<template>
  <div class="sidebar bg-light border-end p-3" style="width: 210px; min-width: 210px; min-height: 100vh">
    <h5>Management</h5>
    <button
      class="btn btn-outline-secondary mt-3 mb-3"
      :style="{ cursor: loadingUser ? 'not-allowed' : 'pointer', userSelect: 'none' }"
      title="Click to modify Account"
      :disabled="loadingUser"
      @click="openEditModal"
    >
      Account: {{ account }}{{ loadingUser ? ' (loading...)' : '' }}
    </button>
    <ul class="nav flex-column">
      <li class="nav-item"><router-link class="nav-link" active-class="active" to="/home">Home</router-link></li>
      <li class="nav-item"><router-link class="nav-link" active-class="active" to="/news">News</router-link></li>
      <li class="nav-item"><router-link class="nav-link" active-class="active" to="/ai/search">Search Assistant</router-link></li>
      <li class="nav-item"><router-link class="nav-link" active-class="active" to="/ai/data">Data Analysis</router-link></li>
      <li class="nav-item"><router-link class="nav-link" active-class="active" to="/users">Users</router-link></li>
      <li class="nav-item"><router-link class="nav-link" active-class="active" to="/roles">Roles</router-link></li>
      <li class="nav-item"><router-link class="nav-link" active-class="active" to="/devices">Devices</router-link></li>
      <li class="nav-item"><router-link class="nav-link" active-class="active" to="/devicesmap">Devices Map</router-link></li>
      <li class="nav-item">
        <router-link class="nav-link" active-class="active" to="/events">
          Events
          <span v-if="eventState.hasUnread" class="unread-dot ms-2" />
        </router-link>
      </li>
      <li class="nav-item">
        <router-link class="btn btn-outline-secondary mt-3" to="/" @click="handleLogout">Logout</router-link>
      </li>
    </ul>

    <BaseModal v-model="showModal" title="Modify User Account">
      <div class="mb-3">
        <label class="form-label">Account</label>
        <input v-model="form.Account" class="form-control" />
      </div>
      <div class="mb-3">
        <label class="form-label">Name</label>
        <input v-model="form.Name" class="form-control" />
      </div>
      <div class="mb-3">
        <label class="form-label">Email</label>
        <input v-model="form.Email" class="form-control" />
      </div>
      <div class="mb-3">
        <label class="form-label">Password (Empty no Change)</label>
        <input v-model="form.Pwd" type="password" class="form-control" />
      </div>
      <template #footer>
        <button class="btn btn-secondary" :disabled="saving" @click="showModal = false">Cancel</button>
        <button class="btn btn-primary" :disabled="saving" @click="handleSave">
          {{ saving ? 'Saving...' : 'Save' }}
        </button>
      </template>
    </BaseModal>
  </div>
</template>
