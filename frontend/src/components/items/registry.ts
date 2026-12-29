import type { Component } from 'vue';
import type { InteractionType } from '@/domain/items';
import MultipleChoiceRenderer from './MultipleChoiceRenderer.vue';
import SelectAllRenderer from './SelectAllRenderer.vue';
import NumericalInputRenderer from './NumericalInputRenderer.vue';
import ConstructedResponseRenderer from './ConstructedResponseRenderer.vue';

export const ITEM_RENDERER_REGISTRY: Partial<Record<InteractionType, Component>> = {
  mc: MultipleChoiceRenderer,
  sata: SelectAllRenderer,
  numerical: NumericalInputRenderer,
  constructed_response: ConstructedResponseRenderer,
}

export function getItemRenderer(type: InteractionType): Component | null {
  return ITEM_RENDERER_REGISTRY[type] ?? null;
}
