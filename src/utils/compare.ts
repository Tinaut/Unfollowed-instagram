export type InstagramStringListItem = {
  href?: string;
  value?: string;
  timestamp?: number;
};

export type InstagramRelationshipItem = {
  title?: string;
  string_list_data?: InstagramStringListItem[];
};

export type InstagramExportJson =
  | InstagramRelationshipItem[]
  | {
      relationships_following?: InstagramRelationshipItem[];
      relationships_followers?: InstagramRelationshipItem[];
    };

export type CuentaInstagram = {
  usuario: string;
  timestamp?: number;
};

export type OrdenCuentas = 'az' | 'za' | 'recientes' | 'antiguos';

export type ResultadoComparacion = {
  noTeSiguen: CuentaInstagram[];
  noSigues: CuentaInstagram[];
  mutuos: CuentaInstagram[];
  seguidores: string[];
  seguidos: string[];
  totalSeguidos: number;
  totalSeguidores: number;
};

export type CambiosHistorial = {
  dejaronDeSeguir: string[];
  nuevosSeguidores: string[];
};

const PATRON_USUARIO_VALIDO = /^[a-z0-9._]+$/;
const SEGMENTOS_RESERVADOS = new Set([
  '_u',
  'p',
  'reel',
  'reels',
  'stories',
  'explore',
  'accounts',
  'direct',
  'www.instagram.com',
  'instagram.com',
]);

function extraerUsuarioDeHref(href: string): string | undefined {
  try {
    const url = new URL(href.trim());
    const host = url.hostname.toLowerCase();
    if (host !== 'instagram.com' && !host.endsWith('.instagram.com')) {
      return undefined;
    }
    const segmentos = url.pathname.split('/').filter(Boolean);
    if (segmentos.length === 0) return undefined;

    const candidato = (segmentos[0] === '_u' ? segmentos[1] : segmentos[0])?.toLowerCase();
    if (!candidato || SEGMENTOS_RESERVADOS.has(candidato)) {
      return undefined;
    }
    return PATRON_USUARIO_VALIDO.test(candidato) ? candidato : undefined;
  } catch {
    return undefined;
  }
}

function cuentaDeItem(item: InstagramRelationshipItem): CuentaInstagram | undefined {
  const datos = item?.string_list_data?.[0];
  const timestamp = typeof datos?.timestamp === 'number' && datos.timestamp > 0 ? datos.timestamp : undefined;

  if (typeof datos?.href === 'string' && datos.href.trim().length > 0) {
    const desdeHref = extraerUsuarioDeHref(datos.href);
    if (desdeHref) return { usuario: desdeHref, timestamp };
  }

  const nombre = datos?.value ?? item?.title;
  if (typeof nombre === 'string' && nombre.trim().length > 0) {
    const limpio = nombre.trim().toLowerCase();
    if (!SEGMENTOS_RESERVADOS.has(limpio) && PATRON_USUARIO_VALIDO.test(limpio)) {
      return { usuario: limpio, timestamp };
    }
  }

  return undefined;
}

function esCuentaEliminada(usuario: string): boolean {
  return (
    usuario.startsWith('__deleted__') ||
    usuario.includes('cuenta___eliminada') ||
    usuario.includes('deleted_account') ||
    usuario === 'instagramuser'
  );
}

function extraerCuentas(json: InstagramExportJson): CuentaInstagram[] {
  let lista: unknown;
  if (Array.isArray(json)) {
    lista = json;
  } else if (json && typeof json === 'object') {
    if ('relationships_following' in json) {
      lista = json.relationships_following;
    } else if ('relationships_followers' in json) {
      lista = json.relationships_followers;
    } else {
      throw new Error('Formato de JSON de Instagram no reconocido.');
    }
  } else {
    throw new Error('Formato de JSON de Instagram no reconocido.');
  }

  if (!Array.isArray(lista)) {
    throw new Error('Formato de JSON de Instagram no reconocido.');
  }

  const cuentas: CuentaInstagram[] = [];
  for (const item of lista) {
    const cuenta = cuentaDeItem(item as InstagramRelationshipItem);
    if (cuenta && !esCuentaEliminada(cuenta.usuario)) {
      cuentas.push(cuenta);
    }
  }
  return cuentas;
}

function construirMapaCuentas(jsons: InstagramExportJson[]): Map<string, number | undefined> {
  const mapa = new Map<string, number | undefined>();
  for (const json of jsons) {
    for (const c of extraerCuentas(json)) {
      const previo = mapa.get(c.usuario);
      if (previo === undefined || (c.timestamp !== undefined && c.timestamp < previo)) {
        mapa.set(c.usuario, c.timestamp);
      }
    }
  }
  return mapa;
}

function compararTextoAsc(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function ordenarCuentas(cuentas: CuentaInstagram[], orden: OrdenCuentas): CuentaInstagram[] {
  const copia = [...cuentas];
  switch (orden) {
    case 'az':
      return copia.sort((a, b) => compararTextoAsc(a.usuario, b.usuario));
    case 'za':
      return copia.sort((a, b) => compararTextoAsc(b.usuario, a.usuario));
    case 'recientes':
      return copia.sort(
        (a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0) || compararTextoAsc(a.usuario, b.usuario)
      );
    case 'antiguos':
      return copia.sort(
        (a, b) =>
          (a.timestamp ?? Number.MAX_SAFE_INTEGER) - (b.timestamp ?? Number.MAX_SAFE_INTEGER) ||
          compararTextoAsc(a.usuario, b.usuario)
      );
  }
}

export function compararSeguidores(
  seguidoresJsons: InstagramExportJson[],
  seguidosJsons: InstagramExportJson[]
): ResultadoComparacion {
  const mapaSeguidores = construirMapaCuentas(seguidoresJsons);
  const mapaSeguidos = construirMapaCuentas(seguidosJsons);

  const noTeSiguen: CuentaInstagram[] = [];
  const mutuos: CuentaInstagram[] = [];
  const noSigues: CuentaInstagram[] = [];

  for (const [usuario, timestamp] of mapaSeguidos.entries()) {
    if (mapaSeguidores.has(usuario)) {
      mutuos.push({ usuario, timestamp });
    } else {
      noTeSiguen.push({ usuario, timestamp });
    }
  }

  for (const [usuario, timestamp] of mapaSeguidores.entries()) {
    if (!mapaSeguidos.has(usuario)) {
      noSigues.push({ usuario, timestamp });
    }
  }

  return {
    noTeSiguen: ordenarCuentas(noTeSiguen, 'az'),
    noSigues: ordenarCuentas(noSigues, 'az'),
    mutuos: ordenarCuentas(mutuos, 'az'),
    seguidores: Array.from(mapaSeguidores.keys()),
    seguidos: Array.from(mapaSeguidos.keys()),
    totalSeguidos: mapaSeguidos.size,
    totalSeguidores: mapaSeguidores.size,
  };
}

export function calcularCambios(
  actualSeguidores: string[],
  anteriorSeguidores: string[]
): CambiosHistorial {
  const actualSet = new Set(actualSeguidores);
  const anteriorSet = new Set(anteriorSeguidores);

  const dejaronDeSeguir = anteriorSeguidores
    .filter((u) => !actualSet.has(u))
    .sort((a, b) => a.localeCompare(b));

  const nuevosSeguidores = actualSeguidores
    .filter((u) => !anteriorSet.has(u))
    .sort((a, b) => a.localeCompare(b));

  return { dejaronDeSeguir, nuevosSeguidores };
}

const MESES_ES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export function formatearFechaUnix(timestamp?: number): string | null {
  if (!timestamp || !Number.isFinite(timestamp)) return null;
  const d = new Date(timestamp * 1000);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getDate()} ${MESES_ES[d.getMonth()]} ${d.getFullYear()}`;
}
