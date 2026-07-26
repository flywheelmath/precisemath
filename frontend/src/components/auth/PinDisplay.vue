<script setup lang="ts">
import { usePlayerStor } from '@/stores/player';
const playerStore = usePlayerStore();
</script>

<template>
    <div v-if="playerStore.pin" class="pin-badge">
        PIN: <span class="pin-code">{{ playerStore.pin }}</span>
    </div>
</template>

<style scoped>
.pin-badge {
    font-size: 0.85rem;
    font-weight: 500;
    color: #586069;
    background: #f1f8ff;
    border: 1px solid #c8e1ff;
    border-radius: 4px;
    padding: 0.2rem 0.5rem;
    display: inline-block;
}
</style>
