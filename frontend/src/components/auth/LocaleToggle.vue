<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { setLocale, type SupportedLocale } from '@/i18n';

const { locale, t } = useI18n();

const currentLocale = computed<SupportedLocale>(() =>
  locale.value === 'es' ? 'es' : 'en',
)

function select(next: SupportedLocale): void {
  if (currentLocale.value !== next) {
    setLocale(next);
  }
}
</script>

<template>
  <div
    class="locale-toggle"
    role="group"
    :aria-label="t('common.language')"
  >
    <button
      type="button"
      class="locale-btn"
      :class="{ active: currentLocale === 'en' }"
      :aria-pressed="currentLocale === 'en'"
      @click="select('en')"
    >
      EN
    </button>
    <button
      type="button"
      class="locale-btn"
      :class="{ active: currentLocale === 'es' }"
      :aria-pressed="currentLocale === 'es'"
      @click="select('es')"
    >
      ES
    </button>
  </div>
</template>

<style scoped>
.locale-toggle {
  display: inline-flex;
  border: 1px solid rgba(0, 229, 255, 0.35);
  border-radius: 4px;
  overflow: hidden;
  background: transparent;
}

.locale-btn {
  padding: 0.25rem 0.6rem;
  font-size: 0.8rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  border: none;
  background: transparent;
  color: inherit;
  cursor: pointer;
  opacity: 0.65;
  transition: background-color 0.15s ease, color 0.15s ease, opacity 0.15s ease;
}

.locale-btn:hover {
  opacity: 1;
}

.locale-btn.active {
  background: #00e5ff;
  color: #0a0f14;
  opacity: 1;
}

.locale-btn:focus-visible {
  outline: 2px solid #00e5ff;
  outline-offset: -2px;
}
</style>
