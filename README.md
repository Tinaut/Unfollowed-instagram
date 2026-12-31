# ¿Quién no me sigue? 📱

Aplicación móvil (Android e iOS) y web hecha con **React Native y Expo** que te dice a qué cuentas sigues en Instagram que **no te siguen de vuelta**.

> Proyecto personal y educativo. No está afiliado ni respaldado por Instagram ni Meta.

## ¿Cómo funciona?

Instagram no ofrece una API oficial para consultar la lista de seguidores y seguidos de una cuenta personal. Por eso la app **no pide tu usuario ni tu contraseña**. En su lugar usa el archivo de exportación que Instagram te permite descargar de tus propios datos:

1. Descargas tu información de Instagram en formato **JSON** (ZIP).
2. Cargas ese ZIP en la app.
3. La app lee dentro del ZIP los archivos `followers_N.json` y `following.json`.
4. Calcula la diferencia: **seguidos − seguidores** (sin duplicados y ordenados alfabéticamente).
5. Muestra el total de seguidos, seguidores, la lista filtrable por `@usuario` y abre cada perfil al tocarlo.

### Privacidad

Todo se procesa **en tu dispositivo**. La app no sube ningún dato a ningún servidor y limpia el archivo temporal de caché al pulsar **Limpiar** o elegir otro ZIP.

## Cómo descargar tu información de Instagram

Los nombres de los menús pueden cambiar con el tiempo, pero el recorrido habitual es:

1. En Instagram, ve a **Centro de cuentas → Tu información y permisos → Descargar tu información**.
2. Elige **Descargar o transferir información** y selecciona tu cuenta.
3. Marca **Personalizar información** y selecciona **Seguidores y seguidos**.
4. En el intervalo de fechas, elige **Desde el principio** (todo el tiempo).
5. En el formato, elige **JSON** (si eliges HTML, la app te avisará).
6. Cuando Instagram te avise de que está listo, descarga el ZIP y cópialo a tu móvil.

## Requisitos

- [Node.js](https://nodejs.org/) (v24+ recomendada para ejecutar los tests nativos)
- Un móvil con **Expo Go** instalada (Android o iOS) en la misma red Wi-Fi que tu ordenador

## Instalación y ejecución

```bash
git clone https://github.com/Tinaut/Unfollowed-instagram.git
cd no-me-siguen
npm install
npx expo start
```

Escanea el código QR con **Expo Go**.

## Scripts disponibles

- `npx expo start` — Inicia el servidor de desarrollo de Expo
- `npm test` — Ejecuta los tests unitarios (`node --test src/utils/__tests__/*.test.ts`)
- `npx tsc --noEmit` — Comprueba los tipos de TypeScript
- `npx eslint .` — Ejecuta ESLint

## Estructura del proyecto

```
src/
├── app/
│   ├── _layout.tsx    # Navegador Stack, SafeAreaProvider y tema claro/oscuro
│   └── index.tsx      # Pantalla principal (selector, buscador, resumen y lista)
└── utils/
    ├── zip.ts         # Valida tamaño, detecta HTML y extrae los JSON del ZIP
    ├── compare.ts     # Extrae usuarios, filtra eliminados y calcula quién no te sigue
    └── __tests__/     # Tests unitarios de zip.ts y compare.ts
```

## Aviso importante sobre tus datos

**No subas tu exportación de Instagram al repositorio** (ZIP ni archivos JSON). El `.gitignore` ya ignora `*.zip`, `followers_*.json` y `following.json`.

## Licencia

Consulta el archivo `LICENSE` del repositorio.
