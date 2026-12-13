<script setup lang="ts">
import { watch } from 'vue';

const props = withDefaults(
  defineProps<{
    modelValue?: boolean;
    title?: string;
    size?: string;
    bodyClass?: string;
  }>(),
  {
    modelValue: false,
    title: '',
    size: '',
    bodyClass: '',
  },
);

const emit = defineEmits<{
  (event: 'update:modelValue', value: boolean): void;
}>();

function close(): void {
  emit('update:modelValue', false);
}

watch(
  () => props.modelValue,
  (open) => {
    document.body.style.overflow = open ? 'hidden' : '';
  },
  { immediate: true },
);

const sizeClass: Record<string, string> = {
  sm: 'modal-sm',
  lg: 'modal-lg',
  xl: 'modal-xl',
};
</script>

<template>
  <Teleport to="body">
    <div
      v-if="modelValue"
      class="modal fade show d-block"
      tabindex="-1"
      aria-hidden="true"
      @click.self="close"
    >
      <div
        class="modal-dialog modal-dialog-centered"
        :class="[sizeClass[size] || '', size === 'full' ? 'modal-fullscreen' : '']"
      >
        <div class="modal-content">
          <div class="modal-header">
            <h5 class="modal-title">{{ title }}</h5>
            <button type="button" class="btn-close" aria-label="Close" @click="close" />
          </div>
          <div class="modal-body" :class="bodyClass">
            <slot />
          </div>
          <div v-if="$slots.footer" class="modal-footer">
            <slot name="footer" />
          </div>
        </div>
      </div>
    </div>
    <div v-if="modelValue" class="modal-backdrop fade show" />
  </Teleport>
</template>
