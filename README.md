# ¿Quién no me sigue? 📱

Aplicación móvil (Android e iOS) y web hecha con **React Native y Expo** que te dice a qué cuentas sigues en Instagram que **no te siguen de vuelta**, tus **fans**, **mutuos** y **cambios respecto a exportaciones anteriores**.

> Proyecto personal y educativo. No está afiliado ni respaldado por Instagram ni Meta.

## ¿Cómo funciona?

Instagram no ofrece una API oficial para consultar la lista de seguidores y seguidos de una cuenta personal. Por eso la app **no pide tu usuario ni tu contraseña**. En su lugar usa el archivo de exportación que Instagram te permite descargar de tus propios datos:

1. Descargas tu información de Instagram en formato **JSON** (ZIP).
2. Pulsas **Elegir ZIP de Instagram** y seleccionas el archivo `.zip`.
3. En un solo paso, la app valida el tamaño (límite de 50 MB), detecta si lo descargaste por error en HTML y extrae `followers_N.json` y `following.json`.
4. Calcula:
   - **No te siguen** (`seguidos − seguidores`)
   - **Fans** (`seguidores − seguidos`)
   - **Mutuos** (`seguidos ∩ seguidores`)
5. Guarda el análisis localmente para mostrarte en el siguiente ZIP **quién dejó de seguirte** y **quiénes son nuevos seguidores**.

### Funcionalidades principales

- **Flujo en 1 clic:** al seleccionar el ZIP se analiza automáticamente.
- **Buscador y ordenación:** filtra por `@usuario` y ordena por **A–Z**, **Z–A**, **Recientes** o **Antiguos** (usando la fecha de seguimiento del JSON).
- **Lista de ignorados:** oculta cuentas (famosos, marcas, medios) y restáuralas cuando quieras.
- **Guía integrada:** modal paso a paso con enlace directo al Centro de cuentas de Instagram.
- **Compartir lista:** exporta la vista filtrada actual mediante el menú nativo de compartir.
- **Modo claro / oscuro** automático según el sistema.

### Privacidad

Todo se procesa **100% en tu dispositivo**. La app no sube ningún dato a ningún servidor, guarda únicamente en almacenamiento local tu último resumen e ignorados, y elimina el archivo temporal de caché justo después de leer el ZIP.

## Cómo descargar tu información de Instagram

También puedes consultar esta guía dentro de la propia app pulsando **¿Cómo descargo mi ZIP de Instagram?**:

1. En Instagram, ve a **Centro de cuentas → Tu información y permisos → Exportar tu información**.
2. Elige tu cuenta y pulsa **Exportar al dispositivo**.
3. En **Personalizar información**, selecciona solo **Seguidores y seguidos**.
4. En **Intervalo de fechas**, elige **Desde el principio**.
5. En **Formato**, elige **JSON** (si eliges HTML, la app te avisará).
6. Descarga el ZIP en tu móvil y cárgalo en la app.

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
docs/
└── INFORME_TECNICO.md # Informe técnico, auditoría de fallos resueltos y limitaciones
src/
├── app/
│   ├── _layout.tsx    # Navegador Stack, SafeAreaProvider y tema claro/oscuro
│   └── index.tsx      # Pantalla principal (bienvenida, pestañas, buscador, lista y guía)
└── utils/
    ├── zip.ts         # Valida tamaño (50 MB), detecta HTML y extrae los JSON del ZIP
    ├── compare.ts     # Extrae usuarios/fechas, calcula categorías, ordena y compara historial
    ├── storage.ts     # Persistencia local de historial e ignorados (dispositivo / web)
    └── __tests__/     # Tests unitarios de zip.ts y compare.ts
```

## Aviso importante sobre tus datos

**No subas tu exportación de Instagram al repositorio** (ZIP ni archivos JSON). El `.gitignore` ya ignora `*.zip`, `followers_*.json` y `following.json`.

## Licencia

Consulta el archivo `LICENSE` del repositorio.
