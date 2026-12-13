<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue';
import Sidebar from './Sidebar.vue';
import { startEvents, stopEvents } from '../events';

onMounted(() => startEvents());
onUnmounted(() => stopEvents());
</script>

<template>
  <div class="app-shell">
    <Sidebar />
    <div class="app-content p-4">
      <router-view />
    </div>
  </div>
</template>
