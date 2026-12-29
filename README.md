# Nuvora, la web

La página de [Nuvora](https://nuvora.expo.app): qué hace, cómo se instala y qué trae cada versión.
Usa Astro, Preact, Tailwind y three.js.

```sh
bun install
bun dev        # http://localhost:4321
bun run build  # sale en dist/
```

## Estructura

Sigue [Feature-Sliced Design](https://feature-sliced.design/). Cada capa solo importa de las que
tiene debajo:

| Carpeta | Qué lleva |
| :-- | :-- |
| `src/pages` | Solo las rutas de Astro. Cada una junta un layout y una página. |
| `src/app` | Layouts, estilos globales y el movimiento de toda la web. |
| `src/_pages` | Las páginas: `home`, `guide` y `news`, con todo lo que solo usa cada una. Lleva `_` porque Astro reserva `src/pages` para las rutas. |
| `src/widgets` | Bloques que se repiten entre páginas: `header` y `footer`. |
| `src/entities` | `release`: las versiones publicadas de la app. |
| `src/shared` | Iconos, logo, dinero, cifras que cuentan y enlaces. |

- Desde fuera, una carpeta se importa por su `index.ts`: `@/entities/release`.
- Dentro de la misma carpeta, las importaciones son relativas.
- `index.server.ts` es solo para compilar, y no llega al navegador.
- Lo que usa una sola página se queda en ella. Baja de capa cuando otra lo necesite, y `features`
  se crea cuando una acción se repita entre páginas.

## Paisaje

Los modelos salen de `blender/nuvora.py`, con Blender 5.3:

```sh
blender --background --factory-startup --python blender/nuvora.py
bun run models  # los comprime para la web
```

## Seguridad

Al compilar, `integrations/csp.mjs` escribe en cada página qué puede cargar: solo lo del propio sitio y las
versiones de GitHub. `vercel.json` pone las cabeceras que impiden, por ejemplo, mostrar la web dentro de otra.
Si agregas un servicio externo, súmalo a esa lista o el navegador lo bloquea. En `bun dev` no se aplica:
pruébalo con `bun run build` y `bun preview`.
