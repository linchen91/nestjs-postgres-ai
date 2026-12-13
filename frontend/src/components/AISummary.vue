<script setup lang="ts">
import { ref } from 'vue';
import api, { errorDetail } from '../api';
import BaseModal from './BaseModal.vue';
import type { DeviceStats } from '../types';

const props = withDefaults(
  defineProps<{
    stats?: DeviceStats;
  }>(),
  {
    stats: () => ({
      deviceCounts: 0,
      activeCount: 0,
      errorCount: 0,
      offlineCount: 0,
      RecUpdDevices: [],
    }),
  },
);

const showModal = ref(false);
const content = ref('');
const loading = ref(false);

function pickText(data: unknown): string {
  if (typeof data === 'string') return data;
  if (data && typeof data === 'object') {
    const record = data as Record<string, unknown>;
    for (const key of ['message', 'summary', 'ai', 'text']) {
      const value = record[key];
      if (typeof value === 'string' && value) return value;
    }
    const serialized = JSON.stringify(data, null, 2);
    return serialized ?? '';
  }
  return '';
}

async function callSummary(): Promise<void> {
  loading.value = true;
  try {
    const response = await api.post<unknown>('/ai/summary', { stats: props.stats });
    content.value = pickText(response.data) || 'No summary available.';
  } catch (error) {
    content.value = `Error: ${errorDetail(error)}`;
  } finally {
    loading.value = false;
    showModal.value = true;
  }
}
</script>

<template>
  <div>
    <button class="btn btn-dark" :disabled="loading" @click="callSummary">
      {{ loading ? 'Generating Summary...' : 'Generate AI Summary' }}
    </button>

    <BaseModal v-model="showModal" title="AI Summary" size="lg">
      <div style="white-space: pre-wrap; word-wrap: break-word; font-size: 14px; text-align: left">
        {{ content }}
      </div>
    </BaseModal>
  </div>
</template>
