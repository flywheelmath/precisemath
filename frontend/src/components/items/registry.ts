import type { Component } from 'vue';
import type { InteractionType } from '@/domain/items';
import MultipleChoiceRenderer from './MultipleChoiceRenderer.vue';
import SelectAllRenderer from './SelectAllRenderer.vue';
import NumericalInputRenderer from './NumericalInputRenderer.vue';
import ConstructedResponseEditor from './ConstructedResponseEditor.vue';

export const ITEM_RENDERER_REGISTRY: Partial<Record<InteractionType, Component>> = {
  multiple_choice: MultipleChoiceRenderer,
  select_all: SelectAllRenderer,
  numerical: NumericalInputRenderer,
  constructed_response: ConstructedResponseEditor,
}

export function getItemRenderer(type: InteractionType): Component | null {
  return ITEM_RENDERER_REGISTRY[type] ?? null;
}
