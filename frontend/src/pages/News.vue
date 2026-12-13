<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import api, { errorDetail } from '../api';
import BaseModal from '../components/BaseModal.vue';
import NewsMap from '../components/NewsMap.vue';
import type { NewsMessage, NewsResponse } from '../types';

const messages = ref<NewsMessage[]>([]);
const summary = ref('');
const timestamp = ref('');
const loading = ref(false);
const error = ref('');
const filterCategory = ref('all');
const mapMsg = ref<NewsMessage | null>(null);
const showMap = ref(false);

interface Badge {
  label: string;
  className: string;
}

const VISUALIZATION_BADGES: Record<string, Badge> = {
  stau: { label: 'Stau', className: 'text-bg-danger' },
  unfall: { label: 'Unfall', className: 'text-bg-warning text-dark' },
  vorsicht: { label: 'Vorsicht', className: 'text-bg-info text-dark' },
  engstelle: { label: 'Engstelle', className: 'text-bg-secondary' },
  verbot_fahrzeuge: { label: 'Verbot', className: 'text-bg-dark' },
  baustelle: { label: 'Baustelle', className: 'text-bg-primary' },
  info: { label: 'Info', className: 'text-bg-light text-dark' },
};

const CATEGORY_LABELS: Record<string, string> = {
  gefahren: 'Gefahrenmeldungen',
  autobahnen: 'Autobahnen',
  strassen: 'Bundes-/Staatsstraßen',
  stadt_gemeinde_region: 'Städte/Gemeinden',
  ausland_grenzen: 'Ausland',
  warnmeldungen: 'Allg. Warnungen',
};

const categories = computed(() => {
  const ids = [...new Set(messages.value.map((m) => m.category_id))];
  return ids.map((id) => ({ id, label: CATEGORY_LABELS[id] || id }));
});

const filtered = computed(() => {
  if (filterCategory.value === 'all') return messages.value;
  return messages.value.filter((m) => m.category_id === filterCategory.value);
});

function badge(viz: string): Badge {
  return VISUALIZATION_BADGES[viz] ?? { label: viz, className: 'text-bg-secondary' };
}

function hasCoords(message: NewsMessage): boolean {
  return (
    typeof message.lat === 'number' &&
    typeof message.lon === 'number' &&
    (message.lat !== 0 || message.lon !== 0)
  );
}

function openMap(message: NewsMessage): void {
  if (!message.lat && !message.lon) return;
  mapMsg.value = message;
  showMap.value = true;
}

async function fetchNews(force = false): Promise<void> {
  loading.value = true;
  error.value = '';
  try {
    const params = force ? { force: 1, _t: Date.now() } : { _t: Date.now() };
    const res = await api.get<NewsResponse>('/news', { params });
    messages.value = res.data.messages || [];
    summary.value = res.data.summary || '';
    timestamp.value = res.data.timestamp || '';
  } catch (err) {
    error.value = errorDetail(err, 'Failed to load');
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  void fetchNews();
});
</script>

<template>
  <div class="container-fluid p-3">
    <div class="d-flex justify-content-between align-items-center mb-3">
      <div>
        <h3 class="m-0">Traffic News</h3>
        <small v-if="summary" class="text-muted">{{ summary }}</small>
      </div>
      <div class="d-flex align-items-center gap-2">
        <small v-if="timestamp" class="text-muted">Updated: {{ timestamp }}</small>
        <button class="btn btn-sm btn-outline-primary" :disabled="loading" @click="fetchNews(true)">
          {{ loading ? 'Loading...' : 'Refresh' }}
        </button>
      </div>
    </div>

    <div v-if="categories.length > 0" class="mb-3">
      <select v-model="filterCategory" class="form-select form-select-sm w-auto">
        <option value="all">All Categories</option>
        <option v-for="c in categories" :key="c.id" :value="c.id">{{ c.label }}</option>
      </select>
    </div>

    <div v-if="error" class="alert alert-danger py-2">{{ error }}</div>

    <div class="table-responsive">
      <table class="table table-bordered table-hover table-sm align-middle">
        <thead class="table-light">
          <tr>
            <th style="min-width: 130px">Category</th>
            <th style="min-width: 180px">Headline</th>
            <th>Description</th>
            <th style="min-width: 60px">Time</th>
            <th style="min-width: 90px">Status</th>
            <th style="min-width: 50px">Both Dir.</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="m in filtered" :key="m.id">
            <td><small>{{ m.category }}</small></td>
            <td>
              <button
                v-if="hasCoords(m)"
                class="btn btn-link btn-sm p-0 text-decoration-none"
                :title="`${m.lat.toFixed(5)}, ${m.lon.toFixed(5)}`"
                @click="openMap(m)"
              >
                {{ m.headline }} <small class="text-muted">&#x1f4cd;</small>
              </button>
              <template v-else>{{ m.headline }}</template>
            </td>
            <td><small>{{ m.description }}</small></td>
            <td class="text-nowrap">{{ m.time }}</td>
            <td><span class="badge" :class="badge(m.visualization).className">{{ badge(m.visualization).label }}</span></td>
            <td class="text-center">{{ m.both_directions ? '✓' : '' }}</td>
          </tr>
          <tr v-if="filtered.length === 0 && !loading">
            <td colspan="6" class="text-center text-muted py-4">No traffic messages</td>
          </tr>
        </tbody>
      </table>
    </div>

    <BaseModal
      v-model="showMap"
      :title="mapMsg?.headline || 'Location'"
      size="xl"
      body-class="p-0"
    >
      <div v-if="showMap && mapMsg" style="height: 70vh">
        <NewsMap :lat="mapMsg.lat" :lon="mapMsg.lon" />
      </div>
    </BaseModal>
  </div>
</template>
