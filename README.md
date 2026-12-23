# Luma · Gestor de marcadores para Brave

Gestiona los marcadores de Brave desde el icono de la extensión. La flecha de expansión abre una pestaña completa para organizar bibliotecas grandes.

![Ventana de Luma con datos de ejemplo](preview.png)

## Instalar en Brave

1. [Descarga el repositorio](https://github.com/cd-regulus/bookmark-manager-gui/archive/refs/heads/main.zip) y extrae el ZIP en una carpeta que quieras conservar.
2. Abre `brave://extensions/` y activa **Modo de desarrollador**.
3. Pulsa **Cargar descomprimida** y elige la carpeta **extension**, la que contiene `manifest.json`.
4. En el menú de extensiones de Brave, fija **Luma**. Pulsa su icono para empezar.

No hace falta compilar ni instalar Node.js para usarla. Si actualizas los archivos, pulsa el botón de recarga de la extensión.

## Primeros pasos

- **Añadir** guarda la página actual desde la ventana del icono. Puedes cambiar el nombre, la dirección y el destino. En la pestaña amplia se introduce la dirección manualmente.
- **Carpetas** permite navegar por niveles. La flecha despliega las subcarpetas. Entra en una carpeta y pulsa los tres puntos junto a su nombre para renombrarla, moverla o eliminarla. Brave protege las carpetas principales.
- **Buscar** recorre toda la biblioteca por nombre o dirección. Pulsa `/` para empezar. Puedes escribir sin tildes.
- **Recientes** muestra hasta 50 marcadores. **Duplicados** reúne todas las copias con URL idéntica. Si quieres conservar una copia, déjala sin marcar.
- **Seleccionar** permite mover o borrar varios elementos. **Marcar todos** abarca todos los resultados, incluso los que aún no se muestran. Las operaciones sobre carpetas incluyen sus subcarpetas.
- **Ordenar** cambia la presentación en Luma. Puedes alternar entre tarjetas y lista. Luma recuerda esa preferencia.
- **Deshacer** está disponible durante 15 segundos tras eliminar, mientras la ventana siga abierta y el aviso siga visible. Recrea nombres, direcciones y carpetas con nuevos identificadores y fechas. Antes de una limpieza grande conviene exportar una copia desde el administrador de marcadores de Brave.

## Datos y permisos

Los cambios se aplican directamente a los marcadores del perfil y pueden sincronizarse si usas Brave Sync. No se envían a un servidor de Luma. La extensión utiliza Manifest V3 y tres permisos.

| Permiso | Uso |
| --- | --- |
| `bookmarks` | Leer y modificar los marcadores y carpetas |
| `activeTab` | Rellenar el formulario con el título y la dirección al pulsar el icono |
| `favicon` | Mostrar los iconos que guarda el navegador |

Los iconos de interfaz son de [Lucide](https://lucide.dev/) y se distribuyen con [su licencia](extension/LICENSE-Lucide.txt).

## Pruebas de integración

Con Node.js y Brave instalados, ejecuta `npm ci` y después `npm test` desde la raíz. En Windows se usa la ruta habitual de Brave en Program Files. Para otra ubicación, define la variable de entorno `BRAVE_PATH` con la ruta del ejecutable. La prueba usa Playwright y un perfil temporal vacío. Carga la extensión real, crea datos de ejemplo y comprueba la gestión individual y en grupo, los duplicados, la restauración, la búsqueda y la paginación con más de mil marcadores.
