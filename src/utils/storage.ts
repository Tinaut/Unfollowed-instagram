import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

export type AnalisisGuardado = {
  fechaIso: string;
  seguidores: string[];
  seguidos: string[];
};

export type EstadoGuardado = {
  ignorados: string[];
  ultimoAnalisis?: AnalisisGuardado;
};

const CLAVE_WEB = 'no-me-siguen-estado-v1';
const NOMBRE_ARCHIVO = 'no-me-siguen-estado-v1.json';

const ESTADO_INICIAL: EstadoGuardado = {
  ignorados: [],
};

export async function cargarEstadoGuardado(): Promise<EstadoGuardado> {
  try {
    if (Platform.OS === 'web') {
      const raw = typeof window !== 'undefined' ? window.localStorage.getItem(CLAVE_WEB) : null;
      if (!raw) return ESTADO_INICIAL;
      const parsed = JSON.parse(raw) as Partial<EstadoGuardado>;
      return {
        ignorados: Array.isArray(parsed.ignorados) ? parsed.ignorados : [],
        ultimoAnalisis: parsed.ultimoAnalisis,
      };
    }

    const archivo = new File(Paths.document, NOMBRE_ARCHIVO);
    if (!archivo.exists) return ESTADO_INICIAL;
    const contenido = await archivo.text();
    const parsed = JSON.parse(contenido) as Partial<EstadoGuardado>;
    return {
      ignorados: Array.isArray(parsed.ignorados) ? parsed.ignorados : [],
      ultimoAnalisis: parsed.ultimoAnalisis,
    };
  } catch {
    return ESTADO_INICIAL;
  }
}

export async function guardarEstado(estado: EstadoGuardado): Promise<void> {
  try {
    const serializado = JSON.stringify(estado);
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(CLAVE_WEB, serializado);
      }
      return;
    }

    const archivo = new File(Paths.document, NOMBRE_ARCHIVO);
    archivo.write(serializado);
  } catch {
    // Si falla el guardado local no bloqueamos el flujo principal
  }
}
