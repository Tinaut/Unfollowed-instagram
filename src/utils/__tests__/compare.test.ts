import assert from 'node:assert/strict';
import test from 'node:test';

import { compararSeguidores } from '../compare.ts';

test('calcula quién no te sigue, deduplica y ordena alfabéticamente', () => {
  const seguidores = [
    [
      { string_list_data: [{ href: 'https://www.instagram.com/ana_1', value: 'ana_1' }] },
      { string_list_data: [{ href: 'https://www.instagram.com/_u/carlos', value: 'carlos' }] },
    ],
  ];

  const seguidos = [
    {
      relationships_following: [
        { string_list_data: [{ href: 'https://www.instagram.com/_u/zoe', value: 'zoe' }] },
        { string_list_data: [{ href: 'https://www.instagram.com/ana_1', value: 'ana_1' }] },
        { string_list_data: [{ href: 'https://www.instagram.com/bruno', value: 'bruno' }] },
        { string_list_data: [{ href: 'https://www.instagram.com/bruno', value: 'bruno' }] },
      ],
    },
  ];

  const res = compararSeguidores(seguidores, seguidos);
  assert.deepEqual(res.noTeSiguen, ['bruno', 'zoe']);
  assert.equal(res.totalSeguidos, 3);
  assert.equal(res.totalSeguidores, 2);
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
  assert.deepEqual(res.noTeSiguen, ['usuariovalido']);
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
  assert.deepEqual(res.noTeSiguen, ['cuenta_real']);
});

test('lanza error si el JSON de Instagram no tiene una estructura reconocida', () => {
  assert.throws(
    () => compararSeguidores([[]], [{ clave_desconocida: [] } as never]),
    /no reconocido/
  );
});
