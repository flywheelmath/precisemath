import type { Component } from 'vue';
import type { InteractionType } from '@/domain/items';
import MultipleChoiceRenderer from './MultipleChoiceRenderer.vue';
import SelectAllRenderer from './SelectAllRenderer.vue';
import NumericalInputRenderer from './NumericalInputRenderer.vue';
import ConstructedResponseEditor from './ConstructedResponseEditor.vue';

export const ITEM_RENDERERS: Partial<Record<InteractionType, Component>> = {
  mc: MultipleChoiceRenderer,
  sata: SelectAllRenderer,
  numerical: NumericalInputRenderer,
  constructed_response: ConstructedResponseEditor,
}

export function getItemRenderer(interactionType: string): Component | null {
  return ITEM_RENDERERS[interactionType as InteractionType] ?? null;
}
