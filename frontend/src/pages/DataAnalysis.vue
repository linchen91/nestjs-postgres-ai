<script setup lang="ts">
import { ref } from 'vue';
import api, { errorDetail } from '../api';

const ACCEPT = '.csv,.tsv,.xls,.xlsx,.json,.jsonl,.ndjson,.xml,.html,.htm';

const file = ref<File | null>(null);
const loading = ref(false);
const deepLoading = ref(false);
const error = ref('');
const reportHtml = ref('');
const activeMode = ref('');

function handleFileChange(event: Event): void {
  const input = event.target as HTMLInputElement;
  file.value = input.files?.[0] ?? null;
  error.value = '';
}

async function handleUpload(deep = false): Promise<void> {
  if (!file.value || loading.value) return;
  const selected = file.value;

  loading.value = true;
  deepLoading.value = deep;
  activeMode.value = deep ? 'deep' : 'normal';
  error.value = '';
  reportHtml.value = '';

  const form = new FormData();
  form.append('file', selected);

  try {
    const endpoint = deep ? '/ai/data/deep' : '/ai/data';
    const res = await api.post<{ html?: string }>(endpoint, form);
    const html = res.data?.html;
    if (!html) throw new Error('No report HTML returned');
    reportHtml.value = html;
  } catch (err) {
    error.value = errorDetail(err, 'Request failed');
  } finally {
    loading.value = false;
    deepLoading.value = false;
  }
}

function handleClear(): void {
  file.value = null;
  reportHtml.value = '';
  error.value = '';
  activeMode.value = '';
}
</script>

<template>
  <div class="container-fluid p-3">
    <h3 class="mb-3">Data Analysis</h3>

    <p class="text-muted" style="font-size: 0.9rem">
      Upload a data file and get an AI-generated chart and analysis report. Large files can take a
      minute.
    </p>

    <div class="d-flex gap-2 align-items-center mb-3 flex-wrap">
      <input
        type="file"
        class="form-control"
        style="max-width: 420px"
        :accept="ACCEPT"
        :disabled="loading"
        @change="handleFileChange"
      />
      <button
        class="btn px-4"
        :class="activeMode === 'normal' ? 'btn-primary' : 'btn-outline-primary'"
        :disabled="loading || !file"
        @click="handleUpload(false)"
      >
        {{ loading && !deepLoading ? 'Analyzing...' : 'Analyze' }}
      </button>
      <button
        class="btn px-4"
        :class="activeMode === 'deep' ? 'btn-primary' : 'btn-outline-primary'"
        :disabled="loading || !file"
        @click="handleUpload(true)"
      >
        {{ loading && deepLoading ? 'Deep analyzing...' : 'Deep Analyze' }}
      </button>
      <button v-if="file && !loading" class="btn btn-outline-secondary" @click="handleClear">
        Clear
      </button>
    </div>

    <div v-if="error" class="alert alert-danger py-2">{{ error }}</div>

    <div v-if="loading" class="border rounded p-5 text-center text-muted" style="background: #f8f9fa">
      <div style="font-size: 2rem">&#x1F9EA;</div>
      <div class="mt-2">
        {{ deepLoading ? 'Deep analyzing' : 'Analyzing' }} "{{ file?.name }}" ... please wait
      </div>
    </div>

    <div
      v-if="!loading && !reportHtml && !error"
      class="border rounded p-5 text-center text-muted"
      style="background: #f8f9fa"
    >
      <div style="font-size: 2rem">&#x1F4CA;</div>
      <div class="mt-2">Upload a file to generate a chart and analysis report</div>
    </div>

    <iframe
      v-if="!loading && reportHtml"
      title="Data Analysis Report"
      class="border rounded w-100"
      :srcdoc="reportHtml"
      style="height: calc(100vh - 260px)"
    />
  </div>
</template>
