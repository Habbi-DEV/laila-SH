import { test } from 'node:test';
import assert from 'node:assert/strict';
import { descriptionIn } from '../src/lib/description.ts';

test('chaque langue montre son paragraphe, une langue seule montre tout', () => {
  const both = 'حذاء JOIA أنيق.\n\nBottine JOIA élégante.';
  assert.equal(descriptionIn('ar', both), 'حذاء JOIA أنيق.');
  assert.equal(descriptionIn('fr', both), 'Bottine JOIA élégante.');
  assert.equal(descriptionIn('ar', 'Modèle Français\r\n\r\nTalon bas'), 'Modèle Français\n\nTalon bas');
  assert.equal(descriptionIn('fr'), '');
});
