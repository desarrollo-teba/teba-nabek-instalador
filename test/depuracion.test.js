import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as adaptador from '../lib/sistema.js';
test('el diagnóstico redacta la clave incluso en causas nativas y mantiene la pila', () => {
  const clave = 'clave-de-prueba-no-publicar';
  const e = new Error(`Fallo ${clave}`, { cause: new Error(`Detalle ${clave}`) });
  const texto = adaptador.diagnostico(e, clave);
  assert.match(texto, /Error: Fallo \[CLAVE OCULTA\]/);
  assert.match(texto, /Detalle \[CLAVE OCULTA\]/);
  assert.match(texto, /depuracion\.test\.js:/);
  assert.ok(!texto.includes(clave));
});
