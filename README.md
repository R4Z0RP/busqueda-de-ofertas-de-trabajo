# EmpleoRápido CO — Buscador Ultrarrápido de Ofertas Presenciales en Colombia

Página web estática 100% en **HTML, CSS y JavaScript puro** (sin servidor ni paso de compilación, lista para **GitHub Pages**) diseñada para centralizar y filtrar vacantes presenciales en Colombia en cuestión de segundos.

## Características principales

- **Agregación en paralelo en tiempo real (sin clave requerida):** consulta en paralelo **17 fuentes públicas oficiales** con vacantes activas en Colombia (SmartRecruiters y Ashby de empresas que contratan en Bogotá, Medellín, Cali, Barranquilla, Cartagena, Mosquera, Yumbo y más) y muestra resultados progresivamente en ~1 segundo, con caché local de 15 minutos y deduplicación automática.
- **Lanzador multi-portal Colombia en 1 clic:** genera automáticamente enlaces con tu cargo, ciudad, modalidad (`Presencial` por defecto), fecha de publicación y palabras excluidas para **Computrabajo CO**, **ElEmpleo**, **Magneto 365**, **LinkedIn Colombia**, **Indeed CO**, **Google Empleos**, **Jooble CO**, **Opcionempleo** y **SPE Gobierno**, más un botón para abrir los 4 portales principales de una vez.
- **Filtros ultrarrápidos en cliente:**
  - **Modalidad** con conteo en vivo (`Presencial`, `Híbrido`, `Remoto`, `Todas`).
  - **Fecha de publicación** (`Últimas 24 h`, `Últimos 3 días`, `Última semana`, `Último mes`, `Cualquier fecha`).
  - **Salario mínimo en COP** calibrado al SMMLV Colombia 2026 (`$1.750.905 COP`), con presets rápidos, deslizador y recuperación en 1 clic para ofertas con salario *«A convenir»*.
  - **Exclusión de palabras clave** (por chips en el panel o escribiendo `-palabra` directo en el buscador, p. ej. `auxiliar -callcenter -prácticas`).
  - **Ciudad / Área metropolitana**, **Tipo de contrato** (`Tiempo completo`, `Medio tiempo`, `Prácticas / SENA`, `Temporal / Obra`) y **Fuente / Empresa**.
- **Productividad:**
  - Panel lateral con descripción completa sanitizada (descarga detalles completos bajo demanda), botón de postulación oficial, guardado de favoritos, ocultamiento rápido con *Deshacer* y exportación a **CSV (Excel UTF-8)** o **JSON**.
  - Atajos de teclado: `/` buscar, `J`/`K` navegar ofertas, `Enter` abrir detalle, `S` guardar, `X` ocultar, `R` actualizar APIs, `?` ver ayuda, `Esc` cerrar.
  - Tema claro y tema oscuro con persistencia en `localStorage`.
- **Extensible sin backend (BYOK opcional):** desde **Fuentes y APIs** puedes agregar cualquier empresa con tablero público en SmartRecruiters, Ashby, Greenhouse o Lever, o conectar tus claves gratuitas de **Jooble Colombia** o **JSearch (Google Jobs CO)** (guardadas únicamente en tu navegador).

## Estructura del proyecto

```text
.
├── index.html          # Estructura semántica, SEO y controles accesibles
├── css/
│   └── styles.css      # Sistema de diseño en Vanilla CSS (claro/oscuro y responsive)
├── js/
│   ├── config.js       # Ciudades de Colombia, SMMLV 2026, fuentes públicas y URLs multi-portal
│   ├── parsers.js      # Normalizador, detector de ciudad/modalidad, extractor de salario COP y sanitizador HTML
│   ├── sources.js      # Conectores paralelos a APIs públicas, detalle bajo demanda y catálogo de ejemplo
│   ├── filters.js      # Motor de filtrado instantáneo, exclusiones y ordenamiento
│   └── app.js          # Estado, renderizado progresivo, caché, atajos y exportación CSV/JSON
├── assets/
│   └── favicon.svg     # Ícono vectorial de la aplicación
└── .nojekyll           # Desactiva Jekyll para despliegue estático directo en GitHub Pages
```

## Cómo usar localmente

No requiere `npm install` ni compilación. Puedes abrir `index.html` directamente en tu navegador o servirlo con cualquier servidor estático:

```bash
python3 -m http.server 8080
```

Luego abre `http://localhost:8080`.

## Publicar gratis en GitHub Pages

1. Sube estos archivos a la rama `main` de tu repositorio en GitHub.
2. Ve a **Settings → Pages** en el repositorio.
3. En **Build and deployment → Source**, elige **Deploy from a branch**.
4. Selecciona la rama `main` y la carpeta `/ (root)`, y haz clic en **Save**.
5. En ~1 minuto tu buscador estará publicado en `https://<tu-usuario>.github.io/busqueda-de-ofertas-de-trabajo/`.
