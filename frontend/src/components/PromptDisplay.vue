<script setup lang="ts">
import { computed } from 'vue';
import type { PropType } from 'vue';
import type { Prompt } from '@/types';
import { parsePromptMath } from '@/utils/math';

const props = defineProps({
    prompt: {
        type: Object as PropType<Prompt | null>,
        required: true,
    },
});

const formattedPromptText = computed(() => {
    return props.prompt ? parsePromptMath(props.prompt.prompt_text) : '';
});
</script>

<template>
    <div class="prompt-display">
        <h2 v-if="prompt" :key="prompt.id" v-html="formattedPromptText"></h2>
        <p v-else>No prompt to display.</p>
    </div>
</template>

<style scoped>
.prompt-display {
    display: flex;
    align-items: center;
    justify-content: center;
    text-align: center;
    color: var(--color-ui-text-primary);
}
.prompt-display h2 {
    font-size: 1.3rem;
    font-weight: bold;
    white-space: pre-wrap;
    word-wrap: break-word;
    line-height: 1.2;
    color: var(--color-ui-text-primary);
}
.prompt-display :deep(.katex) {
    color: var(--color-ui-text-primary);
    font-size: 2rem;
}
</style>
