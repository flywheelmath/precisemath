<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';

const props = defineProps<{
  assessmentId: string;
}>();

const route = useRoute();

const tabs = computed(() => [
  {
    label: 'Proctor',
    to: { name: 'assessment-proctor', params: { assessmentId: props.assessmentId } },
    active: route.name === 'assessment-proctor',
  },
  {
    label: 'Speed Grader',
    to: { name: 'assessment-speed-grader', params: { assessmentId: props.assessmentId } },
    active:
      route.name === 'assessment-speed-grader' || route.name === 'student-grader',
  },
  {
    label: 'Analytics',
    to: { name: 'assessment-analytics', params: { assessmentId: props.assessmentId } },
    active: route.name === 'assessment-analytics',
  },
  {
    label: 'Preview',
    to: { name: 'assessment-session', params: { assessmentId: props.assessmentId } },
    active: false,
  },
]);
</script>

<template>
  <nav class="teacher-assessment-nav" aria-label="Assessment teacher navigation">
    <RouterLink :to="{ name: 'assessments' }" class="pm-btn small">
      ← Assessments
    </RouterLink>

    <div class="tab-group">
      <RouterLink
        v-for="tab in tabs"
        :key="tab.label"
        :to="tab.to"
        class="pm-btn small"
        :class="{ primary: tab.active }"
      >
        {{ tab.label }}
      </RouterLink>
    </div>
  </nav>
</template>

<style scoped>
.teacher-assessment-nav {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin-bottom: 1rem;
  padding-bottom: 0.75rem;
  border-bottom: 1px solid var(--pm-border-subtle);
}

.tab-group {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.4rem;
}

a.pm-btn {
  text-decoration: none;
  display: inline-block;
}
</style>
