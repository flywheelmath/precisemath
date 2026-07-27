<script setup lang="ts">
import { useRouter } from 'vue-router';
import { getGroupedSkills } from '@/lib/skills/registry';
import type { Category, Skill } from '@/lib/skills/registry';

const categories: Category[] = getGroupedSkills();
const router = useRouter();

function handleNavigateToSkill(categoryPath: string, skillPath: string) {
    router.push({
        name: 'session-arena',
        params: {
            categorySlug: categoryPath,
            skillSlug: skillPath,
        }
    });
};
</script>

<template>
    <div class="selector-container">
        <div class="categories-grid-layout">
            <div
                v-for="category in categories"
                :key="category.name"
                class="category-column"
            >
                <h2 class="category-title">{{ category.name }}</h2>
                <nav class="skill-nav">
                    <RouterLink 
                        v-for="skill in category.skills"
                        :key="skill.path"
                        @click="handleNavigateToSkill(category.name, skill.path)"
                        class="skill-link"
                     >
                         {{ skill.displayName }}
                    </RouterLink>
                </nav>
            </div>
        </div>
    </div>
</template>

<style scoped>
.selector-container {
    max-width: 1200px;
    margin: 0.5rem auto;
    padding: 0 1.5rem;
    text-align: center;
}

h1 {
    font-size: 2.5rem;
    margin-bottom: 2rem;
    color: var(--color-ui-text-primary);
}

.categories-grid-layout {
    display: flex;
    flex-wrap: wrap;
    justify-content: left;
    gap: 1.5rem;
    align-items: flex-start;
}

.category-column{
    flex: 1;
    min-width: 250px;
    max-width: 250px;
}

.category-title {
    font-size: 1.8rem;
    margin-bottom: 1.5rem;
    color: var(--color-ui-primary);
}

.skill-nav {
    display: flex;
    flex-direction: column;
    gap: 1rem;
}

.skill-link {
    display: block;
    padding: 1rem 2rem;
    font-size: 1.5rem;
    text-decoration: none;
    background-color: var(--color-ui-primary);
    color: var(--color-ui-text-inverse);
    border-radius: 8px;
    transition: background-color 0.2s;
}

.skill-link:hover {
    background-color: var(--color-ui-primary-hover);
}
</style>
