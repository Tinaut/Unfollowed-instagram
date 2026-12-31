# Informe Técnico y de Auditoría — `no-me-siguen`

**Fecha de actualización:** 31 de diciembre de 2026  
**Repositorio:** `https://github.com/Tinaut/Unfollowed-instagram` (rama `main`)

---

## 1. Arquitectura actual

La aplicación funciona de forma **100% local** en Expo / React Native (Android, iOS y Web estática) sin backend ni credenciales de Instagram:

- **Entrada y navegación** (`src/app/_layout.tsx`): Stack limpio de `expo-router` con `SafeAreaProvider`, `StatusBar` adaptativa y `ThemeProvider` automático claro/oscuro.
- **Interfaz principal** (`src/app/index.tsx`):
  - Pantalla de bienvenida en 1 clic con sello de privacidad y modal de guía (*Centro de cuentas*).
  - `FlatList` virtualizada con `TarjetaCuenta` memoizada (`React.memo`), `ListHeaderComponent` memoizado, buscador por `@usuario` separado de la ordenación y botones de **Compartir**, **Nuevo ZIP** y **Limpiar**.
- **Lectura del ZIP** (`src/utils/zip.ts`): Validación de tamaño máximo (`50 MB` tanto por `asset.size` como por `byteLength`), detección de exportaciones en HTML y parseo tolerante de `followers(_\d+)?\.json` y `following(_\d+)?\.json`.
- **Motor de comparación** (`src/utils/compare.ts`): Validación de dominio `instagram.com` en URLs (`new URL`), filtrado de segmentos reservados y cuentas eliminadas (ES/EN), deduplicación con `Map`/`Set`, cálculo de `noTeSiguen`, `noSigues`, `mutuos`, ordenación rápida ASCII/fecha (`timestamp`) y cálculo de novedades (`calcularCambios`).
- **Persistencia local** (`src/utils/storage.ts`): Almacenamiento del último análisis y lista de ignorados en `Paths.document` (móvil) o `localStorage` (web).

---

## 2. Problemas detectados en auditoría y soluciones aplicadas

1. **Error de permisos en Expo Go (`FileSystemFile.bytes`)**: La nueva API `File.bytes()` de `expo-file-system` v58 rechazaba las URIs de caché de `DocumentPicker` con `Missing 'READ' permission`. Se resolvió leyendo primero con `fetch(asset.uri)` + `arrayBuffer()` y manteniendo `File.bytes()` como respaldo.
2. **Riesgo de memoria con ZIPs completos**: Se añadió `validarTamanoZip` (límite de 50 MB) antes de cargar/descomprimir y limpieza automática del archivo temporal de caché (`limpiarCacheArchivo`).
3. **Exportaciones en HTML y JSONs malformados/desconocidos**: Se detectan archivos `.html` para dar un aviso específico al usuario y se validan los esquemas JSON para evitar devolver `0` en silencio.
4. **Extracción errónea de URLs y duplicados**: `extraerUsuarioDeHref` valida dominio y descarta segmentos reservados (`_u`, `www.instagram.com`, etc.); `construirMapaCuentas` deduplica todas las listas.
5. **Limpieza de plantilla Expo y CI**: Eliminados `explore.tsx`, `app-tabs`, componentes/hooks de plantilla y dependencias no usadas; añadido `ios.bundleIdentifier` en `app.json` y actualizados ESLint, TypeScript y tests en `.github/workflows/ci.yml` con Node 24.
6. **Rendimiento de scroll y búsqueda**: Sustituidos `localeCompare()` e `Intl.DateTimeFormat` por comparación ASCII y tabla de meses (`MESES_ES`); separada la ordenación del filtrado por texto y memoizadas las filas.

---

## 3. Limitaciones conocidas

- **Dependencia del ZIP manual:** Al no usar API privada ni iniciar sesión en Instagram, no es posible detectar automáticamente un *unfollow* hasta que el usuario exporte y cargue un nuevo ZIP.
- **Cambios de formato de Meta:** Si Instagram cambia el nombre de las claves internas en futuras exportaciones, la app mostrará *"Formato de JSON de Instagram no reconocido"* hasta ajustar `compare.ts`.

---

## 4. Verificación

- **TypeScript (`tsc --noEmit`):** 0 errores.
- **Linter (`eslint .`):** 0 errores y 0 advertencias.
- **Tests unitarios (`node --test src/utils/__tests__/*.test.ts`):** 10 de 10 tests pasados (`compare.test.ts` y `zip.test.ts`).
