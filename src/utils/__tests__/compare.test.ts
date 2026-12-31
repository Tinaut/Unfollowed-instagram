import assert from 'node:assert/strict';
import test from 'node:test';

import { calcularCambios, compararSeguidores, ordenarCuentas } from '../compare.ts';

test('calcula noTeSiguen, noSigues, mutuos, deduplica y ordena', () => {
  const seguidores = [
    [
      { string_list_data: [{ href: 'https://www.instagram.com/ana_1', value: 'ana_1', timestamp: 100 }] },
      { string_list_data: [{ href: 'https://www.instagram.com/_u/carlos', value: 'carlos', timestamp: 200 }] },
      { string_list_data: [{ href: 'https://www.instagram.com/fan_1', value: 'fan_1', timestamp: 300 }] },
    ],
  ];

  const seguidos = [
    {
      relationships_following: [
        { string_list_data: [{ href: 'https://www.instagram.com/_u/zoe', value: 'zoe', timestamp: 150 }] },
        { string_list_data: [{ href: 'https://www.instagram.com/ana_1', value: 'ana_1', timestamp: 120 }] },
        { string_list_data: [{ href: 'https://www.instagram.com/bruno', value: 'bruno', timestamp: 250 }] },
        { string_list_data: [{ href: 'https://www.instagram.com/bruno', value: 'bruno', timestamp: 260 }] },
      ],
    },
  ];

  const res = compararSeguidores(seguidores, seguidos);
  assert.deepEqual(
    res.noTeSiguen.map((c) => c.usuario),
    ['bruno', 'zoe']
  );
  assert.deepEqual(
    res.noSigues.map((c) => c.usuario),
    ['carlos', 'fan_1']
  );
  assert.deepEqual(
    res.mutuos.map((c) => c.usuario),
    ['ana_1']
  );
  assert.equal(res.totalSeguidos, 3);
  assert.equal(res.totalSeguidores, 3);
});

test('ordena cuentas por recientes y antiguos usando timestamp', () => {
  const cuentas = [
    { usuario: 'media', timestamp: 200 },
    { usuario: 'antigua', timestamp: 100 },
    { usuario: 'reciente', timestamp: 300 },
  ];

  assert.deepEqual(
    ordenarCuentas(cuentas, 'recientes').map((c) => c.usuario),
    ['reciente', 'media', 'antigua']
  );
  assert.deepEqual(
    ordenarCuentas(cuentas, 'antiguos').map((c) => c.usuario),
    ['antigua', 'media', 'reciente']
  );
});

test('calcularCambios detecta quién dejó de seguir y nuevos seguidores', () => {
  const diff = calcularCambios(['ana', 'carlos', 'nuevo'], ['ana', 'ex_seguidor', 'carlos']);
  assert.deepEqual(diff.dejaronDeSeguir, ['ex_seguidor']);
  assert.deepEqual(diff.nuevosSeguidores, ['nuevo']);
});

test('ignora cuentas eliminadas en español e inglés y usa title como fallback', () => {
  const seguidores = [[]];
  const seguidos = [
    {
      relationships_following: [
        { string_list_data: [{ value: '__deleted__abc123' }] },
        { string_list_data: [{ value: 'cuenta___eliminada_1' }] },
        { string_list_data: [{ value: 'deleted_account_xyz' }] },
        { title: 'UsuarioValido', string_list_data: [{ timestamp: 1700000000 }] },
      ],
    },
  ];

  const res = compararSeguidores(seguidores, seguidos);
  assert.deepEqual(
    res.noTeSiguen.map((c) => c.usuario),
    ['usuariovalido']
  );
  assert.equal(res.noTeSiguen[0].timestamp, 1700000000);
});

test('no extrae dominios ni segmentos reservados como usuarios desde href incompletos', () => {
  const seguidores = [[]];
  const seguidos = [
    {
      relationships_following: [
        { string_list_data: [{ href: 'https://www.instagram.com/' }] },
        { string_list_data: [{ href: 'https://www.instagram.com/_u/' }] },
        { string_list_data: [{ href: 'https://www.instagram.com/cuenta_real/' }] },
      ],
    },
  ];

  const res = compararSeguidores(seguidores, seguidos);
  assert.deepEqual(
    res.noTeSiguen.map((c) => c.usuario),
    ['cuenta_real']
  );
});

test('lanza error si el JSON de Instagram no tiene una estructura reconocida', () => {
  assert.throws(
    () => compararSeguidores([[]], [{ clave_desconocida: [] } as never]),
    /no reconocido/
  );
});
