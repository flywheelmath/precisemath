<script setup lang="ts">
import { onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { listAssessmentAttempts } from '@/services/engineApi';

const route = useRoute();
const router = useRouter();
const assessmentId = String(route.params.assessmentId);

onMounted(async () => {
  try {
    const attempts = await listAssessmentAttempts(assessmentId);
    if (!attempts.length) {
      await router.replace({ name: 'assessment-proctor', params: { assessmentId } });
      return;
    }

    const candidates = attempts
      .filter((a: any) => a.status === 'submitted' && a.needs_manual_grade)
      .sort((a: any, b: any) =>
        String(a.submitted_at ?? '').localeCompare(String(b.submitted_at ?? '')),
      );
    const target = candidates[0] ?? attempts[0];
    if (!target) {
      await router.replace({ name: 'assessment-proctor', params: { assessmentId } });
      return;
    }

    await router.replace({
      name: 'student-grader',
      params: { assessmentId, attemptId: target.attempt_id },
    });
  } catch {
    await router.replace({ name: 'assessment-proctor', params: { assessmentId } });
  }
});
</script>

<template>
  <main class="pm-shell narrow">
    <div class="pm-banner">Opening oldest ungraded attempt…</div>
  </main>
</template>
