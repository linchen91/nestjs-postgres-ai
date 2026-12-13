<script setup lang="ts">
import { nextTick, ref, watch } from 'vue';
import api, { errorDetail } from '../api';
import type { ChatMessage } from '../types';

const query = ref('');
const loading = ref(false);
const error = ref('');
const chatHistory = ref<ChatMessage[]>([]);
const chatEndRef = ref<HTMLElement | null>(null);

watch(
  chatHistory,
  async () => {
    await nextTick();
    chatEndRef.value?.scrollIntoView({ behavior: 'smooth' });
  },
  { deep: true },
);

async function handleSubmit(): Promise<void> {
  const trimmed = query.value.trim();
  if (!trimmed || loading.value) return;

  chatHistory.value.push({ role: 'user', content: trimmed, isHtml: false });
  query.value = '';
  loading.value = true;
  error.value = '';

  try {
    const res = await api.post<{ search?: string }>('/ai/search', {
      query: trimmed,
    });
    const answer = res.data?.search || 'No response received.';
    chatHistory.value.push({
      role: 'assistant',
      content: answer,
      isHtml: true,
    });
  } catch (err) {
    const errMsg = errorDetail(err, 'Request failed');
    error.value = errMsg;
    chatHistory.value.push({
      role: 'assistant',
      content: `Error: ${errMsg}`,
      isHtml: false,
    });
  } finally {
    loading.value = false;
  }
}

function handleKeyDown(event: KeyboardEvent): void {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    void handleSubmit();
  }
}

function clearChat(): void {
  chatHistory.value = [];
  error.value = '';
}
</script>

<template>
  <div class="container-fluid p-3 d-flex flex-column" style="height: calc(100vh - 48px)">
    <div class="d-flex justify-content-between align-items-center mb-3">
      <h3 class="m-0">Search Assistant</h3>
      <button class="btn btn-sm btn-outline-secondary" :disabled="loading" @click="clearChat">
        Clear Chat
      </button>
    </div>

    <p class="text-muted mb-3" style="font-size: 0.9rem">
      AI-powered search. Ask any question and get real-time answers from the web.
    </p>

    <div class="chat-box mb-3">
      <div v-if="chatHistory.length === 0" class="text-center text-muted py-5">
        <div style="font-size: 2rem">&#x1F50D;</div>
        <div class="mt-2">Ask a question to start searching</div>
        <div class="mt-1" style="font-size: 0.85rem">
          Try: "What are the latest trends in AI?" or "How does YOLOv8 work?"
        </div>
      </div>

      <div
        v-for="(msg, idx) in chatHistory"
        :key="idx"
        class="chat-message"
        :class="msg.role"
      >
        <div
          v-if="msg.isHtml"
          class="chat-bubble assistant chat-answer"
          v-html="msg.content"
        />
        <div v-else class="chat-bubble" :class="msg.role">
          {{ msg.content }}
        </div>
      </div>

      <div v-if="loading" class="chat-message assistant">
        <div class="chat-bubble assistant"><span class="text-muted">Searching...</span></div>
      </div>

      <div ref="chatEndRef" />
    </div>

    <div v-if="error" class="alert alert-danger py-2">{{ error }}</div>

    <form class="d-flex gap-2" @submit.prevent="handleSubmit">
      <textarea
        v-model="query"
        class="form-control"
        placeholder="Type your question here..."
        :disabled="loading"
        rows="1"
        style="resize: none"
        @keydown="handleKeyDown"
      />
      <button type="submit" class="btn btn-primary px-4" :disabled="loading || !query.trim()">
        {{ loading ? 'Searching...' : 'Search' }}
      </button>
    </form>
  </div>
</template>
