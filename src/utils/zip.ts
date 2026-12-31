import JSZip from 'jszip';

import type { InstagramExportJson } from './compare';

export const MAX_ZIP_BYTES = 50 * 1024 * 1024; // 50 MB

export type DatosExportacion = {
  seguidores: InstagramExportJson[];
  seguidos: InstagramExportJson[];
  archivosEncontrados: string[];
  tieneHtml: boolean;
};

export function validarTamanoZip(size?: number): void {
  if (typeof size === 'number' && size > MAX_ZIP_BYTES) {
    const mb = (size / (1024 * 1024)).toFixed(1);
    throw new Error(
      `El ZIP pesa ${mb} MB y supera el límite de 50 MB. Exporta solo "Seguidores y seguidos" en Instagram.`
    );
  }
}

export async function parsearExportacionZip(
  datos: ArrayBuffer | Uint8Array
): Promise<DatosExportacion> {
  validarTamanoZip(datos.byteLength);
  const zip = await JSZip.loadAsync(datos);

  const resultado: DatosExportacion = {
    seguidores: [],
    seguidos: [],
    archivosEncontrados: [],
    tieneHtml: false,
  };

  for (const [ruta, entrada] of Object.entries(zip.files)) {
    if (entrada.dir) continue;

    if (/(^|\/)(followers(_\d+)?|following(_\d+)?)\.html$/i.test(ruta)) {
      resultado.tieneHtml = true;
      continue;
    }

    const esSeguidores = /(^|\/)followers(_\d+)?\.json$/i.test(ruta);
    const esSeguidos = /(^|\/)following(_\d+)?\.json$/i.test(ruta);
    if (!esSeguidores && !esSeguidos) continue;

    const contenido = await entrada.async('string');
    let json: InstagramExportJson;
    try {
      json = JSON.parse(contenido) as InstagramExportJson;
    } catch {
      throw new Error(`El archivo "${ruta}" dentro del ZIP no contiene un JSON válido.`);
    }

    resultado.archivosEncontrados.push(ruta);
    if (esSeguidores) {
      resultado.seguidores.push(json);
    } else {
      resultado.seguidos.push(json);
    }
  }

  return resultado;
}
