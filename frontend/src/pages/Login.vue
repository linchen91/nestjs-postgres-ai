<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import api, { errorDetail, errorStatus } from '../api';
import { setAuth } from '../auth';

const router = useRouter();
const account = ref('');
const password = ref('');
const error = ref('');

async function handleLogin(): Promise<void> {
  error.value = '';
  try {
    const response = await api.post<{ access_token: string }>('/auth/token', {
      account: account.value,
      password: password.value,
    });

    if (response.status === 200) {
      setAuth(response.data.access_token, account.value);
      void router.push('/home');
    } else {
      error.value = 'Login failed, try again';
    }
  } catch (err) {
    if (errorStatus(err) === 400) {
      error.value = errorDetail(err, 'Login failed, try again later');
    } else {
      error.value = 'Login failed, try again later';
    }
  }
}
</script>

<template>
  <div class="d-flex justify-content-center align-items-center vh-100 bg-light">
    <div class="bg-white shadow p-4 rounded" style="width: 100%; max-width: 400px">
      <h2 class="mb-4 text-center">Login</h2>
      <div v-if="error" class="alert alert-danger">{{ error }}</div>
      <form @submit.prevent="handleLogin">
        <div class="mb-3">
          <label class="form-label" for="login-account">Account</label>
          <input id="login-account" v-model="account" class="form-control" autocomplete="username" />
        </div>
        <div class="mb-3">
          <label class="form-label" for="login-password">Password</label>
          <input
            id="login-password"
            v-model="password"
            type="password"
            class="form-control"
            autocomplete="current-password"
          />
        </div>
        <button type="submit" class="btn btn-primary w-100">Login</button>
      </form>
    </div>
  </div>
</template>
