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

export type ResultadoComparacion = {
  noTeSiguen: string[];
  totalSeguidos: number;
  totalSeguidores: number;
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

function usuarioDeItem(item: InstagramRelationshipItem): string | undefined {
  const datos = item?.string_list_data?.[0];
  if (typeof datos?.href === 'string' && datos.href.trim().length > 0) {
    const desdeHref = extraerUsuarioDeHref(datos.href);
    if (desdeHref) return desdeHref;
  }

  const nombre = datos?.value ?? item?.title;
  if (typeof nombre === 'string' && nombre.trim().length > 0) {
    const limpio = nombre.trim().toLowerCase();
    if (!SEGMENTOS_RESERVADOS.has(limpio) && PATRON_USUARIO_VALIDO.test(limpio)) {
      return limpio;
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

function extraerUsuarios(json: InstagramExportJson): string[] {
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

  const usuarios: string[] = [];
  for (const item of lista) {
    const u = usuarioDeItem(item as InstagramRelationshipItem);
    if (u && !esCuentaEliminada(u)) {
      usuarios.push(u);
    }
  }
  return usuarios;
}

export function compararSeguidores(
  seguidoresJsons: InstagramExportJson[],
  seguidosJsons: InstagramExportJson[]
): ResultadoComparacion {
  const seguidores = new Set<string>();
  for (const json of seguidoresJsons) {
    for (const u of extraerUsuarios(json)) {
      seguidores.add(u);
    }
  }

  const seguidos = new Set<string>();
  for (const json of seguidosJsons) {
    for (const u of extraerUsuarios(json)) {
      seguidos.add(u);
    }
  }

  const noTeSiguen = Array.from(seguidos)
    .filter((u) => !seguidores.has(u))
    .sort((a, b) => a.localeCompare(b));

  return {
    noTeSiguen,
    totalSeguidos: seguidos.size,
    totalSeguidores: seguidores.size,
  };
}
