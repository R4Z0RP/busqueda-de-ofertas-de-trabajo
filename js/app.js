/**
 * EmpleoRápido CO — Controlador principal de estado, renderizado progresivo, panel de detalle, atajos y exportación.
 */
(function (global) {
  'use strict';

  const EmpleoCO = (global.EmpleoCO = global.EmpleoCO || {});

  const STORAGE_KEYS = {
    theme: 'empleoco_theme_v1',
    sources: 'empleoco_sources_v2',
    apiKeys: 'empleoco_apikeys_v1',
    saved: 'empleoco_saved_v1',
    hidden: 'empleoco_hidden_v1',
    cache: 'empleoco_cache_v2',
    excludes: 'empleoco_excludes_v1',
  };

  const CACHE_TTL_MS = 15 * 60 * 1000;
  const PAGE_SIZE = 25;

  const state = {
    query: '',
    city: 'todas',
    modality: 'presencial',
    dateRange: '7',
    minSalaryCOP: 0,
    onlyWithSalary: false,
    contractType: 'todas',
    excludeTerms: [],
    selectedSources: new Set(),
    sortBy: 'date',
    onlySaved: false,
    visibleCount: PAGE_SIZE,

    // Datos
    liveJobs: [],
    demoEnabled: false,
    isLoading: false,
    fetchElapsedMs: 0,
    lastUpdatedAt: null,
    sourceTelemetry: new Map(),

    // Configuración persistida
    sources: [],
    apiKeys: { jooble: '', jsearch: '' },
    savedIds: new Set(),
    hiddenIds: new Set(),

    // Interacción UI
    focusedIndex: -1,
    activeJobId: null,
    lastFiltered: [],
    lastResultMeta: null,
  };

  const dom = {};

  function $(id) {
    return document.getElementById(id);
  }

  function safeParseJson(str, fallback) {
    try {
      return str ? JSON.parse(str) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function loadPersistedState() {
    // Tema
    const savedTheme = localStorage.getItem(STORAGE_KEYS.theme);
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    applyTheme(savedTheme || (prefersDark ? 'dark' : 'light'));

    // Fuentes configuradas (fusionando nuevas fuentes por defecto con personalizaciones guardadas)
    const savedSources = safeParseJson(localStorage.getItem(STORAGE_KEYS.sources), null);
    if (Array.isArray(savedSources) && savedSources.length > 0) {
      const savedMap = new Map(savedSources.map((s) => [s.id, s]));
      const merged = EmpleoCO.DEFAULT_SOURCES.map((def) => {
        const existing = savedMap.get(def.id);
        return existing ? Object.assign({}, def, { enabled: existing.enabled }) : Object.assign({}, def);
      });
      // Añadir fuentes personalizadas del usuario
      for (const s of savedSources) {
        if (s.custom && !merged.some((m) => m.id === s.id)) {
          merged.push(s);
        }
      }
      state.sources = merged;
    } else {
      state.sources = EmpleoCO.DEFAULT_SOURCES.map((s) => Object.assign({}, s));
    }

    // Llaves BYOK opcionales
    const savedKeys = safeParseJson(localStorage.getItem(STORAGE_KEYS.apiKeys), null);
    if (savedKeys && typeof savedKeys === 'object') {
      state.apiKeys = {
        jooble: String(savedKeys.jooble || ''),
        jsearch: String(savedKeys.jsearch || ''),
      };
    }

    // Guardadas, ocultas y exclusiones
    state.savedIds = new Set(safeParseJson(localStorage.getItem(STORAGE_KEYS.saved), []));
    state.hiddenIds = new Set(safeParseJson(localStorage.getItem(STORAGE_KEYS.hidden), []));
    state.excludeTerms = safeParseJson(localStorage.getItem(STORAGE_KEYS.excludes), []);

    // Parámetros de URL (permiten compartir o guardar búsquedas)
    const params = new URLSearchParams(window.location.search);
    if (params.has('q')) state.query = params.get('q') || '';
    if (params.has('ciudad')) state.city = params.get('ciudad') || 'todas';
    if (params.has('modalidad')) {
      const mod = params.get('modalidad');
      if (['presencial', 'hibrido', 'remoto', 'todas'].includes(mod)) state.modality = mod;
    }
    if (params.has('fecha')) {
      const f = params.get('fecha');
      state.dateRange = ['1', '3', '7'].includes(f) ? f : '7';
    }
    if (params.has('salario')) state.minSalaryCOP = Number(params.get('salario')) || 0;
    if (params.has('excluir')) {
      const urlEx = (params.get('excluir') || '')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      if (urlEx.length > 0) state.excludeTerms = Array.from(new Set(urlEx));
    }
  }

  function syncUrlParams() {
    try {
      const params = new URLSearchParams();
      if (state.query.trim()) params.set('q', state.query.trim());
      if (state.city !== 'todas') params.set('ciudad', state.city);
      if (state.modality !== 'presencial') params.set('modalidad', state.modality);
      if (state.dateRange !== '7') params.set('fecha', state.dateRange);
      if (state.minSalaryCOP > 0) params.set('salario', String(state.minSalaryCOP));
      if (state.excludeTerms.length > 0) params.set('excluir', state.excludeTerms.join(','));
      const qs = params.toString();
      const newUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
      window.history.replaceState(null, '', newUrl);
    } catch (_) {
      // Ignorar si corre bajo file:// restringido
    }
  }

  function saveCollection(key, setObj) {
    try {
      localStorage.setItem(key, JSON.stringify(Array.from(setObj)));
    } catch (_) {}
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(STORAGE_KEYS.theme, theme);
    } catch (_) {}
    if (dom.themeBtn) {
      dom.themeBtn.setAttribute('aria-label', theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro');
      dom.themeBtn.innerHTML =
        theme === 'dark'
          ? '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>'
          : '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>';
    }
  }

  function showToast(message, actionLabel, actionCb) {
    const toast = document.createElement('div');
    toast.className = 'toast';
    const textSpan = document.createElement('span');
    textSpan.textContent = message;
    toast.appendChild(textSpan);

    if (actionLabel && typeof actionCb === 'function') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = actionLabel;
      btn.addEventListener('click', () => {
        actionCb();
        toast.remove();
      });
      toast.appendChild(btn);
    }

    dom.toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 4200);
  }

  function getActiveCatalog() {
    if (state.demoEnabled) {
      const demo = EmpleoCO.getDemoColombiaJobs();
      return EmpleoCO.deduplicateJobs([...state.liveJobs, ...demo]);
    }
    return state.liveJobs;
  }

  function saveJobsCache(jobs) {
    try {
      // Guardar versión ligera sin HTML largo para respetar cuota de localStorage
      const compact = jobs.slice(0, 350).map((j) => Object.assign({}, j, { descriptionHtml: j.descriptionHtml.slice(0, 4000) }));
      localStorage.setItem(
        STORAGE_KEYS.cache,
        JSON.stringify({ savedAt: Date.now(), jobs: compact })
      );
    } catch (_) {}
  }

  function loadJobsCache() {
    const cached = safeParseJson(localStorage.getItem(STORAGE_KEYS.cache), null);
    if (!cached || !Array.isArray(cached.jobs) || !cached.savedAt) return null;
    if (Date.now() - cached.savedAt > CACHE_TTL_MS) return null;
    return cached;
  }

  /* ========================================================================
     Renderizado de Controles Estáticos e Interactivos
     ======================================================================== */
  function populateCitySelect() {
    dom.citySelect.innerHTML = EmpleoCO.COLOMBIA_CITIES.map(
      (c) => `<option value="${c.id}">${EmpleoCO.escapeHtml(c.name)}${c.id !== 'todas' ? ` (${EmpleoCO.escapeHtml(c.department)})` : ''}</option>`
    ).join('');
    dom.citySelect.value = state.city;
  }

  function renderQuickStrips() {
    // Ciudades rápidas
    dom.quickCities.innerHTML = EmpleoCO.QUICK_CITY_IDS.map((cid) => {
      const c = EmpleoCO.getCityById(cid);
      const active = state.city === cid ? ' is-active' : '';
      return `<button type="button" class="chip${active}" data-quick-city="${cid}">${EmpleoCO.escapeHtml(c.short)}</button>`;
    }).join('');

    // Cargos sugeridos rápidos
    dom.quickRoles.innerHTML = EmpleoCO.QUICK_ROLES.map((role) => {
      const active = EmpleoCO.normalizeText(state.query) === EmpleoCO.normalizeText(role) ? ' is-active' : '';
      return `<button type="button" class="chip${active}" data-quick-role="${EmpleoCO.escapeHtml(role)}">${EmpleoCO.escapeHtml(role)}</button>`;
    }).join('');
  }

  function renderPortalLauncher() {
    const links = EmpleoCO.buildPortalLinks(state);
    dom.portalLinksWrap.innerHTML = links
      .map(
        (p) =>
          `<a class="portal-link" href="${EmpleoCO.escapeHtml(p.url)}" target="_blank" rel="noopener noreferrer" title="Buscar directamente en ${EmpleoCO.escapeHtml(p.name)} con tus filtros actuales">
            <span>${EmpleoCO.escapeHtml(p.name)}</span>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7"/><path d="M7 7h10v10"/></svg>
          </a>`
      )
      .join('');
  }

  function renderFilterPills() {
    // Fechas
    dom.datePills.innerHTML = EmpleoCO.DATE_OPTIONS.map((opt) => {
      const active = state.dateRange === opt.id ? ' is-active' : '';
      return `<button type="button" class="filter-pill${active}" data-date-range="${opt.id}">${EmpleoCO.escapeHtml(opt.label)}</button>`;
    }).join('');

    // Presets salario
    dom.salaryPills.innerHTML = EmpleoCO.SALARY_PRESETS.map((p) => {
      const active = Number(state.minSalaryCOP) === p.value ? ' is-active' : '';
      return `<button type="button" class="filter-pill${active}" data-salary-preset="${p.value}">${EmpleoCO.escapeHtml(p.label)}</button>`;
    }).join('');

    dom.salarySlider.value = String(Math.min(15000000, Number(state.minSalaryCOP) || 0));
    dom.salaryValueLabel.textContent =
      state.minSalaryCOP > 0 ? `Desde ${EmpleoCO.formatCOP(state.minSalaryCOP)}/mes` : 'Sin mínimo';
    dom.onlyWithSalaryCheck.checked = state.onlyWithSalary;
    dom.contractSelect.value = state.contractType;
  }

  function renderExcludeSection() {
    if (state.excludeTerms.length === 0) {
      dom.excludeChips.innerHTML = '';
    } else {
      dom.excludeChips.innerHTML = state.excludeTerms
        .map(
          (term) =>
            `<span class="exclude-chip">
              <span>−${EmpleoCO.escapeHtml(term)}</span>
              <button type="button" data-remove-exclude="${EmpleoCO.escapeHtml(term)}" aria-label="Quitar exclusión ${EmpleoCO.escapeHtml(term)}">&times;</button>
            </span>`
        )
        .join('');
    }

    const activeSet = new Set(state.excludeTerms.map((t) => EmpleoCO.normalizeText(t)));
    dom.excludeSuggestions.innerHTML = EmpleoCO.EXCLUDE_SUGGESTIONS.filter((s) => !activeSet.has(EmpleoCO.normalizeText(s)))
      .map(
        (s) =>
          `<button type="button" class="suggest-exclude" data-add-exclude="${EmpleoCO.escapeHtml(s)}">− ${EmpleoCO.escapeHtml(s)}</button>`
      )
      .join('');
  }

  function renderTelemetry() {
    const entries = Array.from(state.sourceTelemetry.values());
    const okCount = entries.filter((e) => e.status === 'ok').length;
    const loadingCount = entries.filter((e) => e.status === 'loading').length;
    const errCount = entries.filter((e) => e.status === 'error').length;
    const totalLive = state.liveJobs.length;

    // Indicador en hero
    dom.heroStatusDot.className = 'status-dot' + (state.isLoading ? ' is-loading' : okCount === 0 && errCount > 0 ? ' is-offline' : '');
    if (state.isLoading) {
      dom.heroStatusText.textContent = `Consultando ${entries.length} fuentes en paralelo (${okCount} listas)…`;
    } else if (okCount > 0) {
      const timeStr = state.lastUpdatedAt
        ? new Date(state.lastUpdatedAt).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })
        : 'ahora';
      dom.heroStatusText.textContent = `${totalLive} ofertas en vivo · ${okCount} fuentes activas · ${timeStr}`;
    } else if (state.demoEnabled) {
      dom.heroStatusText.textContent = `Modo catálogo de ejemplo (${getActiveCatalog().length} ofertas CO)`;
    } else {
      dom.heroStatusText.textContent = 'Sin respuesta de APIs externas · Portales directos activos';
    }

    // Pastillas resumidas en barra de telemetría
    const interesting = entries
      .filter((e) => e.status === 'loading' || e.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 7);

    let pillsHtml = interesting
      .map((e) => {
        const cls = e.status === 'ok' ? 'is-ok' : e.status === 'loading' ? 'is-loading' : 'is-error';
        const suffix = e.status === 'loading' ? '…' : `${e.count}`;
        return `<span class="source-pill ${cls}">${EmpleoCO.escapeHtml(e.label)} <span class="mono-num">${suffix}</span></span>`;
      })
      .join('');

    if (entries.length > interesting.length && !state.isLoading) {
      const remainingOk = okCount - interesting.filter((e) => e.status === 'ok').length;
      if (remainingOk > 0) {
        pillsHtml += `<span class="source-pill">+${remainingOk} fuentes consultadas</span>`;
      }
    }

    if (state.demoEnabled) {
      pillsHtml += `<span class="source-pill is-loading">Demo local activo</span>`;
    }

    if (!pillsHtml) {
      pillsHtml =
        loadingCount > 0
          ? `<span class="source-pill is-loading">Conectando con fuentes de Colombia…</span>`
          : `<span class="source-pill is-error">APIs externas no disponibles en esta red</span>`;
    }

    dom.telemetryPills.innerHTML = pillsHtml;
    dom.telemetrySpeed.textContent = state.fetchElapsedMs > 0 ? `${(state.fetchElapsedMs / 1000).toFixed(1)} s` : '';

    // Banner honesto si TODAS las APIs fallaron por red/offline y no se ha activado el demo
    const allFailed = !state.isLoading && entries.length > 0 && okCount === 0 && totalLive === 0;
    if (allFailed && !state.demoEnabled) {
      dom.noticeBanner.className = 'notice-banner is-visible';
      dom.noticeText.innerHTML =
        '<strong>No se pudo conectar con las APIs públicas desde esta red.</strong>Puedes buscar al instante en Computrabajo, ElEmpleo, Magneto o LinkedIn arriba, o cargar un catálogo de ejemplo de Colombia para probar todos los filtros de salario, ciudad y exclusión.';
      dom.noticeActions.innerHTML = `
        <button type="button" class="btn btn-primary btn-sm" id="bannerLoadDemoBtn">Cargar ejemplos de Colombia</button>
        <button type="button" class="btn btn-sm" id="bannerRetryBtn">Reintentar APIs</button>
      `;
      $('bannerLoadDemoBtn').addEventListener('click', () => {
        state.demoEnabled = true;
        renderAll();
        showToast('Catálogo de ejemplo (Colombia) activado para probar los filtros.');
      });
      $('bannerRetryBtn').addEventListener('click', () => refreshLiveSources(true));
    } else if (state.demoEnabled) {
      dom.noticeBanner.className = 'notice-banner is-visible is-info';
      dom.noticeText.innerHTML =
        '<strong>Mostrando vacantes de ejemplo de Colombia (etiquetadas como «Ejemplo»).</strong>Úsalas para probar los filtros rápidos de salario COP, exclusión y ciudades. Los botones de portales arriba abren vacantes reales en vivo.';
      dom.noticeActions.innerHTML = `
        <button type="button" class="btn btn-sm" id="bannerDisableDemoBtn">Ocultar ejemplos</button>
        <button type="button" class="btn btn-sm" id="bannerOpenSourcesBtn">Conectar APIs reales</button>
      `;
      $('bannerDisableDemoBtn').addEventListener('click', () => {
        state.demoEnabled = false;
        renderAll();
      });
      $('bannerOpenSourcesBtn').addEventListener('click', openSourcesModal);
    } else {
      dom.noticeBanner.className = 'notice-banner';
    }
  }

  function renderModalityButtons(counts) {
    const mods = [
      { id: 'presencial', label: 'Presencial' },
      { id: 'hibrido', label: 'Híbrido' },
      { id: 'remoto', label: 'Remoto' },
      { id: 'todas', label: 'Todas' },
    ];
    dom.modalityGroup.innerHTML = mods
      .map((m) => {
        const active = state.modality === m.id ? ' is-active' : '';
        const count = counts ? counts[m.id] || 0 : 0;
        return `<button type="button" class="seg-btn${active}" data-modality="${m.id}">
          <span>${m.label}</span>
          <span class="seg-count">${count}</span>
        </button>`;
      })
      .join('');
  }

  function renderSourceChecklist(sourceList) {
    if (!sourceList || sourceList.length === 0) {
      dom.sourceChecklist.innerHTML = '<div class="filter-hint">Aún sin fuentes con resultados para este filtro.</div>';
      return;
    }
    dom.sourceChecklist.innerHTML = sourceList
      .map((src) => {
        const checked = state.selectedSources.has(src.id) ? ' checked' : '';
        return `<label class="source-check-item">
          <span class="source-check-left">
            <input type="checkbox" data-source-filter="${EmpleoCO.escapeHtml(src.id)}"${checked}>
            <span title="${EmpleoCO.escapeHtml(src.label)}">${EmpleoCO.escapeHtml(src.label)}</span>
          </span>
          <span class="source-mini-count">${src.count}</span>
        </label>`;
      })
      .join('');
  }

  function renderActiveFilterTags(meta) {
    const tags = [];
    if (state.onlySaved) {
      tags.push({ label: 'Solo guardadas', action: 'clear-saved' });
    }
    if (state.city !== 'todas') {
      tags.push({ label: `Ciudad: ${EmpleoCO.getCityById(state.city).short}`, action: 'clear-city' });
    }
    if (state.modality !== 'todas') {
      tags.push({ label: `Modalidad: ${EmpleoCO.MODALITY_LABELS[state.modality]}`, action: 'clear-modality' });
    }
    if (state.dateRange !== '7') {
      const dOpt = EmpleoCO.DATE_OPTIONS.find((d) => d.id === state.dateRange);
      tags.push({ label: dOpt ? dOpt.label : `Últimos ${state.dateRange} días`, action: 'clear-date' });
    }
    if (state.minSalaryCOP > 0) {
      tags.push({ label: `Salario ≥ ${EmpleoCO.formatShortCOP(state.minSalaryCOP)}`, action: 'clear-salary' });
    }
    if (state.onlyWithSalary) {
      tags.push({ label: 'Con salario publicado', action: 'clear-with-salary' });
    }
    if (state.contractType !== 'todas') {
      tags.push({ label: EmpleoCO.CONTRACT_LABELS[state.contractType], action: 'clear-contract' });
    }
    if (state.selectedSources.size > 0) {
      tags.push({ label: `${state.selectedSources.size} fuente(s) seleccionada(s)`, action: 'clear-sources' });
    }
    for (const ex of meta.allExcludes || []) {
      tags.push({ label: `Sin «${ex}»`, action: `remove-exclude:${ex}`, isExclude: true });
    }

    // Contador de filtros en botón móvil
    const activeFilterCount = tags.length;
    dom.mobileFilterCount.textContent = String(activeFilterCount);
    dom.mobileFilterCount.style.display = activeFilterCount > 0 ? 'inline-flex' : 'none';

    if (tags.length === 0) {
      dom.activeFiltersBar.className = 'active-filters-bar';
      dom.activeFiltersBar.innerHTML = '';
      return;
    }

    dom.activeFiltersBar.className = 'active-filters-bar is-visible';
    dom.activeFiltersBar.innerHTML =
      tags
        .map(
          (t) =>
            `<span class="active-tag${t.isExclude ? ' is-exclude' : ''}">
              <span>${EmpleoCO.escapeHtml(t.label)}</span>
              <button type="button" data-clear-tag="${EmpleoCO.escapeHtml(t.action)}" aria-label="Quitar filtro ${EmpleoCO.escapeHtml(t.label)}">&times;</button>
            </span>`
        )
        .join('') +
      `<button type="button" class="btn btn-ghost btn-sm" id="clearAllTagsBtn">Limpiar todo</button>`;
  }

  function renderJobCards(result) {
    const jobs = result.jobs;
    state.lastFiltered = jobs;
    state.lastResultMeta = result;

    const totalCatalog = getActiveCatalog().length;
    const labelOfertas = jobs.length === 1 ? '1 oferta encontrada' : `${jobs.length} ofertas encontradas`;
    dom.resultsCount.textContent = labelOfertas;
    dom.resultsSubmeta.textContent =
      totalCatalog > 0
        ? `de ${totalCatalog} recopiladas en memoria${state.onlySaved ? ' · Vista de guardadas' : ''}`
        : '';

    dom.savedCountBadge.textContent = String(state.savedIds.size);

    // Skeletons solo en primera carga sin datos previos
    if (state.isLoading && totalCatalog === 0) {
      dom.jobsList.innerHTML = Array.from({ length: 5 })
        .map(
          () => `<div class="skeleton-card" aria-hidden="true">
            <div class="skeleton-line w-30"></div>
            <div class="skeleton-line w-65"></div>
            <div class="skeleton-line w-90"></div>
            <div class="skeleton-line w-50"></div>
          </div>`
        )
        .join('');
      dom.loadMoreWrap.innerHTML = '';
      return;
    }

    if (jobs.length === 0) {
      const otherModCount = result.modalityCounts.todas;
      const otherCityTotal = Array.from(result.cityCounts.values()).reduce((a, b) => a + b, 0);
      const portals = EmpleoCO.buildPortalLinks(state).slice(0, 4);

      let recoveryBtns = '';
      if ((state.minSalaryCOP > 0 || state.onlyWithSalary) && result.withoutSalaryFilterCount > 0) {
        recoveryBtns += `<button type="button" class="btn btn-primary btn-sm" id="emptyClearSalaryBtn">Incluir ofertas con salario «A convenir» (${result.withoutSalaryFilterCount})</button>`;
      }
      if (state.modality !== 'todas' && otherModCount > 0) {
        recoveryBtns += `<button type="button" class="btn btn-sm" id="emptySwitchAllModBtn">Ver todas las modalidades (${otherModCount})</button>`;
      }
      if (state.city !== 'todas' && otherCityTotal > 0) {
        recoveryBtns += `<button type="button" class="btn btn-sm" id="emptySwitchAllCitiesBtn">Buscar en toda Colombia (${otherCityTotal})</button>`;
      }
      if (!state.demoEnabled && totalCatalog === 0) {
        recoveryBtns += `<button type="button" class="btn btn-primary btn-sm" id="emptyLoadDemoBtn">Cargar ejemplos de Colombia</button>`;
      }
      recoveryBtns += `<button type="button" class="btn btn-sm" id="emptyResetFiltersBtn">Restablecer filtros</button>`;

      const salaryNote =
        (state.minSalaryCOP > 0 || state.onlyWithSalary) && result.withoutSalaryFilterCount > 0
          ? `Muchas empresas en Colombia no publican el salario numérico en el listado inicial, aunque sí tienen ${result.withoutSalaryFilterCount} vacantes activas que coinciden con tu búsqueda.`
          : 'Puedes ampliar un filtro con un clic o abrir esta misma búsqueda precargada directamente en los portales más grandes de Colombia.';

      const portalLinksHtml = portals
        .map(
          (p) =>
            `<a class="portal-link" href="${EmpleoCO.escapeHtml(p.url)}" target="_blank" rel="noopener noreferrer">${EmpleoCO.escapeHtml(p.name)} ↗</a>`
        )
        .join('');

      dom.jobsList.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
          </div>
          <h3>No hay coincidencias exactas en las APIs cargadas</h3>
          <p>${salaryNote}</p>
          <div class="empty-actions">${recoveryBtns}</div>
          <div style="margin-top:16px; display:flex; justify-content:center; gap:8px; flex-wrap:wrap;">${portalLinksHtml}</div>
        </div>
      `;

      const salBtn = $('emptyClearSalaryBtn');
      if (salBtn) salBtn.addEventListener('click', () => { state.minSalaryCOP = 0; state.onlyWithSalary = false; renderAll(); });
      const modBtn = $('emptySwitchAllModBtn');
      if (modBtn) modBtn.addEventListener('click', () => { state.modality = 'todas'; renderAll(); });
      const cityBtn = $('emptySwitchAllCitiesBtn');
      if (cityBtn) cityBtn.addEventListener('click', () => { state.city = 'todas'; dom.citySelect.value = 'todas'; renderAll(); });
      const demoBtn = $('emptyLoadDemoBtn');
      if (demoBtn) demoBtn.addEventListener('click', () => { state.demoEnabled = true; renderAll(); });
      const resetBtn = $('emptyResetFiltersBtn');
      if (resetBtn) resetBtn.addEventListener('click', resetFilters);

      dom.loadMoreWrap.innerHTML = '';
      return;
    }

    const slice = jobs.slice(0, state.visibleCount);
    dom.jobsList.innerHTML = slice
      .map((job, index) => {
        const isSaved = state.savedIds.has(job.id);
        const isFocused = index === state.focusedIndex;
        const modClass = `badge-${job.modality}`;
        const modLabel = EmpleoCO.MODALITY_LABELS[job.modality] || 'Presencial';
        const titleHtml = EmpleoCO.highlightText(job.title, result.positiveTerms);
        const snippetHtml = EmpleoCO.highlightText(job.snippet, result.positiveTerms);

        return `
          <article class="job-card${isFocused ? ' is-focused' : ''}" data-job-id="${EmpleoCO.escapeHtml(job.id)}" data-index="${index}" tabindex="0" aria-label="${EmpleoCO.escapeHtml(job.title)} en ${EmpleoCO.escapeHtml(job.company)}">
            <div class="job-card-top">
              <div class="job-card-main">
                <div class="job-company-row">
                  <span class="company-name">${EmpleoCO.escapeHtml(job.company)}</span>
                  <span class="meta-sep">•</span>
                  <span>${EmpleoCO.escapeHtml(job.sourceLabel)}</span>
                  ${job.departmentArea ? `<span class="meta-sep">•</span><span>${EmpleoCO.escapeHtml(job.departmentArea)}</span>` : ''}
                </div>
                <h2 class="job-title">${titleHtml}</h2>
                <div class="job-badges">
                  <span class="badge ${modClass}">${modLabel}</span>
                  <span class="badge badge-city">${EmpleoCO.escapeHtml(job.cityName)}</span>
                  ${job.salary ? `<span class="badge badge-salary">${EmpleoCO.escapeHtml(job.salary.display)}</span>` : ''}
                  ${job.isFresh ? `<span class="badge badge-fresh">Reciente</span>` : ''}
                  ${job.isDemo ? `<span class="badge badge-demo">Ejemplo</span>` : ''}
                </div>
                ${job.snippet ? `<p class="job-snippet">${snippetHtml}</p>` : ''}
              </div>
              <div class="job-card-side">
                <span class="job-date">${EmpleoCO.escapeHtml(job.dateLabel)}</span>
              </div>
            </div>
            <div class="job-card-footer">
              <span class="job-source-meta">
                <span>${EmpleoCO.escapeHtml(EmpleoCO.CONTRACT_LABELS[job.contractType] || 'Tiempo completo')}</span>
                <span class="meta-sep">·</span>
                <span>${EmpleoCO.escapeHtml(job.locationText)}</span>
              </span>
              <div class="job-card-actions">
                <button type="button" class="btn btn-ghost btn-sm" data-action="hide" data-job-id="${EmpleoCO.escapeHtml(job.id)}" title="Ocultar oferta (tecla X)">Ocultar</button>
                <button type="button" class="btn btn-sm btn-save${isSaved ? ' is-saved' : ''}" data-action="save" data-job-id="${EmpleoCO.escapeHtml(job.id)}" title="Guardar oferta (tecla S)">
                  ${isSaved ? '★ Guardada' : '☆ Guardar'}
                </button>
                <button type="button" class="btn btn-sm" data-action="detail" data-job-id="${EmpleoCO.escapeHtml(job.id)}">Detalle</button>
                <a class="btn btn-primary btn-sm" href="${EmpleoCO.escapeHtml(job.url)}" target="_blank" rel="noopener noreferrer" data-action="apply">
                  Postularme ↗
                </a>
              </div>
            </div>
          </article>
        `;
      })
      .join('');

    if (jobs.length > state.visibleCount) {
      const remaining = jobs.length - state.visibleCount;
      dom.loadMoreWrap.innerHTML = `<button type="button" class="btn" id="loadMoreBtn">Mostrar más ofertas (${remaining} restantes)</button>`;
      $('loadMoreBtn').addEventListener('click', () => {
        state.visibleCount += PAGE_SIZE;
        renderJobCards(result);
      });
    } else {
      dom.loadMoreWrap.innerHTML = '';
    }
  }

  function renderAll() {
    syncUrlParams();
    dom.searchClearBtn.classList.toggle('is-visible', state.query.trim().length > 0);
    renderQuickStrips();
    renderPortalLauncher();
    renderFilterPills();
    renderExcludeSection();
    renderTelemetry();

    const catalog = getActiveCatalog();
    const result = EmpleoCO.applyFilters(catalog, state);
    renderModalityButtons(result.modalityCounts);
    renderSourceChecklist(result.sourceList);
    renderActiveFilterTags(result);
    renderJobCards(result);
  }

  /* ========================================================================
     Panel de Detalle de Oferta (con carga bajo demanda para SmartRecruiters)
     ======================================================================== */
  async function openDetailDrawer(jobId) {
    const job = getActiveCatalog().find((j) => j.id === jobId);
    if (!job) return;
    state.activeJobId = jobId;

    renderDrawerContent(job, !job.descriptionHtml && Boolean(job.detailFetchRef));
    dom.drawerBackdrop.classList.add('is-open');
    dom.detailDrawer.classList.add('is-open');
    dom.detailDrawer.setAttribute('aria-hidden', 'false');

    // Si es de SmartRecruiters y aún no se ha descargado el cuerpo completo, traerlo en vivo
    if (!job.descriptionHtml && job.detailFetchRef) {
      try {
        const detail = await EmpleoCO.fetchJobDetail(job);
        if (detail && state.activeJobId === jobId) {
          job.descriptionHtml = detail.descriptionHtml || '';
          job.descriptionText = detail.descriptionText || job.descriptionText;
          if (detail.applyUrl) job.url = detail.applyUrl;
          if (detail.salary && !job.salary) job.salary = detail.salary;
          renderDrawerContent(job, false);
        }
      } catch (_) {
        if (state.activeJobId === jobId) renderDrawerContent(job, false);
      }
    }
  }

  function renderDrawerContent(job, loadingDetail) {
    const isSaved = state.savedIds.has(job.id);
    const modLabel = EmpleoCO.MODALITY_LABELS[job.modality] || 'Presencial';
    const safeDesc = job.descriptionHtml
      ? EmpleoCO.sanitizeHtml(job.descriptionHtml)
      : job.descriptionText
      ? `<p>${EmpleoCO.escapeHtml(job.descriptionText).replace(/\n/g, '<br>')}</p>`
      : `<p>${EmpleoCO.escapeHtml(job.snippet || 'Consulta los detalles completos y requisitos directamente en el portal oficial de la empresa.')}</p>`;

    const similarPortals = EmpleoCO.buildPortalLinks({
      query: job.title.split(/[–—|-]/)[0].trim().slice(0, 48),
      city: job.cityId && job.cityId !== 'otras' ? job.cityId : state.city,
      modality: job.modality,
      dateRange: '7',
      excludeTerms: state.excludeTerms,
    }).slice(0, 4);

    dom.drawerHeaderMeta.textContent = `${job.sourceLabel} · ${job.dateLabel}`;
    dom.drawerBody.innerHTML = `
      <div class="job-company-row">
        <span class="company-name">${EmpleoCO.escapeHtml(job.company)}</span>
        ${job.isDemo ? '<span class="badge badge-demo">Vacante de ejemplo</span>' : ''}
      </div>
      <h2 class="drawer-title">${EmpleoCO.escapeHtml(job.title)}</h2>
      <div class="job-badges">
        <span class="badge badge-${job.modality}">${modLabel}</span>
        <span class="badge badge-city">${EmpleoCO.escapeHtml(job.cityName)}</span>
        ${job.salary ? `<span class="badge badge-salary">${EmpleoCO.escapeHtml(job.salary.display)}</span>` : ''}
      </div>

      <div class="drawer-facts">
        <div class="fact-item">
          <span class="fact-label">Ubicación</span>
          <span class="fact-value">${EmpleoCO.escapeHtml(job.locationText)}</span>
        </div>
        <div class="fact-item">
          <span class="fact-label">Salario estimado</span>
          <span class="fact-value">${job.salary ? EmpleoCO.escapeHtml(job.salary.display) : 'A convenir / No publicado'}</span>
        </div>
        <div class="fact-item">
          <span class="fact-label">Contrato / Jornada</span>
          <span class="fact-value">${EmpleoCO.escapeHtml(EmpleoCO.CONTRACT_LABELS[job.contractType] || 'Tiempo completo')}</span>
        </div>
        <div class="fact-item">
          <span class="fact-label">Publicado</span>
          <span class="fact-value">${EmpleoCO.escapeHtml(job.dateLabel)}</span>
        </div>
      </div>

      <div class="drawer-description">
        ${loadingDetail ? '<p style="color:var(--ink-muted)">Cargando descripción completa desde el portal de la empresa…</p>' : safeDesc}
      </div>

      <div class="drawer-portal-box">
        <h4>Ver vacantes similares en portales de Colombia</h4>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          ${similarPortals
            .map(
              (p) =>
                `<a class="portal-link" href="${EmpleoCO.escapeHtml(p.url)}" target="_blank" rel="noopener noreferrer">${EmpleoCO.escapeHtml(p.name)} ↗</a>`
            )
            .join('')}
        </div>
      </div>
    `;

    dom.drawerSaveBtn.textContent = isSaved ? '★ Guardada' : '☆ Guardar';
    dom.drawerSaveBtn.classList.toggle('is-saved', isSaved);
    dom.drawerApplyLink.href = job.url;
  }

  function closeDetailDrawer() {
    state.activeJobId = null;
    dom.drawerBackdrop.classList.remove('is-open');
    dom.detailDrawer.classList.remove('is-open');
    dom.detailDrawer.setAttribute('aria-hidden', 'true');
  }

  /* ========================================================================
     Acciones de Datos (Guardar, Ocultar, Exclusiones, Carga en Vivo, Export)
     ======================================================================== */
  function toggleSaveJob(jobId) {
    if (state.savedIds.has(jobId)) {
      state.savedIds.delete(jobId);
      showToast('Oferta retirada de guardadas.');
    } else {
      state.savedIds.add(jobId);
      showToast('Oferta guardada en tu lista.');
    }
    saveCollection(STORAGE_KEYS.saved, state.savedIds);
    renderAll();
    if (state.activeJobId === jobId) {
      const job = getActiveCatalog().find((j) => j.id === jobId);
      if (job) renderDrawerContent(job, false);
    }
  }

  function hideJob(jobId) {
    state.hiddenIds.add(jobId);
    saveCollection(STORAGE_KEYS.hidden, state.hiddenIds);
    if (state.activeJobId === jobId) closeDetailDrawer();
    renderAll();
    showToast('Oferta ocultada de los resultados.', 'Deshacer', () => {
      state.hiddenIds.delete(jobId);
      saveCollection(STORAGE_KEYS.hidden, state.hiddenIds);
      renderAll();
    });
  }

  function addExcludeTerm(raw) {
    const pieces = String(raw || '')
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length >= 2);
    if (pieces.length === 0) return;

    const existingNorm = new Set(state.excludeTerms.map((t) => EmpleoCO.normalizeText(t)));
    let added = false;
    for (const p of pieces) {
      const norm = EmpleoCO.normalizeText(p);
      if (!existingNorm.has(norm)) {
        state.excludeTerms.push(p);
        existingNorm.add(norm);
        added = true;
      }
    }
    if (added) {
      try {
        localStorage.setItem(STORAGE_KEYS.excludes, JSON.stringify(state.excludeTerms));
      } catch (_) {}
      state.visibleCount = PAGE_SIZE;
      renderAll();
    }
  }

  function removeExcludeTerm(term) {
    const targetNorm = EmpleoCO.normalizeText(term);
    state.excludeTerms = state.excludeTerms.filter((t) => EmpleoCO.normalizeText(t) !== targetNorm);
    try {
      localStorage.setItem(STORAGE_KEYS.excludes, JSON.stringify(state.excludeTerms));
    } catch (_) {}
    renderAll();
  }

  function resetFilters() {
    state.query = '';
    state.city = 'todas';
    state.modality = 'presencial';
    state.dateRange = '7';
    state.minSalaryCOP = 0;
    state.onlyWithSalary = false;
    state.contractType = 'todas';
    state.excludeTerms = [];
    state.selectedSources.clear();
    state.onlySaved = false;
    state.visibleCount = PAGE_SIZE;
    dom.searchInput.value = '';
    dom.citySelect.value = 'todas';
    try {
      localStorage.setItem(STORAGE_KEYS.excludes, '[]');
    } catch (_) {}
    renderAll();
  }

  async function refreshLiveSources(forceFresh) {
    if (state.isLoading) return;

    if (!forceFresh) {
      const cached = loadJobsCache();
      if (cached && cached.jobs.length > 0) {
        state.liveJobs = cached.jobs.map((j) =>
          Object.assign({}, j, EmpleoCO.parseDateInfo(j.publishedAt))
        );
        state.lastUpdatedAt = cached.savedAt;
        renderAll();
      }
    }

    state.isLoading = true;
    state.sourceTelemetry.clear();
    const startAll = performance.now();
    const partialBucket = new Map();
    renderTelemetry();
    if (getActiveCatalog().length === 0) {
      renderJobCards(EmpleoCO.applyFilters([], state));
    }

    const result = await EmpleoCO.fetchAllSources(
      {
        sources: state.sources,
        apiKeys: state.apiKeys,
        query: state.query,
        city: state.city,
        dateRange: state.dateRange,
      },
      (report) => {
        state.sourceTelemetry.set(report.id, report);
        if (report.status === 'ok' && Array.isArray(report.jobs) && report.jobs.length > 0) {
          partialBucket.set(report.id, report.jobs);
          const progressive = EmpleoCO.deduplicateJobs(Array.from(partialBucket.values()).flat());
          state.liveJobs = progressive;
          state.fetchElapsedMs = Math.round(performance.now() - startAll);
          state.lastUpdatedAt = Date.now();
          renderAll();
        } else {
          renderTelemetry();
        }
      }
    );

    state.isLoading = false;
    state.fetchElapsedMs = Math.round(performance.now() - startAll);
    if (result.jobs.length > 0) {
      state.liveJobs = result.jobs;
      state.lastUpdatedAt = Date.now();
      saveJobsCache(result.jobs);
    }
    renderAll();
  }

  /* ========================================================================
     Modal de Fuentes, APIs Opcionales y Exportación
     ======================================================================== */
  function openSourcesModal() {
    renderSourcesModalBody();
    dom.sourcesModal.classList.add('is-open');
    dom.sourcesModal.setAttribute('aria-hidden', 'false');
  }

  function closeSourcesModal() {
    dom.sourcesModal.classList.remove('is-open');
    dom.sourcesModal.setAttribute('aria-hidden', 'true');
  }

  function renderSourcesModalBody() {
    dom.modalBuiltInSources.innerHTML = state.sources
      .map(
        (s) => `
          <label class="source-check-item" style="border:1px solid var(--border-subtle); padding:8px 10px; border-radius:8px;">
            <span class="source-check-left">
              <input type="checkbox" data-toggle-source-id="${EmpleoCO.escapeHtml(s.id)}" ${s.enabled ? 'checked' : ''}>
              <span>
                <strong>${EmpleoCO.escapeHtml(s.label)}</strong>
                <small style="display:block; color:var(--ink-muted); font-size:0.74rem;">${EmpleoCO.escapeHtml(s.category || s.type)}</small>
              </span>
            </span>
            ${s.custom ? `<button type="button" class="btn btn-ghost btn-sm" data-delete-custom-source="${EmpleoCO.escapeHtml(s.id)}">Quitar</button>` : `<span class="source-mini-count">${EmpleoCO.escapeHtml(s.type)}</span>`}
          </label>
        `
      )
      .join('');

    dom.joobleKeyInput.value = state.apiKeys.jooble || '';
    dom.jsearchKeyInput.value = state.apiKeys.jsearch || '';
    dom.demoModeToggle.checked = state.demoEnabled;
  }

  function exportFiltered(format) {
    const rows = state.lastFiltered || [];
    if (rows.length === 0) {
      showToast('No hay ofertas filtradas para exportar.');
      return;
    }

    let content = '';
    let mime = '';
    let ext = '';

    if (format === 'json') {
      content = JSON.stringify(
        rows.map((j) => ({
          titulo: j.title,
          empresa: j.company,
          ciudad: j.cityName,
          modalidad: EmpleoCO.MODALITY_LABELS[j.modality],
          salario: j.salary ? j.salary.display : '',
          salario_min_cop: j.salary ? j.salary.minCOP : null,
          contrato: EmpleoCO.CONTRACT_LABELS[j.contractType],
          publicado: j.dateLabel,
          fuente: j.sourceLabel,
          url: j.url,
        })),
        null,
        2
      );
      mime = 'application/json;charset=utf-8';
      ext = 'json';
    } else {
      const esc = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
      const header = ['Título', 'Empresa', 'Ciudad', 'Modalidad', 'Salario', 'Contrato', 'Publicado', 'Fuente', 'Enlace'];
      const lines = [header.map(esc).join(',')];
      for (const j of rows) {
        lines.push(
          [
            j.title,
            j.company,
            j.cityName,
            EmpleoCO.MODALITY_LABELS[j.modality],
            j.salary ? j.salary.display : 'No publicado',
            EmpleoCO.CONTRACT_LABELS[j.contractType],
            j.dateLabel,
            j.sourceLabel,
            j.url,
          ]
            .map(esc)
            .join(',')
        );
      }
      // BOM UTF-8 para abrir tildes correctamente en Excel
      content = '\uFEFF' + lines.join('\r\n');
      mime = 'text/csv;charset=utf-8';
      ext = 'csv';
    }

    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ofertas-colombia-${new Date().toISOString().slice(0, 10)}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast(`Exportadas ${rows.length} ofertas en formato ${ext.toUpperCase()}.`);
  }

  /* ========================================================================
     Eventos e Inicialización
     ======================================================================== */
  function bindEvents() {
    // Búsqueda principal en tiempo real (debounce ultra corto de 90 ms)
    let searchTimer = null;
    dom.searchInput.addEventListener('input', () => {
      state.query = dom.searchInput.value;
      state.visibleCount = PAGE_SIZE;
      state.focusedIndex = -1;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => renderAll(), 90);
    });

    dom.searchClearBtn.addEventListener('click', () => {
      state.query = '';
      dom.searchInput.value = '';
      dom.searchInput.focus();
      renderAll();
    });

    dom.citySelect.addEventListener('change', () => {
      state.city = dom.citySelect.value;
      state.visibleCount = PAGE_SIZE;
      renderAll();
    });

    dom.searchForm.addEventListener('submit', (e) => {
      e.preventDefault();
      state.query = dom.searchInput.value;
      state.city = dom.citySelect.value;
      state.visibleCount = PAGE_SIZE;
      renderAll();
      // Si hay claves BYOK (Jooble / JSearch) que dependen de la query, refrescar APIs
      if (state.apiKeys.jooble || state.apiKeys.jsearch || state.liveJobs.length === 0) {
        refreshLiveSources(true);
      }
    });

    // Chips de ciudades y cargos rápidos
    dom.quickCities.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-quick-city]');
      if (!btn) return;
      state.city = btn.getAttribute('data-quick-city');
      dom.citySelect.value = state.city;
      state.visibleCount = PAGE_SIZE;
      renderAll();
    });

    dom.quickRoles.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-quick-role]');
      if (!btn) return;
      const role = btn.getAttribute('data-quick-role');
      state.query = EmpleoCO.normalizeText(state.query) === EmpleoCO.normalizeText(role) ? '' : role;
      dom.searchInput.value = state.query;
      state.visibleCount = PAGE_SIZE;
      renderAll();
    });

    // Lanzador multi-portal Top 4 + Copiar búsqueda avanzada
    dom.openTopPortalsBtn.addEventListener('click', () => {
      const topLinks = EmpleoCO.buildPortalLinks(state).filter((p) => p.top);
      let blocked = 0;
      for (const p of topLinks) {
        const win = window.open(p.url, '_blank', 'noopener,noreferrer');
        if (!win) blocked += 1;
      }
      if (blocked > 0) {
        showToast('Tu navegador bloqueó varias pestañas emergentes. Haz clic en cada portal individualmente o permite ventanas emergentes.');
      } else {
        showToast('Se abrieron Computrabajo, ElEmpleo, Magneto 365 y LinkedIn con tus filtros.');
      }
    });

    // Panel de filtros: Modalidad
    dom.modalityGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-modality]');
      if (!btn) return;
      state.modality = btn.getAttribute('data-modality');
      state.visibleCount = PAGE_SIZE;
      renderAll();
    });

    // Fecha de publicación
    dom.datePills.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-date-range]');
      if (!btn) return;
      state.dateRange = btn.getAttribute('data-date-range');
      state.visibleCount = PAGE_SIZE;
      renderAll();
    });

    // Salario presets + slider + checkbox
    dom.salaryPills.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-salary-preset]');
      if (!btn) return;
      state.minSalaryCOP = Number(btn.getAttribute('data-salary-preset')) || 0;
      state.visibleCount = PAGE_SIZE;
      renderAll();
    });

    dom.salarySlider.addEventListener('input', () => {
      state.minSalaryCOP = Number(dom.salarySlider.value) || 0;
      state.visibleCount = PAGE_SIZE;
      renderAll();
    });

    dom.onlyWithSalaryCheck.addEventListener('change', () => {
      state.onlyWithSalary = dom.onlyWithSalaryCheck.checked;
      state.visibleCount = PAGE_SIZE;
      renderAll();
    });

    dom.contractSelect.addEventListener('change', () => {
      state.contractType = dom.contractSelect.value;
      state.visibleCount = PAGE_SIZE;
      renderAll();
    });

    // Exclusión de palabras clave
    dom.addExcludeBtn.addEventListener('click', () => {
      addExcludeTerm(dom.excludeInput.value);
      dom.excludeInput.value = '';
      dom.excludeInput.focus();
    });

    dom.excludeInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ',') {
        e.preventDefault();
        addExcludeTerm(dom.excludeInput.value);
        dom.excludeInput.value = '';
      }
    });

    dom.excludeChips.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-remove-exclude]');
      if (!btn) return;
      removeExcludeTerm(btn.getAttribute('data-remove-exclude'));
    });

    dom.excludeSuggestions.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-add-exclude]');
      if (!btn) return;
      addExcludeTerm(btn.getAttribute('data-add-exclude'));
    });

    // Filtro por fuentes
    dom.sourceChecklist.addEventListener('change', (e) => {
      const input = e.target.closest('[data-source-filter]');
      if (!input) return;
      const srcId = input.getAttribute('data-source-filter');
      if (input.checked) state.selectedSources.add(srcId);
      else state.selectedSources.delete(srcId);
      state.visibleCount = PAGE_SIZE;
      renderAll();
    });

    dom.clearFiltersBtn.addEventListener('click', resetFilters);

    // Barra de tags activos
    dom.activeFiltersBar.addEventListener('click', (e) => {
      if (e.target.closest('#clearAllTagsBtn')) {
        resetFilters();
        return;
      }
      const btn = e.target.closest('[data-clear-tag]');
      if (!btn) return;
      const act = btn.getAttribute('data-clear-tag');
      if (act === 'clear-saved') state.onlySaved = false;
      else if (act === 'clear-city') { state.city = 'todas'; dom.citySelect.value = 'todas'; }
      else if (act === 'clear-modality') state.modality = 'todas';
      else if (act === 'clear-date') state.dateRange = '7';
      else if (act === 'clear-salary') state.minSalaryCOP = 0;
      else if (act === 'clear-with-salary') state.onlyWithSalary = false;
      else if (act === 'clear-contract') state.contractType = 'todas';
      else if (act === 'clear-sources') state.selectedSources.clear();
      else if (act.startsWith('remove-exclude:')) removeExcludeTerm(act.slice('remove-exclude:'.length));
      renderAll();
    });

    // Ordenamiento y botones de resultados
    dom.sortSelect.addEventListener('change', () => {
      state.sortBy = dom.sortSelect.value;
      renderAll();
    });

    dom.refreshBtn.addEventListener('click', () => {
      refreshLiveSources(true);
      showToast('Actualizando vacantes en tiempo real…');
    });

    dom.savedFilterBtn.addEventListener('click', () => {
      state.onlySaved = !state.onlySaved;
      dom.savedFilterBtn.classList.toggle('btn-primary', state.onlySaved);
      renderAll();
    });

    dom.themeBtn.addEventListener('click', () => {
      const cur = document.documentElement.getAttribute('data-theme') || 'light';
      applyTheme(cur === 'dark' ? 'light' : 'dark');
    });

    // Interacción con tarjetas de ofertas
    dom.jobsList.addEventListener('click', (e) => {
      const actionEl = e.target.closest('[data-action]');
      if (actionEl) {
        const action = actionEl.getAttribute('data-action');
        if (action === 'apply') {
          e.stopPropagation();
          return;
        }
        e.stopPropagation();
        const jid = actionEl.getAttribute('data-job-id');
        if (action === 'save') toggleSaveJob(jid);
        else if (action === 'hide') hideJob(jid);
        else if (action === 'detail') openDetailDrawer(jid);
        return;
      }
      const card = e.target.closest('.job-card');
      if (card) {
        state.focusedIndex = Number(card.getAttribute('data-index'));
        openDetailDrawer(card.getAttribute('data-job-id'));
      }
    });

    // Drawer detalle
    dom.drawerCloseBtn.addEventListener('click', closeDetailDrawer);
    dom.drawerBackdrop.addEventListener('click', () => {
      closeDetailDrawer();
      dom.filtersPanel.classList.remove('is-mobile-open');
    });
    dom.drawerSaveBtn.addEventListener('click', () => {
      if (state.activeJobId) toggleSaveJob(state.activeJobId);
    });
    dom.drawerCopyBtn.addEventListener('click', async () => {
      const job = getActiveCatalog().find((j) => j.id === state.activeJobId);
      if (!job) return;
      try {
        await navigator.clipboard.writeText(job.url);
        showToast('Enlace de la vacante copiado al portapapeles.');
      } catch (_) {
        showToast('No se pudo copiar automáticamente; usa el botón Postularme.');
      }
    });

    // Filtros móvil
    dom.mobileFilterTrigger.addEventListener('click', () => {
      dom.filtersPanel.classList.add('is-mobile-open');
      dom.drawerBackdrop.classList.add('is-open');
    });
    dom.mobileFilterClose.addEventListener('click', () => {
      dom.filtersPanel.classList.remove('is-mobile-open');
      dom.drawerBackdrop.classList.remove('is-open');
    });

    // Modal de Fuentes y APIs
    dom.sourcesBtn.addEventListener('click', openSourcesModal);
    dom.sourcesModalClose.addEventListener('click', closeSourcesModal);
    dom.sourcesModal.addEventListener('click', (e) => {
      if (e.target === dom.sourcesModal) closeSourcesModal();
    });

    dom.modalBuiltInSources.addEventListener('change', (e) => {
      const cb = e.target.closest('[data-toggle-source-id]');
      if (!cb) return;
      const id = cb.getAttribute('data-toggle-source-id');
      const src = state.sources.find((s) => s.id === id);
      if (src) src.enabled = cb.checked;
    });

    dom.modalBuiltInSources.addEventListener('click', (e) => {
      const del = e.target.closest('[data-delete-custom-source]');
      if (!del) return;
      const id = del.getAttribute('data-delete-custom-source');
      state.sources = state.sources.filter((s) => s.id !== id);
      renderSourcesModalBody();
    });

    dom.addCustomAtsBtn.addEventListener('click', () => {
      const type = dom.customAtsType.value;
      const slug = dom.customAtsSlug.value.trim();
      const label = dom.customAtsLabel.value.trim() || slug;
      if (!slug) {
        showToast('Escribe el identificador (slug) de la empresa.');
        return;
      }
      const id = `custom:${type}:${slug}`;
      if (state.sources.some((s) => s.id === id)) {
        showToast('Esa fuente ya está registrada.');
        return;
      }
      state.sources.push({
        id,
        type,
        slug,
        label,
        category: 'Empresa personalizada',
        enabled: true,
        custom: true,
      });
      dom.customAtsSlug.value = '';
      dom.customAtsLabel.value = '';
      renderSourcesModalBody();
      showToast(`Fuente «${label}» agregada.`);
    });

    dom.saveSourcesBtn.addEventListener('click', () => {
      state.apiKeys = {
        jooble: dom.joobleKeyInput.value.trim(),
        jsearch: dom.jsearchKeyInput.value.trim(),
      };
      state.demoEnabled = dom.demoModeToggle.checked;
      try {
        localStorage.setItem(STORAGE_KEYS.sources, JSON.stringify(state.sources));
        localStorage.setItem(STORAGE_KEYS.apiKeys, JSON.stringify(state.apiKeys));
      } catch (_) {}
      closeSourcesModal();
      refreshLiveSources(true);
      showToast('Configuración guardada. Actualizando fuentes…');
    });

    dom.exportCsvBtn.addEventListener('click', () => exportFiltered('csv'));
    dom.exportJsonBtn.addEventListener('click', () => exportFiltered('json'));

    // Modal de atajos
    dom.shortcutsBtn.addEventListener('click', () => {
      dom.shortcutsModal.classList.add('is-open');
      dom.shortcutsModal.setAttribute('aria-hidden', 'false');
    });
    dom.shortcutsModalClose.addEventListener('click', () => {
      dom.shortcutsModal.classList.remove('is-open');
      dom.shortcutsModal.setAttribute('aria-hidden', 'true');
    });
    dom.shortcutsModal.addEventListener('click', (e) => {
      if (e.target === dom.shortcutsModal) {
        dom.shortcutsModal.classList.remove('is-open');
        dom.shortcutsModal.setAttribute('aria-hidden', 'true');
      }
    });

    // Atajos de teclado globales para velocidad extrema
    document.addEventListener('keydown', (e) => {
      const tag = (e.target && e.target.tagName) || '';
      const isTyping = ['INPUT', 'TEXTAREA', 'SELECT'].includes(tag);

      if (e.key === 'Escape') {
        closeDetailDrawer();
        closeSourcesModal();
        dom.shortcutsModal.classList.remove('is-open');
        dom.filtersPanel.classList.remove('is-mobile-open');
        dom.drawerBackdrop.classList.remove('is-open');
        return;
      }

      if (e.key === '/' && !isTyping) {
        e.preventDefault();
        dom.searchInput.focus();
        dom.searchInput.select();
        return;
      }

      if (isTyping) return;

      if (e.key === '?') {
        e.preventDefault();
        dom.shortcutsModal.classList.toggle('is-open');
      } else if (e.key === 'j' || e.key === 'ArrowDown') {
        if (state.lastFiltered.length === 0) return;
        e.preventDefault();
        const maxIdx = Math.min(state.lastFiltered.length, state.visibleCount) - 1;
        state.focusedIndex = Math.min(maxIdx, state.focusedIndex + 1);
        highlightFocusedCard();
      } else if (e.key === 'k' || e.key === 'ArrowUp') {
        if (state.lastFiltered.length === 0) return;
        e.preventDefault();
        state.focusedIndex = Math.max(0, state.focusedIndex - 1);
        highlightFocusedCard();
      } else if (e.key === 'Enter' && state.focusedIndex >= 0 && state.lastFiltered[state.focusedIndex]) {
        e.preventDefault();
        openDetailDrawer(state.lastFiltered[state.focusedIndex].id);
      } else if (e.key.toLowerCase() === 's' && state.focusedIndex >= 0 && state.lastFiltered[state.focusedIndex]) {
        e.preventDefault();
        toggleSaveJob(state.lastFiltered[state.focusedIndex].id);
      } else if (e.key.toLowerCase() === 'x' && state.focusedIndex >= 0 && state.lastFiltered[state.focusedIndex]) {
        e.preventDefault();
        hideJob(state.lastFiltered[state.focusedIndex].id);
      } else if (e.key.toLowerCase() === 'r' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        refreshLiveSources(true);
      }
    });
  }

  function highlightFocusedCard() {
    const cards = dom.jobsList.querySelectorAll('.job-card');
    cards.forEach((c, idx) => {
      const focused = idx === state.focusedIndex;
      c.classList.toggle('is-focused', focused);
      if (focused) c.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  }

  function cacheDom() {
    dom.searchForm = $('searchForm');
    dom.searchInput = $('searchInput');
    dom.searchClearBtn = $('searchClearBtn');
    dom.citySelect = $('citySelect');
    dom.quickCities = $('quickCities');
    dom.quickRoles = $('quickRoles');
    dom.portalLinksWrap = $('portalLinksWrap');
    dom.openTopPortalsBtn = $('openTopPortalsBtn');
    dom.heroStatusDot = $('heroStatusDot');
    dom.heroStatusText = $('heroStatusText');

    dom.filtersPanel = $('filtersPanel');
    dom.modalityGroup = $('modalityGroup');
    dom.datePills = $('datePills');
    dom.salaryPills = $('salaryPills');
    dom.salarySlider = $('salarySlider');
    dom.salaryValueLabel = $('salaryValueLabel');
    dom.onlyWithSalaryCheck = $('onlyWithSalaryCheck');
    dom.contractSelect = $('contractSelect');
    dom.excludeInput = $('excludeInput');
    dom.addExcludeBtn = $('addExcludeBtn');
    dom.excludeChips = $('excludeChips');
    dom.excludeSuggestions = $('excludeSuggestions');
    dom.sourceChecklist = $('sourceChecklist');
    dom.clearFiltersBtn = $('clearFiltersBtn');
    dom.mobileFilterTrigger = $('mobileFilterTrigger');
    dom.mobileFilterCount = $('mobileFilterCount');
    dom.mobileFilterClose = $('mobileFilterClose');

    dom.resultsCount = $('resultsCount');
    dom.resultsSubmeta = $('resultsSubmeta');
    dom.sortSelect = $('sortSelect');
    dom.refreshBtn = $('refreshBtn');
    dom.telemetryPills = $('telemetryPills');
    dom.telemetrySpeed = $('telemetrySpeed');
    dom.noticeBanner = $('noticeBanner');
    dom.noticeText = $('noticeText');
    dom.noticeActions = $('noticeActions');
    dom.activeFiltersBar = $('activeFiltersBar');
    dom.jobsList = $('jobsList');
    dom.loadMoreWrap = $('loadMoreWrap');

    dom.savedFilterBtn = $('savedFilterBtn');
    dom.savedCountBadge = $('savedCountBadge');
    dom.sourcesBtn = $('sourcesBtn');
    dom.shortcutsBtn = $('shortcutsBtn');
    dom.themeBtn = $('themeBtn');

    dom.drawerBackdrop = $('drawerBackdrop');
    dom.detailDrawer = $('detailDrawer');
    dom.drawerHeaderMeta = $('drawerHeaderMeta');
    dom.drawerCloseBtn = $('drawerCloseBtn');
    dom.drawerBody = $('drawerBody');
    dom.drawerSaveBtn = $('drawerSaveBtn');
    dom.drawerCopyBtn = $('drawerCopyBtn');
    dom.drawerApplyLink = $('drawerApplyLink');

    dom.sourcesModal = $('sourcesModal');
    dom.sourcesModalClose = $('sourcesModalClose');
    dom.modalBuiltInSources = $('modalBuiltInSources');
    dom.customAtsType = $('customAtsType');
    dom.customAtsSlug = $('customAtsSlug');
    dom.customAtsLabel = $('customAtsLabel');
    dom.addCustomAtsBtn = $('addCustomAtsBtn');
    dom.joobleKeyInput = $('joobleKeyInput');
    dom.jsearchKeyInput = $('jsearchKeyInput');
    dom.demoModeToggle = $('demoModeToggle');
    dom.exportCsvBtn = $('exportCsvBtn');
    dom.exportJsonBtn = $('exportJsonBtn');
    dom.saveSourcesBtn = $('saveSourcesBtn');

    dom.shortcutsModal = $('shortcutsModal');
    dom.shortcutsModalClose = $('shortcutsModalClose');
    dom.toastContainer = $('toastContainer');
  }

  function init() {
    cacheDom();
    loadPersistedState();
    populateCitySelect();
    dom.searchInput.value = state.query;
    bindEvents();
    renderAll();
    refreshLiveSources(false);
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);
