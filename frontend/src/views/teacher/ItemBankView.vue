<script setup lang="ts">
import { onMounted, ref } from 'vue';
import {
  standardsApi,
  taxonomyApi,
  type ItemRecord,
  type StandardChip,
  type TopicTreeNode,
} from '@/services/itemsApi';
import ItemEditorPanel from '@/components/items/ItemEditorPanel.vue';
import ItemSearchPanel from '@/components/items/ItemSearchPanel.vue';

const topicTree = ref<TopicTreeNode[]>([]);
const standards = ref<StandardChip[]>([]);

const activeView = ref<'search' | 'editor'>('search');
const activeItem = ref<ItemRecord | null>(null);
const isClone = ref(false);
const searchRef = ref<InstanceType<typeof ItemSearchPanel> | null>(null);

async function loadTree(): Promise<void> {
  topicTree.value = await taxonomyApi.getTree();
}

async function loadReferenceData(): Promise<void> {
  const [tree, stds] = await Promise.all([
    taxonomyApi.getTree(),
    standardsApi.list(),
  ]);
  topicTree.value = tree;
  standards.value = stds;
}

function openCreate(): void {
  activeItem.value = null;
  isClone.value = false;
  activeView.value = 'editor';
}

function openEdit(item: ItemRecord): void {
  activeItem.value = item;
  isClone.value = false;
  activeView.value = 'editor';
}

function openClone(item: ItemRecord): void {
  activeItem.value = item;
  isClone.value = true;
  activeView.value = 'editor';
}

function handleSaved(): void {
  activeView.value = 'search';
  activeItem.value = null;
  isClone.value = false;
  void searchRef.value?.reload();
}

onMounted(() => {
  void loadReferenceData();
});
</script>

<template>
  <main class="pm-shell">
    <ItemSearchPanel
      v-if="activeView === 'search'"
      ref="searchRef"
      mode="crud"
      :topic-tree="topicTree"
      :standards="standards"
      @create="openCreate"
      @edit="openEdit"
      @clone="openClone"
    />

    <ItemEditorPanel
      v-else
      :item="activeItem"
      :is-clone="isClone"
      :topic-tree="topicTree"
      :standards="standards"
      @tree-updated="loadTree"
      @saved="handleSaved"
      @cancel="activeView = 'search'"
    />
  </main>
</template>
