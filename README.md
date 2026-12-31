# Luma · Gestor de marcadores para Chromium

Gestiona tus marcadores desde el icono de la extensión. Al pulsar el icono se abre una pestaña completa para organizar bibliotecas grandes. También puedes abrir el gestor desde las opciones de la extensión.

![Ventana de Luma con datos de ejemplo](preview.png)

## Instalación

Luma está diseñada para navegadores de escritorio basados en Chromium que admitan extensiones Manifest V3 y las API de marcadores y favicons. La instalación manual requiere que el navegador permita cargar extensiones descomprimidas.

1. [Descarga Luma.zip](https://github.com/cd-regulus/bookmark-manager-gui/releases/latest/download/Luma.zip) y extrae el ZIP en una carpeta que quieras conservar.
2. Abre la página de extensiones de tu navegador y activa **Modo de desarrollador**.
3. Pulsa **Cargar descomprimida** y elige la carpeta **extension**, la que contiene `manifest.json`.
4. En el menú de extensiones, fija **Luma**. Pulsa su icono para empezar.

No hace falta compilar ni instalar Node.js para usarla. Si actualizas los archivos, pulsa el botón de recarga de la extensión.

## Tema e idioma

En la parte inferior de la barra lateral, elige **Claro**, **Oscuro** o **Sistema**. El modo Sistema sigue los cambios de apariencia del equipo. En **Idioma** puedes elegir **Español** o **English**. Luma guarda ambas preferencias en el perfil local. Los nombres de los marcadores y las carpetas se conservan.

![Luma en modo oscuro con la interfaz en inglés](preview-dark.png)

## Primeros pasos

- **Añadir** permite guardar la página desde la que abriste Luma. Puedes cambiar el nombre, la dirección y el destino. Si abriste Luma desde las opciones, introduce la dirección manualmente.
- **Carpetas** permite navegar por niveles. La flecha despliega las subcarpetas. Entra en una carpeta y pulsa los tres puntos junto a su nombre para renombrarla, moverla o eliminarla. El navegador protege las carpetas principales.
- **Arrastrar y soltar** permite cambiar el orden de los marcadores en una carpeta con **Orden original**. En la cuadrícula, arrastra a la izquierda o derecha de una tarjeta. En la lista, arrastra encima o debajo de una fila. La línea indica dónde quedará el marcador. Para cambiarlo de carpeta, suéltalo en el centro de una subcarpeta o en el panel lateral. Los cambios se guardan en el navegador.
- **Buscar** recorre toda la biblioteca por nombre o dirección. Pulsa `/` para empezar. Puedes escribir sin tildes.
- **Recientes** muestra hasta 50 marcadores. **Duplicados** reúne todas las copias con URL idéntica. Si quieres conservar una copia, déjala sin marcar.
- **Seleccionar** permite mover o borrar varios elementos. **Marcar todos** abarca todos los resultados, incluso los que aún no se muestran. Las operaciones sobre carpetas incluyen sus subcarpetas.
- **Ordenar** cambia la presentación en Luma. Puedes alternar entre tarjetas y lista. Luma recuerda esa preferencia.
- **Deshacer** está disponible durante 15 segundos tras eliminar, mientras la pestaña siga abierta y el aviso siga visible. Recrea nombres, direcciones y carpetas con nuevos identificadores y fechas. Antes de una limpieza grande conviene exportar una copia desde el administrador de marcadores del navegador.

## Datos y permisos

Los cambios se aplican directamente a los marcadores del perfil y pueden sincronizarse si tienes activa la sincronización del navegador. No se envían a un servidor de Luma. La extensión utiliza Manifest V3 y tres permisos.

| Permiso | Uso |
| --- | --- |
| `bookmarks` | Leer y modificar los marcadores y carpetas |
| `activeTab` | Rellenar el formulario con el título y la dirección al pulsar el icono |
| `favicon` | Mostrar los iconos que guarda el navegador |

Los iconos de interfaz son de [Lucide](https://lucide.dev/) y se distribuyen con [su licencia](extension/LICENSE-Lucide.txt).

## Pruebas de integración

Con Node.js instalado, ejecuta desde la raíz del proyecto los siguientes comandos.

```sh
npm ci
npx playwright install chromium --no-shell
npm test
```

Para probar otro navegador compatible con la carga de extensiones por línea de comandos, define la variable de entorno `CHROMIUM_PATH` con la ruta del ejecutable. La prueba usa Playwright y un perfil temporal vacío. Carga la extensión real, crea datos de ejemplo y comprueba la gestión individual y en grupo, los duplicados, la restauración, la búsqueda y la paginación con más de mil marcadores.
