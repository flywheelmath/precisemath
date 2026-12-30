<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  taxonomyApi,
  type Skill,
  type TopicTreeNode,
} from '@/services/itemsApi';

interface Props {
  modelValue: number[];
  topicTree: TopicTreeNode[];
  allowCreate?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  allowCreate: true,
});

const emit = defineEmits<{
  (e: 'update:modelValue', ids: number[]): void;
  (e: 'tree-updated'): void;
}>();

const query = ref('');
const showAddForm = ref(false);
const newTopicName = ref('');
const newSkillTopicId = ref<number | ''>('');
const newSkillName = ref('');
const addError = ref('');

const selectedSkills = computed<Skill[]>(() => {
  const idSet = new Set(props.modelValue);
  return props.topicTree.flatMap((t) => t.skills.filter((s) => idSet.has(s.id)));
});

// Match topic -> show topic + all its child skills
// Match skill -> show parent topic
const matchedGroups = computed<TopicTreeNode[]>(() => {
  const q = query.value.trim().toLowerCase();
  if (!q) return [];

  return props.topicTree.reduce<TopicTreeNode[]>((acc, topic) => {
    const topicHit = topic.name.toLowerCase().includes(q);
    if (topicHit) {
      acc.push(topic);
      return acc;
    }

    const matchingSkills = topic.skills.filter((s) =>
      s.name.toLowerCase().includes(q)
    );
    if (matchingSkills.length) {
      acc.push({ ...topic, skills: matchingSkills });
    }
    return acc;
  }, []);
});

function toggleSkill(skillId: number): void {
  const next = new Set(props.modelValue);
  if (next.has(skillId)) next.delete(skillId);
  else next.add(skillId);
  emit('update:modelValue', Array.from(next));
}

function removeSkill(skillId: number): void {
  emit(
    'update:modelValue',
    props.modelValue.filter((id) => id !== skillId)
  );
}

async function handleCreateTopic(): Promise<void> {
  const name = newTopicName.value.trim();
  if (!name) return;
  addError.value = '';
  try {
    const created = await taxonomyApi.createTopic(name);
    newTopicName.value = '';
    newSkillTopicId.value = created.id;
    emit('tree-updated');
  } catch (err) {
    addError.value = err instanceof Error ? err.message : 'Failed to add topic.';
  }
}

async function handleCreateSkill(): Promise<void> {
  const name = newSkillName.value.trim();
  const topicId = Number(newSkillTopicId.value || props.topicTree[0]?.id);
  if (!name || !topicId) return;
  addError.value = '';
  try {
    const created = await taxonomyApi.createSkill(topicId, name);
    newSkillName.value = '';
    emit('tree-updated');
    if (!props.modelValue.includes(created.id)) {
      emit('update:modelValue', [...props.modelValue, created.id]);
    }
  } catch (err) {
    addError.value = err instanceof Error ? err.message : 'Failed to add skill.';
  }
}
</script>

<template>
  <div class="skill-picker">
    <div v-if="selectedSkills.length" class="chip-row">
      <button
        v-for="sk in selectedSkills"
        :key="sk.id"
        type="button"
        class="pm-btn small chip-selected"
        :title="sk.topic_name"
        @click="removeSkill(sk.id)"
      >
        {{ sk.name }} ×
      </button>
    </div>

    <div class="search-row">
      <input
        v-model="query"
        class="pm-input"
        type="search"
        placeholder="Search topics or skills (e.g. Linear, Graph line)..."
      />
      <button
        v-if="allowCreate"
        type="button"
        class="pm-btn small"
        @click="showAddForm = !showAddForm"
      >
        {{ showAddForm ? 'Hide' : '+ Topic/Skill' }}
      </button>
    </div>

    <div v-if="matchedGroups.length" class="pm-dropdown skill-dropdown">
      <div v-for="topic in matchedGroups" :key="topic.id" class="group">
        <div class="group-title">{{ topic.name }}</div>
        <div class="chip-row">
          <button
            v-for="sk in topic.skills"
            :key="sk.id"
            type="button"
            class="pm-btn small"
            :class="{ 'chip-selected': modelValue.includes(sk.id) }"
            @click="toggleSkill(sk.id)"
          >
            {{ sk.name }}
          </button>
        </div>
      </div>
    </div>
    <p v-else-if="query.trim()" class="pm-muted">No matching topics or skills.</p>

    <div v-if="showAddForm" class="add-box">
      <div class="inline-row">
        <input v-model="newTopicName" class="pm-input" placeholder="New topic..." />
        <button type="button" class="pm-btn small" @click="handleCreateTopic">
          Add Topic
        </button>
      </div>
      <div class="inline-row">
        <select v-model="newSkillTopicId" class="pm-input">
          <option v-for="t in topicTree" :key="t.id" :value="t.id">
            {{ t.name }}
          </option>
        </select>
        <input v-model="newSkillName" class="pm-input" placeholder="New skill..." />
        <button type="button" class="pm-btn small" @click="handleCreateSkill">
          Add Skill
        </button>
      </div>
      <p v-if="addError" class="pm-msg error">{{ addError }}</p>
    </div>
  </div>
</template>

<style scoped>
.skill-picker {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.search-row,
.inline-row {
  display: flex;
  gap: 0.4rem;
  align-items: center;
}

.search-row .pm-input,
.inline-row .pm-input {
  flex: 1;
  min-width: 0;
}

.chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}

.chip-selected {
  border-color: var(--pm-accent);
  color: var(--pm-accent);
}

.skill-dropdown {
  padding: 0.5rem;
  gap: 0.6rem;
}

.group-title {
  font-size: 0.78rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--pm-accent);
  margin-bottom: 0.25rem;
}

.add-box {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  padding: 0.55rem;
  border: 1px dashed var(--pm-border);
  border-radius: var(--pm-radius);
}
</style>
