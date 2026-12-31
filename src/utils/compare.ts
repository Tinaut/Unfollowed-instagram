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

function usuarioDeItem(item: InstagramRelationshipItem): string | undefined {
  const datos = item?.string_list_data?.[0];
  const href = datos?.href;
  if (typeof href === 'string' && href.trim().length > 0) {
    const ultimo = href.split('?')[0].split('/').filter(Boolean).pop();
    if (ultimo) return ultimo.toLowerCase();
  }

  const nombre = datos?.value ?? item?.title;
  if (typeof nombre === 'string' && nombre.trim().length > 0) {
    return nombre.trim().toLowerCase();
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
  const lista = Array.isArray(json)
    ? json
    : (json?.relationships_following ?? json?.relationships_followers ?? []);

  if (!Array.isArray(lista)) return [];

  const usuarios: string[] = [];
  for (const item of lista) {
    const u = usuarioDeItem(item);
    if (u && !esCuentaEliminada(u) && PATRON_USUARIO_VALIDO.test(u)) {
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
