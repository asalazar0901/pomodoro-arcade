# Diseño aprobado: Navidad galáctica

La ilustración `public/assets/adviento-estacion-retro.png` conserva la estación y la pareja personalizada aprobadas. Es un recurso de pixel art creado con la herramienta integrada de generación de imágenes; no incluye las puertas, los números ni textos de interfaz.

- Las 24 puertas son botones HTML, en una cuadrícula de cuatro columnas y seis filas.
- El panel ocupa left:23.4%, top:27%, width:53.2%, height:33.8% del lienzo de 1024 × 1536. Estos límites están en `css/adviento-galaxia.css`.
- El progreso, las fechas, los textos y los premios siguen leyendo los datos existentes. No se cambió la estructura de almacenamiento.
- El botón principal abre primero el día actual y después los días pendientes.
- Se conservan la vista previa con código y la entrega única de premios.

## Conservación visual

En cambios futuros, mantener la ilustración y la composición aprobadas. No reemplazar la pareja por emojis ni redibujar sus rasgos con CSS. La mujer tiene rizos largos oscuros y flequillo rizado; el hombre tiene cabello corto oscuro. Ambos llevan trajes blancos, con acentos verde salvia y azul marino.

Para cambiar textos o premios, editar `public/contenido/adviento.js`. Para cambiar la interfaz, editar el HTML/CSS; no regenerar el arte por una modificación de contenido.

## Validación

Compilación con `npm run build`. Pruebas de navegador: 24 puertas, bloqueo por fecha, apertura desde el botón principal, apertura consecutiva de pendientes, premios sin duplicados, persistencia al recargar, móvil de 390 px sin desbordamiento y escritorio de 1280 px.

El servidor de desarrollo de Vite 6 rechaza las importaciones dinámicas existentes de `public/contenido/*.js`; las pruebas de desarrollo sirven esos módulos directamente. `npm run build` y `npm run preview` usan los archivos estáticos del sitio final.

## Opción visual elegida

La usuaria eligió la opción 1, «Estación retro de bloques»: píxeles grandes, bloques sencillos, sombras planas, personajes pequeños y botón rojo con borde dorado. El recurso tiene transparencia real para mostrar las estrellas animadas detrás. Conservar el contenido de los regalos y la canción actual al modificar la ilustración.
