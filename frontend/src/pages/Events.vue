<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { eventState, markEventsRead } from '../events';
import { parseEventTime } from '../utils';

const sorted = computed(() =>
  [...eventState.events].sort(
    (a, b) =>
      parseEventTime(b.eventtime).getTime() -
      parseEventTime(a.eventtime).getTime(),
  ),
);

function badgeClass(status?: string): string {
  if (status === 'error') return 'badge text-bg-danger';
  if (status === 'offline') return 'badge text-bg-secondary';
  return 'badge text-bg-success';
}

onMounted(() => markEventsRead());
</script>

<template>
  <div class="container-fluid p-3">
    <div class="d-flex justify-content-between align-items-center mb-3">
      <h3 class="m-0">Events</h3>
      <small class="text-muted">(only one for each device)</small>
    </div>
    <div class="table-responsive">
      <table class="table table-bordered table-hover table-sm align-middle">
        <thead class="table-light">
          <tr>
            <th style="min-width: 120px">Device Id</th>
            <th style="min-width: 160px">Device Name</th>
            <th style="min-width: 100px">Status</th>
            <th style="min-width: 170px">Event Time</th>
            <th style="min-width: 140px">Type</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="e in sorted" :key="e.deviceid">
            <td>{{ e.deviceid }}</td>
            <td>{{ e.devicename }}</td>
            <td><span :class="badgeClass(e.status)">{{ e.status }}</span></td>
            <td>{{ e.eventtime }}</td>
            <td>{{ e.type }}</td>
          </tr>
          <tr v-if="sorted.length === 0">
            <td colspan="5" class="text-center text-muted py-4">No Current Event</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
