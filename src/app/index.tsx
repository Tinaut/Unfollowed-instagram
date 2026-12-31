import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Linking,
  Modal,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  calcularCambios,
  compararSeguidores,
  formatearFechaUnix,
  ordenarCuentas,
  type CambiosHistorial,
  type CuentaInstagram,
  type OrdenCuentas,
  type ResultadoComparacion,
} from '../utils/compare';
import { cargarEstadoGuardado, guardarEstado, type EstadoGuardado } from '../utils/storage';
import { parsearExportacionZip, validarTamanoZip } from '../utils/zip';

type Pestana = 'noTeSiguen' | 'noSigues' | 'mutuos' | 'ignorados';
type EstadoMensaje = { texto: string; error: boolean };

const ACENTO = '#E1306C';
const URL_CENTRO_CUENTAS = 'https://accountscenter.instagram.com/info_and_permissions/dyi/';

const PALETA = {
  light: {
    fondo: '#F7F7F9',
    superficie: '#FFFFFF',
    superficieSecundaria: '#EFEFF4',
    borde: '#E5E7EB',
    texto: '#111827',
    subtexto: '#6B7280',
    placeholder: '#9CA3AF',
    avatarFondo: '#FDE4EC',
    exitoFondo: '#ECFDF5',
    exitoTexto: '#047857',
    avisoFondo: '#FFF1F2',
    error: '#C62828',
    flecha: '#9CA3AF',
  },
  dark: {
    fondo: '#0E0E11',
    superficie: '#1A1A1F',
    superficieSecundaria: '#25252C',
    borde: '#2E2E36',
    texto: '#F9FAFB',
    subtexto: '#A1A1AA',
    placeholder: '#71717A',
    avatarFondo: '#3B1424',
    exitoFondo: '#064E3B',
    exitoTexto: '#6EE7B7',
    avisoFondo: '#2A121B',
    error: '#F87171',
    flecha: '#71717A',
  },
};

type Tema = (typeof PALETA)['light'];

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

type TarjetaCuentaProps = {
  item: CuentaInstagram;
  tema: Tema;
  pestana: Pestana;
  esIgnorado: boolean;
  onAbrir: (usuario: string) => void;
  onToggleIgnorar: (usuario: string) => void;
};

const TarjetaCuenta = memo(function TarjetaCuenta({
  item,
  tema,
  pestana,
  esIgnorado,
  onAbrir,
  onToggleIgnorar,
}: TarjetaCuentaProps) {
  const fecha = formatearFechaUnix(item.timestamp);

  return (
    <View style={[styles.tarjeta, { backgroundColor: tema.superficie, borderColor: tema.borde }]}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`Abrir perfil de @${item.usuario} en Instagram`}
        style={({ pressed }) => [styles.tarjetaPrincipal, pressed && styles.pulsado]}
        onPress={() => onAbrir(item.usuario)}>
        <View style={[styles.avatar, { backgroundColor: tema.avatarFondo }]}>
          <Text style={styles.inicial}>{item.usuario.charAt(0).toUpperCase()}</Text>
        </View>
        <View style={styles.infoUsuario}>
          <Text style={[styles.usuario, { color: tema.texto }]} numberOfLines={1}>
            @{item.usuario}
          </Text>
          {fecha && (
            <Text style={[styles.fechaTexto, { color: tema.subtexto }]}>
              {pestana === 'noSigues' ? `Te sigue desde ${fecha}` : `Desde ${fecha}`}
            </Text>
          )}
        </View>
        <Text style={[styles.flecha, { color: tema.flecha }]}>↗</Text>
      </Pressable>

      {(pestana === 'noTeSiguen' || pestana === 'ignorados') && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            esIgnorado ? `Restaurar a @${item.usuario}` : `Ignorar a @${item.usuario}`
          }
          onPress={() => onToggleIgnorar(item.usuario)}
          style={[styles.botonIgnorar, { backgroundColor: tema.superficieSecundaria }]}>
          <Text style={[styles.textoIgnorar, { color: tema.subtexto }]}>
            {esIgnorado ? 'Restaurar' : 'Ignorar'}
          </Text>
        </Pressable>
      )}
    </View>
  );
});

export default function Index() {
  const colorScheme = useColorScheme();
  const tema = PALETA[colorScheme === 'dark' ? 'dark' : 'light'];
  const insets = useSafeAreaInsets();

  const [estadoGuardado, setEstadoGuardado] = useState<EstadoGuardado>({ ignorados: [] });
  const [resultado, setResultado] = useState<ResultadoComparacion | null>(null);
  const [cambios, setCambios] = useState<CambiosHistorial | null>(null);
  const [nombreZip, setNombreZip] = useState<string | null>(null);

  const [pestana, setPestana] = useState<Pestana>('noTeSiguen');
  const [orden, setOrden] = useState<OrdenCuentas>('az');
  const [busqueda, setBusqueda] = useState('');
  const [cargando, setCargando] = useState(false);
  const [mostrarGuia, setMostrarGuia] = useState(false);
  const [mostrarDetalleCambios, setMostrarDetalleCambios] = useState(false);
  const [estado, setEstado] = useState<EstadoMensaje | null>(null);

  useEffect(() => {
    cargarEstadoGuardado().then(setEstadoGuardado);
  }, []);

  const ignoradosSet = useMemo(() => new Set(estadoGuardado.ignorados), [estadoGuardado.ignorados]);

  const cuentasOrdenadas = useMemo<CuentaInstagram[]>(() => {
    if (!resultado) return [];
    let base: CuentaInstagram[];
    switch (pestana) {
      case 'noTeSiguen':
        base = resultado.noTeSiguen.filter((c) => !ignoradosSet.has(c.usuario));
        break;
      case 'noSigues':
        base = resultado.noSigues;
        break;
      case 'mutuos':
        base = resultado.mutuos;
        break;
      case 'ignorados':
        base = resultado.noTeSiguen.filter((c) => ignoradosSet.has(c.usuario));
        break;
    }
    return ordenarCuentas(base, orden);
  }, [resultado, pestana, orden, ignoradosSet]);

  const listaVisible = useMemo(() => {
    const q = busqueda.trim().toLowerCase().replace(/^@/, '');
    if (!q) return cuentasOrdenadas;
    return cuentasOrdenadas.filter((c) => c.usuario.includes(q));
  }, [cuentasOrdenadas, busqueda]);

  const contarNoTeSiguenActivos = useMemo(() => {
    if (!resultado) return 0;
    return resultado.noTeSiguen.filter((c) => !ignoradosSet.has(c.usuario)).length;
  }, [resultado, ignoradosSet]);

  const contarIgnoradosEnResultado = useMemo(() => {
    if (!resultado) return 0;
    return resultado.noTeSiguen.filter((c) => ignoradosSet.has(c.usuario)).length;
  }, [resultado, ignoradosSet]);

  const elegirYAnalizarZip = async () => {
    let elegido: DocumentPicker.DocumentPickerAsset | null = null;
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['application/zip', 'application/x-zip-compressed', '*/*'],
        copyToCacheDirectory: true,
      });
      if (res.canceled) return;

      elegido = res.assets[0];
      if (!elegido.name.toLowerCase().endsWith('.zip')) {
        setEstado({ texto: 'Ese archivo no es un .zip.', error: true });
        return;
      }

      setCargando(true);
      setEstado({ texto: `Analizando ${elegido.name}...`, error: false });
      validarTamanoZip(elegido.size);

      // Cedemos un frame para que el spinner se pinte antes de procesar el ZIP
      await new Promise((r) => setTimeout(r, 0));

      const bytes = await leerBytesArchivo(elegido);
      const datos = await parsearExportacionZip(bytes);

      if (datos.seguidos.length === 0 && datos.seguidores.length === 0 && datos.tieneHtml) {
        setEstado({
          texto: 'Tu exportación está en formato HTML. Descárgala de Instagram en formato JSON.',
          error: true,
        });
        return;
      }

      if (datos.seguidos.length === 0) {
        setEstado({ texto: 'No encontré following.json dentro del ZIP.', error: true });
        return;
      }

      if (datos.seguidores.length === 0) {
        setEstado({
          texto: 'No encontré followers_N.json en el ZIP, así que no puedo comparar.',
          error: true,
        });
        return;
      }

      const comp = compararSeguidores(datos.seguidores, datos.seguidos);
      const previo = estadoGuardado.ultimoAnalisis;
      const diff = previo ? calcularCambios(comp.seguidores, previo.seguidores) : null;

      const nuevoEstado: EstadoGuardado = {
        ...estadoGuardado,
        ultimoAnalisis: {
          fechaIso: new Date().toISOString(),
          seguidores: comp.seguidores,
          seguidos: comp.seguidos,
        },
      };

      setEstadoGuardado(nuevoEstado);
      setResultado(comp);
      setCambios(diff);
      setNombreZip(elegido.name);
      setPestana('noTeSiguen');
      setBusqueda('');
      setMostrarDetalleCambios(false);
      setEstado(null);

      // Guardamos en segundo plano para no retrasar el pintado de resultados
      void guardarEstado(nuevoEstado);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      setEstado({ texto: msg, error: true });
    } finally {
      limpiarCacheArchivo(elegido);
      setCargando(false);
    }
  };

  const toggleIgnorar = useCallback(
    (usuario: string) => {
      setEstadoGuardado((prev) => {
        const yaIgnorado = prev.ignorados.includes(usuario);
        const nuevosIgnorados = yaIgnorado
          ? prev.ignorados.filter((u) => u !== usuario)
          : [...prev.ignorados, usuario];

        const nuevoEstado: EstadoGuardado = {
          ...prev,
          ignorados: nuevosIgnorados,
        };
        void guardarEstado(nuevoEstado);
        return nuevoEstado;
      });
    },
    []
  );

  const limpiarVista = () => {
    setResultado(null);
    setCambios(null);
    setNombreZip(null);
    setBusqueda('');
    setEstado(null);
  };

  const compartirLista = async () => {
    if (listaVisible.length === 0) return;
    const tituloPestana: Record<Pestana, string> = {
      noTeSiguen: 'No me siguen de vuelta',
      noSigues: 'No sigo de vuelta',
      mutuos: 'Seguidores mutuos',
      ignorados: 'Cuentas ignoradas',
    };
    const texto =
      `${tituloPestana[pestana]} (${listaVisible.length}):\n` +
      listaVisible.map((c) => `@${c.usuario}`).join('\n');
    try {
      await Share.share({ message: texto });
    } catch {
      // Usuario canceló o plataforma no soporta compartir
    }
  };

  const abrirUrl = useCallback(async (url: string, errorTexto: string) => {
    try {
      await Linking.openURL(url);
    } catch {
      setEstado({ texto: errorTexto, error: true });
    }
  }, []);

  const abrirPerfil = useCallback(
    (usuario: string) => {
      void abrirUrl(
        `https://instagram.com/${encodeURIComponent(usuario)}`,
        `No se pudo abrir el perfil de @${usuario}.`
      );
    },
    [abrirUrl]
  );

  const renderItem = useCallback(
    ({ item }: { item: CuentaInstagram }) => (
      <TarjetaCuenta
        item={item}
        tema={tema}
        pestana={pestana}
        esIgnorado={ignoradosSet.has(item.usuario)}
        onAbrir={abrirPerfil}
        onToggleIgnorar={toggleIgnorar}
      />
    ),
    [tema, pestana, ignoradosSet, abrirPerfil, toggleIgnorar]
  );

  const headerLista = useMemo(() => {
    if (!resultado) return undefined;

    const hayCambios =
      cambios && (cambios.dejaronDeSeguir.length > 0 || cambios.nuevosSeguidores.length > 0);

    return (
      <View style={styles.headerLista}>
        <View style={[styles.resumen, { backgroundColor: tema.superficie, borderColor: tema.borde }]}>
          <Text style={styles.numero}>{contarNoTeSiguenActivos}</Text>
          <Text style={[styles.resumenTexto, { color: tema.subtexto }]}>
            {contarNoTeSiguenActivos === 1
              ? 'cuenta no te sigue de vuelta'
              : 'cuentas no te siguen de vuelta'}
          </Text>
          <Text style={[styles.estadisticas, { color: tema.subtexto }]}>
            Seguidos: {resultado.totalSeguidos} · Seguidores: {resultado.totalSeguidores}
            {nombreZip ? ` · ${nombreZip}` : ''}
          </Text>
        </View>

        {hayCambios && cambios && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Ver novedades desde el último análisis"
            onPress={() => setMostrarDetalleCambios((v) => !v)}
            style={[styles.bannerCambios, { backgroundColor: tema.avisoFondo, borderColor: ACENTO }]}>
            <Text style={[styles.bannerTitulo, { color: tema.texto }]}>
              Desde tu último ZIP: {cambios.dejaronDeSeguir.length} dejaron de seguirte ·{' '}
              {cambios.nuevosSeguidores.length} nuevos
            </Text>
            <Text style={styles.bannerAccion}>
              {mostrarDetalleCambios ? 'Ocultar detalle ▲' : 'Ver quiénes ▼'}
            </Text>
            {mostrarDetalleCambios && (
              <View style={styles.detalleCambios}>
                {cambios.dejaronDeSeguir.length > 0 && (
                  <Text style={[styles.detalleTexto, { color: tema.error }]}>
                    Dejaron de seguirte: {cambios.dejaronDeSeguir.map((u) => `@${u}`).join(', ')}
                  </Text>
                )}
                {cambios.nuevosSeguidores.length > 0 && (
                  <Text style={[styles.detalleTexto, { color: tema.exitoTexto }]}>
                    Nuevos seguidores: {cambios.nuevosSeguidores.map((u) => `@${u}`).join(', ')}
                  </Text>
                )}
              </View>
            )}
          </Pressable>
        )}

        <View style={styles.pestanasFila}>
          {(
            [
              { id: 'noTeSiguen', label: `No te siguen (${contarNoTeSiguenActivos})` },
              { id: 'noSigues', label: `Fans (${resultado.noSigues.length})` },
              { id: 'mutuos', label: `Mutuos (${resultado.mutuos.length})` },
              ...(contarIgnoradosEnResultado > 0
                ? [{ id: 'ignorados' as const, label: `Ignorados (${contarIgnoradosEnResultado})` }]
                : []),
            ] as { id: Pestana; label: string }[]
          ).map((tab) => {
            const activa = pestana === tab.id;
            return (
              <Pressable
                key={tab.id}
                accessibilityRole="tab"
                accessibilityState={{ selected: activa }}
                onPress={() => setPestana(tab.id)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: activa ? ACENTO : tema.superficieSecundaria,
                  },
                ]}>
                <Text style={[styles.chipTexto, { color: activa ? '#fff' : tema.texto }]}>
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    );
  }, [
    resultado,
    cambios,
    tema,
    contarNoTeSiguenActivos,
    contarIgnoradosEnResultado,
    nombreZip,
    mostrarDetalleCambios,
    pestana,
  ]);

  return (
    <View style={[styles.pantalla, { backgroundColor: tema.fondo, paddingTop: insets.top + 14 }]}>
      <View style={styles.barraSuperior}>
        <Text style={[styles.titulo, { color: tema.texto }]}>¿Quién no me sigue?</Text>
        {resultado && (
          <View style={styles.accionesBarra}>
            {listaVisible.length > 0 && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Compartir lista"
                onPress={compartirLista}
                style={styles.botonTexto}>
                <Text style={styles.textoAcento}>Compartir</Text>
              </Pressable>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Elegir otro ZIP"
              onPress={elegirYAnalizarZip}
              disabled={cargando}
              style={styles.botonTexto}>
              <Text style={styles.textoAcento}>Nuevo ZIP</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Limpiar resultados"
              onPress={limpiarVista}
              disabled={cargando}
              style={styles.botonTexto}>
              <Text style={[styles.textoSecundarioAccion, { color: tema.subtexto }]}>Limpiar</Text>
            </Pressable>
          </View>
        )}
      </View>

      {estado && (
        <View
          style={[
            styles.alerta,
            {
              backgroundColor: estado.error ? tema.avisoFondo : tema.superficie,
              borderColor: estado.error ? tema.error : tema.borde,
            },
          ]}>
          {cargando && <ActivityIndicator size="small" color={ACENTO} style={styles.spinner} />}
          <Text style={[styles.estadoTexto, { color: estado.error ? tema.error : tema.texto }]}>
            {estado.texto}
          </Text>
        </View>
      )}

      {!resultado ? (
        <View style={styles.bienvenidaContenedor}>
          <View style={[styles.tarjetaBienvenida, { backgroundColor: tema.superficie, borderColor: tema.borde }]}>
            <View style={[styles.badgePrivacidad, { backgroundColor: tema.exitoFondo }]}>
              <Text style={[styles.badgeTexto, { color: tema.exitoTexto }]}>
                100% local · Sin usuario ni contraseña
              </Text>
            </View>

            <Text style={[styles.bienvenidaTitulo, { color: tema.texto }]}>
              Analiza tu exportación de Instagram en un clic
            </Text>
            <Text style={[styles.bienvenidaDesc, { color: tema.subtexto }]}>
              Selecciona el archivo .zip que descargaste de Instagram en formato JSON y descubre al
              instante quién no te sigue, tus fans y tus cambios respecto al último análisis.
            </Text>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Elegir ZIP de Instagram"
              accessibilityHint="Abre el selector de archivos para analizar tu exportación"
              style={({ pressed }) => [
                styles.botonPrincipalGrande,
                cargando && styles.desactivado,
                pressed && styles.pulsado,
              ]}
              onPress={elegirYAnalizarZip}
              disabled={cargando}>
              {cargando ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.textoPrincipalGrande}>Elegir ZIP de Instagram</Text>
              )}
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cómo consigo mi ZIP de Instagram"
              onPress={() => setMostrarGuia(true)}
              style={styles.botonGuia}>
              <Text style={styles.textoAcento}>¿Cómo descargo mi ZIP de Instagram?</Text>
            </Pressable>

            {estadoGuardado.ultimoAnalisis && (
              <Text style={[styles.infoGuardada, { color: tema.subtexto }]}>
                Último análisis guardado:{' '}
                {new Date(estadoGuardado.ultimoAnalisis.fechaIso).toLocaleDateString('es-ES')}
                {estadoGuardado.ignorados.length > 0
                  ? ` · ${estadoGuardado.ignorados.length} ignorados`
                  : ''}
              </Text>
            )}
          </View>
        </View>
      ) : (
        <>
          <View style={styles.controlesBusqueda}>
            <TextInput
              accessibilityLabel="Buscar por nombre de usuario"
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

            <View style={styles.ordenFila}>
              {(
                [
                  { id: 'az', label: 'A–Z' },
                  { id: 'za', label: 'Z–A' },
                  { id: 'recientes', label: 'Recientes' },
                  { id: 'antiguos', label: 'Antiguos' },
                ] as { id: OrdenCuentas; label: string }[]
              ).map((op) => {
                const activo = orden === op.id;
                return (
                  <Pressable
                    key={op.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: activo }}
                    onPress={() => setOrden(op.id)}
                    style={[
                      styles.ordenChip,
                      {
                        borderColor: activo ? ACENTO : tema.borde,
                        backgroundColor: tema.superficie,
                      },
                    ]}>
                    <Text style={[styles.ordenTexto, { color: activo ? ACENTO : tema.subtexto }]}>
                      {op.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <FlatList
            data={listaVisible}
            keyExtractor={(item) => item.usuario}
            ListHeaderComponent={headerLista}
            renderItem={renderItem}
            initialNumToRender={15}
            maxToRenderPerBatch={20}
            windowSize={7}
            removeClippedSubviews={Platform.OS === 'android'}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[styles.lista, { paddingBottom: insets.bottom + 24 }]}
            ListEmptyComponent={
              <Text style={[styles.vacio, { color: tema.subtexto }]}>
                {cuentasOrdenadas.length === 0
                  ? pestana === 'noTeSiguen'
                    ? '¡Genial! Todas las cuentas activas que sigues te siguen de vuelta.'
                    : 'No hay cuentas en esta categoría.'
                  : 'Ninguna cuenta coincide con tu búsqueda.'}
              </Text>
            }
          />
        </>
      )}

      <Modal
        visible={mostrarGuia}
        animationType="slide"
        transparent
        onRequestClose={() => setMostrarGuia(false)}>
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalContenido,
              {
                backgroundColor: tema.superficie,
                borderColor: tema.borde,
                paddingBottom: insets.bottom + 20,
              },
            ]}>
            <Text style={[styles.modalTitulo, { color: tema.texto }]}>
              Cómo descargar tu ZIP de Instagram
            </Text>
            <View style={styles.pasos}>
              {[
                '1. Abre Centro de cuentas → Tu información y permisos → Exportar tu información.',
                '2. Elige tu cuenta de Instagram y pulsa Exportar al dispositivo.',
                '3. En Personalizar información marca solo "Seguidores y seguidos".',
                '4. En Intervalo de fechas elige "Desde el principio".',
                '5. En Formato elige "JSON" (muy importante: no HTML) y descarga el ZIP.',
              ].map((paso) => (
                <Text key={paso} style={[styles.pasoTexto, { color: tema.subtexto }]}>
                  {paso}
                </Text>
              ))}
            </View>

            <Pressable
              accessibilityRole="button"
              onPress={() =>
                abrirUrl(
                  URL_CENTRO_CUENTAS,
                  'No se pudo abrir el Centro de cuentas de Instagram.'
                )
              }
              style={({ pressed }) => [styles.botonPrincipalGrande, pressed && styles.pulsado]}>
              <Text style={styles.textoPrincipalGrande}>Abrir Centro de cuentas</Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => setMostrarGuia(false)}
              style={styles.botonGuia}>
              <Text style={[styles.textoSecundarioAccion, { color: tema.subtexto }]}>Cerrar</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, paddingHorizontal: 16 },
  barraSuperior: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    gap: 8,
  },
  titulo: { fontSize: 22, fontWeight: '800', flexShrink: 1 },
  accionesBarra: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  botonTexto: { paddingVertical: 4 },
  textoAcento: { color: ACENTO, fontWeight: '700', fontSize: 14 },
  textoSecundarioAccion: { fontWeight: '600', fontSize: 14 },

  alerta: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  spinner: { marginRight: 8 },
  estadoTexto: { fontSize: 13, flex: 1 },

  bienvenidaContenedor: { flex: 1, justifyContent: 'center', paddingBottom: 40 },
  tarjetaBienvenida: {
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 22,
    gap: 14,
  },
  badgePrivacidad: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  badgeTexto: { fontSize: 12, fontWeight: '700' },
  bienvenidaTitulo: { fontSize: 22, fontWeight: '800', lineHeight: 28 },
  bienvenidaDesc: { fontSize: 14, lineHeight: 21 },
  botonPrincipalGrande: {
    backgroundColor: ACENTO,
    paddingVertical: 15,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  textoPrincipalGrande: { color: '#fff', fontWeight: '700', fontSize: 16 },
  botonGuia: { alignItems: 'center', paddingVertical: 8 },
  infoGuardada: { fontSize: 12, textAlign: 'center' },

  desactivado: { opacity: 0.45 },
  pulsado: { opacity: 0.7 },

  controlesBusqueda: { gap: 8, marginBottom: 10 },
  headerLista: { gap: 12, marginBottom: 12 },
  resumen: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    alignItems: 'center',
  },
  numero: { fontSize: 42, fontWeight: '800', color: ACENTO },
  resumenTexto: { fontSize: 15, marginTop: 2 },
  estadisticas: { fontSize: 12, marginTop: 6, textAlign: 'center' },

  bannerCambios: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  bannerTitulo: { fontSize: 13, fontWeight: '700' },
  bannerAccion: { fontSize: 12, fontWeight: '700', color: ACENTO },
  detalleCambios: { marginTop: 6, gap: 4 },
  detalleTexto: { fontSize: 12, lineHeight: 18 },

  pestanasFila: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999 },
  chipTexto: { fontSize: 13, fontWeight: '700' },

  buscador: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
  },

  ordenFila: { flexDirection: 'row', gap: 8 },
  ordenChip: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: 7,
    alignItems: 'center',
  },
  ordenTexto: { fontSize: 12, fontWeight: '600' },

  lista: { gap: 10 },
  vacio: { textAlign: 'center', marginTop: 24, fontSize: 15, lineHeight: 22 },

  tarjeta: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 10,
    gap: 8,
  },
  tarjetaPrincipal: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inicial: { color: ACENTO, fontWeight: '800', fontSize: 15 },
  infoUsuario: { flex: 1, marginLeft: 10 },
  usuario: { fontSize: 15, fontWeight: '600' },
  fechaTexto: { fontSize: 12, marginTop: 2 },
  flecha: { fontSize: 16, marginHorizontal: 6 },

  botonIgnorar: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  textoIgnorar: { fontSize: 12, fontWeight: '600' },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContenido: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 22,
    gap: 14,
  },
  modalTitulo: { fontSize: 19, fontWeight: '800' },
  pasos: { gap: 8 },
  pasoTexto: { fontSize: 14, lineHeight: 20 },
});
