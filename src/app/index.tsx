import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { compararSeguidores, type ResultadoComparacion } from '../utils/compare';
import { parsearExportacionZip, validarTamanoZip } from '../utils/zip';

type Estado = { texto: string; error: boolean };

const ACENTO = '#E1306C';

const PALETA = {
  light: {
    fondo: '#FAFAFA',
    superficie: '#FFFFFF',
    borde: '#E5E7EB',
    texto: '#1A1A1A',
    subtexto: '#666666',
    placeholder: '#9CA3AF',
    avatarFondo: '#FDE4EC',
    error: '#C62828',
    flecha: '#BBBBBB',
  },
  dark: {
    fondo: '#111113',
    superficie: '#1C1C1F',
    borde: '#2E2E34',
    texto: '#F5F5F7',
    subtexto: '#A1A1AA',
    placeholder: '#71717A',
    avatarFondo: '#3B1424',
    error: '#F87171',
    flecha: '#71717A',
  },
};

function limpiarCacheArchivo(asset: DocumentPicker.DocumentPickerAsset | null) {
  if (!asset || Platform.OS === 'web') return;
  try {
    const f = new File(asset.uri);
    if (f.exists) f.delete();
  } catch {
    // Ignoramos errores al limpiar la caché temporal
  }
}

async function leerBytesArchivo(asset: DocumentPicker.DocumentPickerAsset): Promise<Uint8Array | ArrayBuffer> {
  try {
    const respuesta = await fetch(asset.uri);
    return await respuesta.arrayBuffer();
  } catch (fetchError) {
    if (Platform.OS !== 'web') {
      return await new File(asset.uri).bytes();
    }
    throw fetchError;
  }
}

export default function Index() {
  const colorScheme = useColorScheme();
  const tema = PALETA[colorScheme === 'dark' ? 'dark' : 'light'];
  const insets = useSafeAreaInsets();

  const [archivo, setArchivo] = useState<DocumentPicker.DocumentPickerAsset | null>(null);
  const [resultado, setResultado] = useState<ResultadoComparacion | null>(null);
  const [busqueda, setBusqueda] = useState('');
  const [cargando, setCargando] = useState(false);
  const [estado, setEstado] = useState<Estado>({
    texto: 'Elige el ZIP que descargaste de Instagram.',
    error: false,
  });

  const filtrados = useMemo(() => {
    if (!resultado) return [];
    const q = busqueda.trim().toLowerCase().replace(/^@/, '');
    if (!q) return resultado.noTeSiguen;
    return resultado.noTeSiguen.filter((u) => u.includes(q));
  }, [resultado, busqueda]);

  const elegirZip = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['application/zip', 'application/x-zip-compressed', '*/*'],
        copyToCacheDirectory: true,
      });
      if (res.canceled) return;

      const elegido = res.assets[0];
      if (!elegido.name.toLowerCase().endsWith('.zip')) {
        setArchivo(null);
        setResultado(null);
        setEstado({ texto: 'Ese archivo no es un .zip.', error: true });
        return;
      }

      validarTamanoZip(elegido.size);

      limpiarCacheArchivo(archivo);
      setArchivo(elegido);
      setResultado(null);
      setBusqueda('');
      setEstado({ texto: `Archivo elegido: ${elegido.name}`, error: false });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      setArchivo(null);
      setResultado(null);
      setEstado({ texto: msg, error: true });
    }
  };

  const comparar = async () => {
    if (!archivo) return;
    try {
      setCargando(true);
      setEstado({ texto: 'Leyendo el ZIP...', error: false });
      validarTamanoZip(archivo.size);

      const bytes = await leerBytesArchivo(archivo);
      const datos = await parsearExportacionZip(bytes);

      if (datos.seguidos.length === 0 && datos.seguidores.length === 0 && datos.tieneHtml) {
        setResultado(null);
        setEstado({
          texto: 'Tu exportación está en formato HTML. Descárgala de Instagram en formato JSON.',
          error: true,
        });
        return;
      }

      if (datos.seguidos.length === 0) {
        setResultado(null);
        setEstado({ texto: 'No encontré following.json dentro del ZIP.', error: true });
        return;
      }

      if (datos.seguidores.length === 0) {
        setResultado(null);
        setEstado({
          texto: 'No encontré followers_N.json en el ZIP, así que no puedo comparar.',
          error: true,
        });
        return;
      }

      const comp = compararSeguidores(datos.seguidores, datos.seguidos);
      setResultado(comp);
      setBusqueda('');
      setEstado({ texto: 'Comparación lista.', error: false });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      setResultado(null);
      setEstado({ texto: 'Error al comparar: ' + msg, error: true });
    } finally {
      setCargando(false);
    }
  };

  const limpiar = () => {
    limpiarCacheArchivo(archivo);
    setArchivo(null);
    setResultado(null);
    setBusqueda('');
    setEstado({ texto: 'Elige el ZIP que descargaste de Instagram.', error: false });
  };

  const abrirPerfil = async (usuario: string) => {
    const url = `https://instagram.com/${encodeURIComponent(usuario)}`;
    try {
      await Linking.openURL(url);
    } catch {
      setEstado({ texto: `No se pudo abrir el perfil de @${usuario}.`, error: true });
    }
  };

  return (
    <View
      style={[
        styles.pantalla,
        {
          backgroundColor: tema.fondo,
          paddingTop: insets.top + 20,
        },
      ]}>
      <View style={styles.cabecera}>
        <View style={styles.cabeceraFila}>
          <Text style={[styles.titulo, { color: tema.texto }]}>¿Quién no me sigue?</Text>
          {(archivo || resultado) && !cargando && (
            <Pressable onPress={limpiar} style={styles.botonLimpiar}>
              <Text style={styles.textoLimpiar}>Limpiar</Text>
            </Pressable>
          )}
        </View>
        <Text style={[styles.subtitulo, { color: tema.subtexto }]}>
          Descubre a quién sigues en Instagram que no te sigue de vuelta.
        </Text>
      </View>

      <View style={styles.botones}>
        <Pressable
          style={({ pressed }) => [
            styles.boton,
            styles.botonSecundario,
            { backgroundColor: tema.superficie },
            pressed && styles.pulsado,
          ]}
          onPress={elegirZip}
          disabled={cargando}>
          <Text style={styles.textoSecundario}>1. Elegir ZIP</Text>
        </Pressable>

        <Pressable
          style={({ pressed }) => [
            styles.boton,
            styles.botonPrincipal,
            (!archivo || cargando) && styles.desactivado,
            pressed && styles.pulsado,
          ]}
          onPress={comparar}
          disabled={!archivo || cargando}>
          {cargando ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.textoPrincipal}>2. Comparar</Text>
          )}
        </Pressable>
      </View>

      <Text style={[styles.estado, { color: estado.error ? tema.error : tema.subtexto }]}>
        {estado.texto}
      </Text>

      {resultado && (
        <>
          <View style={[styles.resumen, { backgroundColor: tema.superficie, borderColor: tema.borde }]}>
            <Text style={styles.numero}>{resultado.noTeSiguen.length}</Text>
            <Text style={[styles.resumenTexto, { color: tema.subtexto }]}>
              {resultado.noTeSiguen.length === 1
                ? 'cuenta no te sigue de vuelta'
                : 'cuentas no te siguen de vuelta'}
            </Text>
            <Text style={[styles.estadisticas, { color: tema.subtexto }]}>
              Seguidos: {resultado.totalSeguidos} · Seguidores: {resultado.totalSeguidores}
            </Text>
          </View>

          {resultado.noTeSiguen.length > 0 && (
            <TextInput
              style={[
                styles.buscador,
                {
                  backgroundColor: tema.superficie,
                  borderColor: tema.borde,
                  color: tema.texto,
                },
              ]}
              placeholder="Buscar por @usuario..."
              placeholderTextColor={tema.placeholder}
              value={busqueda}
              onChangeText={setBusqueda}
              autoCapitalize="none"
              autoCorrect={false}
              clearButtonMode="while-editing"
            />
          )}
        </>
      )}

      <FlatList
        data={filtrados}
        keyExtractor={(u) => u}
        contentContainerStyle={[styles.lista, { paddingBottom: insets.bottom + 24 }]}
        ListEmptyComponent={
          resultado ? (
            <Text style={[styles.vacio, { color: tema.subtexto }]}>
              {resultado.noTeSiguen.length === 0
                ? '¡Genial! Todas las cuentas que sigues te siguen de vuelta.'
                : 'Ninguna cuenta coincide con tu búsqueda.'}
            </Text>
          ) : undefined
        }
        renderItem={({ item }) => (
          <Pressable
            style={({ pressed }) => [
              styles.tarjeta,
              { backgroundColor: tema.superficie, borderColor: tema.borde },
              pressed && styles.pulsado,
            ]}
            onPress={() => abrirPerfil(item)}>
            <View style={[styles.avatar, { backgroundColor: tema.avatarFondo }]}>
              <Text style={styles.inicial}>{item.charAt(0).toUpperCase()}</Text>
            </View>
            <Text style={[styles.usuario, { color: tema.texto }]} numberOfLines={1}>
              @{item}
            </Text>
            <Text style={[styles.flecha, { color: tema.flecha }]}>›</Text>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, paddingHorizontal: 20 },
  cabecera: { marginBottom: 20 },
  cabeceraFila: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  titulo: { fontSize: 28, fontWeight: '800' },
  botonLimpiar: { paddingVertical: 6, paddingHorizontal: 10 },
  textoLimpiar: { color: ACENTO, fontWeight: '600', fontSize: 14 },
  subtitulo: { fontSize: 15, marginTop: 6, lineHeight: 21 },

  botones: { flexDirection: 'row', gap: 12 },
  boton: { flex: 1, paddingVertical: 14, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  botonPrincipal: { backgroundColor: ACENTO },
  botonSecundario: { borderWidth: 1.5, borderColor: ACENTO },
  textoPrincipal: { color: '#fff', fontWeight: '700', fontSize: 16 },
  textoSecundario: { color: ACENTO, fontWeight: '700', fontSize: 16 },
  desactivado: { opacity: 0.4 },
  pulsado: { opacity: 0.7 },

  estado: { marginTop: 14, fontSize: 14 },

  resumen: {
    marginTop: 18,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  numero: { fontSize: 44, fontWeight: '800', color: ACENTO },
  resumenTexto: { fontSize: 15, marginTop: 2 },
  estadisticas: { fontSize: 13, marginTop: 8 },

  buscador: {
    marginTop: 14,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
  },

  lista: { paddingTop: 14, gap: 10 },
  vacio: { textAlign: 'center', marginTop: 24, fontSize: 15, lineHeight: 22 },
  tarjeta: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inicial: { color: ACENTO, fontWeight: '800', fontSize: 16 },
  usuario: { flex: 1, marginLeft: 12, fontSize: 16, fontWeight: '500' },
  flecha: { fontSize: 24 },
});
