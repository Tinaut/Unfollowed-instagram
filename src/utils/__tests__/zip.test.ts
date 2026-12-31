import assert from 'node:assert/strict';
import test from 'node:test';
import JSZip from 'jszip';

import { MAX_ZIP_BYTES, parsearExportacionZip, validarTamanoZip } from '../zip.ts';

test('extrae followers_N.json y following.json desde subcarpetas del ZIP', async () => {
  const zip = new JSZip();
  zip.file(
    'connections/followers_and_following/followers_1.json',
    JSON.stringify([{ string_list_data: [{ value: 'ana' }] }])
  );
  zip.file(
    'connections/followers_and_following/following.json',
    JSON.stringify({ relationships_following: [{ string_list_data: [{ value: 'luis' }] }] })
  );

  const buffer = await zip.generateAsync({ type: 'uint8array' });
  const datos = await parsearExportacionZip(buffer);

  assert.equal(datos.seguidores.length, 1);
  assert.equal(datos.seguidos.length, 1);
  assert.equal(datos.tieneHtml, false);
  assert.equal(datos.archivosEncontrados.length, 2);
});

test('detecta exportaciones en formato HTML', async () => {
  const zip = new JSZip();
  zip.file('connections/followers_and_following/followers_1.html', '<html></html>');
  zip.file('connections/followers_and_following/following.html', '<html></html>');

  const buffer = await zip.generateAsync({ type: 'uint8array' });
  const datos = await parsearExportacionZip(buffer);

  assert.equal(datos.tieneHtml, true);
  assert.equal(datos.seguidores.length, 0);
  assert.equal(datos.seguidos.length, 0);
});

test('rechaza JSON corrupto dentro del ZIP con mensaje claro', async () => {
  const zip = new JSZip();
  zip.file('following.json', '{ invalid json');

  const buffer = await zip.generateAsync({ type: 'uint8array' });
  await assert.rejects(parsearExportacionZip(buffer), /no contiene un JSON válido/);
});

test('validarTamanoZip lanza error si supera el límite', () => {
  assert.doesNotThrow(() => validarTamanoZip(1024));
  assert.throws(() => validarTamanoZip(MAX_ZIP_BYTES + 1), /supera el límite/);
});
