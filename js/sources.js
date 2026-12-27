/**
 * EmpleoRápido CO — Conectores en vivo para APIs públicas (CORS) y agregadores opcionales de Colombia.
 */
(function (global) {
  'use strict';

  const EmpleoCO = (global.EmpleoCO = global.EmpleoCO || {});

  async function fetchJson(url, options, timeoutMs) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs || 8500);
    try {
      const res = await fetch(url, Object.assign({}, options || {}, { signal: controller.signal }));
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * 1. SmartRecruiters Public Posting API (soporta filtro country=co directo)
   */
  async function fetchSmartRecruiters(source) {
    const url = `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(source.slug)}/postings?country=co&limit=100`;
    const data = await fetchJson(url, {}, 8500);
    const items = Array.isArray(data.content) ? data.content : [];
    return items.map((item) => {
      const loc = item.location || {};
      const locParts = [loc.city, loc.region, loc.country ? loc.country.toUpperCase() : 'Colombia'].filter(Boolean);
      const fullLoc = EmpleoCO.cleanLocationText(loc.fullLocation || locParts.join(', ') || 'Colombia');
      const companyName = (item.company && item.company.name) || source.label;
      return EmpleoCO.normalizeJob({
        id: `sr-${source.slug}-${item.id}`,
        title: item.name,
        company: companyName,
        sourceId: source.id,
        sourceLabel: source.label,
        sourceType: 'smartrecruiters',
        locationText: fullLoc,
        modalityFlags: { remote: Boolean(loc.remote), hybrid: Boolean(loc.hybrid) },
        rawContract: (item.typeOfEmployment && item.typeOfEmployment.label) || '',
        department: (item.department && item.department.label) || (item.function && item.function.label) || source.category || '',
        publishedAt: item.releasedDate,
        summary: [
          (item.function && item.function.label) || '',
          (item.experienceLevel && item.experienceLevel.label) || '',
          (item.typeOfEmployment && item.typeOfEmployment.label) || '',
          fullLoc,
        ]
          .filter(Boolean)
          .join(' · '),
        url: `https://jobs.smartrecruiters.com/${encodeURIComponent(source.slug)}/${encodeURIComponent(item.id)}`,
        detailFetchRef: {
          type: 'smartrecruiters',
          slug: source.slug,
          postingId: item.id,
        },
      });
    });
  }

  /**
   * Carga bajo demanda el detalle completo de una oferta de SmartRecruiters al abrir el panel lateral.
   */
  EmpleoCO.fetchJobDetail = async function (job) {
    if (!job || !job.detailFetchRef) return null;
    if (job.detailFetchRef.type === 'smartrecruiters') {
      const { slug, postingId } = job.detailFetchRef;
      const url = `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(slug)}/postings/${encodeURIComponent(postingId)}`;
      const detail = await fetchJson(url, {}, 7500);
      const sections = (detail.jobAd && detail.jobAd.sections) || {};
      const parts = [];
      const addSection = (heading, sec) => {
        if (sec && sec.text) {
          parts.push(`<h3>${EmpleoCO.escapeHtml(sec.title || heading)}</h3>${sec.text}`);
        }
      };
      addSection('Descripción del cargo', sections.jobDescription);
      addSection('Requisitos y perfil', sections.qualifications);
      addSection('Información adicional', sections.additionalInformation);
      addSection('Sobre la empresa', sections.companyDescription);
      const html = parts.join('');
      const plain = EmpleoCO.stripHtml(html);
      const salary = job.salary || EmpleoCO.extractSalary('', plain);
      return {
        descriptionHtml: html,
        descriptionText: plain,
        applyUrl: detail.applyUrl || detail.postingUrl || job.url,
        salary,
      };
    }
    return null;
  };

  /**
   * 2. Ashby Public Job Posting API (incluye workplaceType, compensación y descripción HTML completa)
   */
  async function fetchAshby(source) {
    const url = `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(source.slug)}?includeCompensation=true`;
    const data = await fetchJson(url, {}, 9000);
    const items = Array.isArray(data.jobs) ? data.jobs : [];
    const results = [];

    for (const item of items) {
      if (item.isListed === false) continue;
      const postal = (item.address && item.address.postalAddress) || {};
      const secLocs = Array.isArray(item.secondaryLocations)
        ? item.secondaryLocations.map((s) => s.location || '').join(', ')
        : '';
      const locStr = [item.location, postal.addressLocality, postal.addressRegion, postal.addressCountry, secLocs]
        .filter(Boolean)
        .join(', ');

      if (!EmpleoCO.isColombiaLocation(locStr, postal.addressCountry, item.title)) {
        continue;
      }

      const compSummary =
        (item.compensation && item.compensation.compensationTierSummary) ||
        (item.compensation && item.compensation.scrapeableCompensationSalarySummary) ||
        '';

      results.push(
        EmpleoCO.normalizeJob({
          id: `ashby-${source.slug}-${item.id}`,
          title: item.title,
          company: source.label,
          sourceId: source.id,
          sourceLabel: source.label,
          sourceType: 'ashby',
          locationText: item.location || postal.addressLocality || 'Colombia',
          modalityFlags: {
            workplaceType: item.workplaceType,
            remote: item.isRemote === true && item.workplaceType === 'Remote',
            hybrid: item.workplaceType === 'Hybrid',
          },
          rawContract: item.employmentType || '',
          department: item.department || item.team || source.category || '',
          salaryText: compSummary,
          publishedAt: item.publishedAt || item.updatedAt,
          descriptionHtml: item.descriptionHtml || '',
          descriptionText: item.descriptionPlain || '',
          url: item.jobUrl || item.applyUrl || `https://jobs.ashbyhq.com/${source.slug}/${item.id}`,
        })
      );
    }
    return results;
  }

  /**
   * 3. Greenhouse Public Job Board API (para empresas añadidas por el usuario)
   */
  async function fetchGreenhouse(source) {
    const url = `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(source.slug)}/jobs?content=true`;
    const data = await fetchJson(url, {}, 9000);
    const items = Array.isArray(data.jobs) ? data.jobs : [];
    return items
      .filter((item) => {
        const loc = (item.location && item.location.name) || '';
        return EmpleoCO.isColombiaLocation(loc, '', item.title);
      })
      .map((item) =>
        EmpleoCO.normalizeJob({
          id: `gh-${source.slug}-${item.id}`,
          title: item.title,
          company: source.label,
          sourceId: source.id,
          sourceLabel: source.label,
          sourceType: 'greenhouse',
          locationText: (item.location && item.location.name) || 'Colombia',
          department:
            (Array.isArray(item.departments) && item.departments[0] && item.departments[0].name) || source.category || '',
          publishedAt: item.updated_at || item.first_published,
          descriptionHtml: item.content || '',
          url: item.absolute_url || '#',
        })
      );
  }

  /**
   * 4. Lever Public Postings API (para empresas añadidas por el usuario)
   */
  async function fetchLever(source) {
    const url = `https://api.lever.co/v0/postings/${encodeURIComponent(source.slug)}?mode=json`;
    const items = await fetchJson(url, {}, 9000);
    if (!Array.isArray(items)) return [];
    return items
      .filter((item) => {
        const loc = (item.categories && item.categories.location) || '';
        return EmpleoCO.isColombiaLocation(loc, item.country, item.text);
      })
      .map((item) =>
        EmpleoCO.normalizeJob({
          id: `lever-${source.slug}-${item.id}`,
          title: item.text,
          company: source.label,
          sourceId: source.id,
          sourceLabel: source.label,
          sourceType: 'lever',
          locationText: (item.categories && item.categories.location) || 'Colombia',
          modalityFlags: { workplaceType: item.workplaceType },
          rawContract: (item.categories && item.categories.commitment) || '',
          department: (item.categories && (item.categories.department || item.categories.team)) || '',
          publishedAt: item.createdAt,
          descriptionHtml: item.description || '',
          descriptionText: item.descriptionPlain || '',
          url: item.hostedUrl || item.applyUrl || '#',
        })
      );
  }

  /**
   * 5. ReliefWeb Jobs API (vacantes presenciales de ONGs, salud, ingeniería y gestión en toda Colombia)
   */
  async function fetchReliefWeb(source) {
    const params = new URLSearchParams();
    params.set('appname', 'empleorapido-colombia');
    params.set('limit', '40');
    params.set('preset', 'latest');
    params.set('filter[field]', 'country.name');
    params.set('filter[value]', 'Colombia');
    ['title', 'body', 'url', 'date.created', 'source.name', 'city.name', 'type.name', 'career_categories.name'].forEach(
      (f) => params.append('fields[include][]', f)
    );
    const url = `https://api.reliefweb.int/v1/jobs?${params.toString()}`;
    const data = await fetchJson(url, {}, 9000);
    const items = Array.isArray(data.data) ? data.data : [];
    return items.map((entry) => {
      const f = entry.fields || {};
      const org = (Array.isArray(f.source) && f.source[0] && f.source[0].name) || 'Organización en Colombia';
      const cityStr =
        (Array.isArray(f.city) && f.city.map((c) => c.name).filter(Boolean).join(', ')) || 'Colombia';
      const cat =
        (Array.isArray(f.career_categories) && f.career_categories[0] && f.career_categories[0].name) || 'Proyectos y Campo';
      const typeName = (Array.isArray(f.type) && f.type[0] && f.type[0].name) || '';
      return EmpleoCO.normalizeJob({
        id: `rw-${entry.id}`,
        title: f.title,
        company: org,
        sourceId: source.id,
        sourceLabel: source.label,
        sourceType: 'reliefweb',
        locationText: `${cityStr}, Colombia`,
        rawContract: typeName,
        department: cat,
        publishedAt: f.date && f.date.created,
        descriptionText: f.body || '',
        descriptionHtml: f.body ? `<p>${EmpleoCO.escapeHtml(f.body).replace(/\n\n+/g, '</p><p>').replace(/\n/g, '<br>')}</p>` : '',
        url: f.url || `https://reliefweb.int/job/${entry.id}`,
      });
    });
  }

  /**
   * 6. The Muse Public API (Bogotá y Medellín)
   */
  async function fetchTheMuse(source) {
    const urls = [
      'https://www.themuse.com/api/public/jobs?location=Bogota%2C%20Colombia&page=1',
      'https://www.themuse.com/api/public/jobs?location=Medellin%2C%20Colombia&page=1',
    ];
    const settled = await Promise.allSettled(urls.map((u) => fetchJson(u, {}, 8500)));
    const all = [];
    for (const res of settled) {
      if (res.status !== 'fulfilled') continue;
      const items = Array.isArray(res.value.results) ? res.value.results : [];
      for (const item of items) {
        const locs = Array.isArray(item.locations) ? item.locations.map((l) => l.name).join(', ') : 'Colombia';
        if (!EmpleoCO.isColombiaLocation(locs, '', item.name)) continue;
        all.push(
          EmpleoCO.normalizeJob({
            id: `muse-${item.id}`,
            title: item.name,
            company: (item.company && item.company.name) || 'Empresa internacional',
            sourceId: source.id,
            sourceLabel: source.label,
            sourceType: 'themuse',
            locationText: locs,
            department: (Array.isArray(item.categories) && item.categories[0] && item.categories[0].name) || '',
            publishedAt: item.publication_date,
            descriptionHtml: item.contents || '',
            url: (item.refs && item.refs.landing_page) || '#',
          })
        );
      }
    }
    return all;
  }

  /**
   * 7. Jobicy LATAM (opcional, útil si se activa Híbrido/Remoto/Todas)
   */
  async function fetchJobicy(source) {
    const url = 'https://jobicy.com/api/v2/remote-jobs?count=40&geo=latam';
    const data = await fetchJson(url, {}, 8500);
    const items = Array.isArray(data.jobs) ? data.jobs : [];
    return items.map((item) =>
      EmpleoCO.normalizeJob({
        id: `jobicy-${item.id}`,
        title: item.jobTitle,
        company: item.companyName,
        sourceId: source.id,
        sourceLabel: source.label,
        sourceType: 'jobicy',
        locationText: item.jobGeo || 'Colombia / LATAM',
        modality: 'remoto',
        rawContract: Array.isArray(item.jobType) ? item.jobType.join(', ') : '',
        department: Array.isArray(item.jobIndustry) ? item.jobIndustry[0] : '',
        salaryText:
          item.annualSalaryMin && item.annualSalaryMax
            ? `${item.salaryCurrency || 'USD'} ${item.annualSalaryMin}-${item.annualSalaryMax} annual`
            : '',
        publishedAt: item.pubDate,
        descriptionHtml: item.jobDescription || item.jobExcerpt || '',
        url: item.url || '#',
      })
    );
  }

  /**
   * 8. Remotive Global (opcional)
   */
  async function fetchRemotive(source) {
    const url = 'https://remotive.com/api/remote-jobs?limit=40';
    const data = await fetchJson(url, {}, 8500);
    const items = Array.isArray(data.jobs) ? data.jobs : [];
    return items.map((item) =>
      EmpleoCO.normalizeJob({
        id: `remotive-${item.id}`,
        title: item.title,
        company: item.company_name,
        sourceId: source.id,
        sourceLabel: source.label,
        sourceType: 'remotive',
        locationText: item.candidate_required_location || 'Remoto Global',
        modality: 'remoto',
        rawContract: item.job_type || '',
        department: item.category || '',
        salaryText: item.salary || '',
        publishedAt: item.publication_date,
        descriptionHtml: item.description || '',
        url: item.url || '#',
      })
    );
  }

  /**
   * 9. Conector BYOK Opcional: Jooble Colombia API (gratis en co.jooble.org/api/about)
   */
  async function fetchJoobleColombia(apiKey, query, cityObj) {
    const url = `https://co.jooble.org/api/${encodeURIComponent(apiKey.trim())}`;
    const body = {
      keywords: (query || '').trim() || 'empleo presencial',
      location: cityObj && cityObj.id !== 'todas' ? cityObj.short : 'Colombia',
      page: '1',
    };
    const data = await fetchJson(
      url,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
      9500
    );
    const items = Array.isArray(data.jobs) ? data.jobs : [];
    return items.map((item, idx) =>
      EmpleoCO.normalizeJob({
        id: `jooble-${item.id || idx}-${Date.now()}`,
        title: item.title,
        company: item.company || item.source || 'Portal Colombia',
        sourceId: 'byok:jooble',
        sourceLabel: `Jooble CO (${item.source || 'Agregador'})`,
        sourceType: 'jooble',
        locationText: item.location || body.location,
        rawContract: item.type || '',
        salaryText: item.salary || '',
        publishedAt: item.updated,
        descriptionHtml: item.snippet || '',
        url: item.link || '#',
      })
    );
  }

  /**
   * 10. Conector BYOK Opcional: JSearch RapidAPI (Google Jobs Colombia: Computrabajo, LinkedIn, Indeed, ElEmpleo, Magneto)
   */
  async function fetchJSearchColombia(apiKey, query, cityObj, dateRange) {
    const cityPart = cityObj && cityObj.id !== 'todas' ? cityObj.short : 'Colombia';
    const q = `${(query || 'trabajo').trim()} presencial en ${cityPart} Colombia`;
    const dateMap = { '1': 'today', '3': '3days', '7': 'week', '30': 'month', all: 'all' };
    const params = new URLSearchParams({
      query: q,
      page: '1',
      num_pages: '1',
      country: 'co',
      date_posted: dateMap[dateRange] || 'all',
    });
    const url = `https://jsearch.p.rapidapi.com/search?${params.toString()}`;
    const data = await fetchJson(
      url,
      {
        headers: {
          'x-rapidapi-key': apiKey.trim(),
          'x-rapidapi-host': 'jsearch.p.rapidapi.com',
        },
      },
      10000
    );
    const items = Array.isArray(data.data) ? data.data : [];
    return items.map((item) => {
      const loc = [item.job_city, item.job_state, item.job_country || 'Colombia'].filter(Boolean).join(', ');
      let structuredSalary = null;
      if (item.job_min_salary) {
        const mult = (item.job_salary_period || '').toUpperCase() === 'YEAR' ? 1 / 12 : 1;
        const fx = (item.job_salary_currency || 'COP').toUpperCase() === 'USD' ? EmpleoCO.USD_TO_COP_ESTIMATE : 1;
        structuredSalary = {
          minCOP: item.job_min_salary * mult * fx,
          maxCOP: (item.job_max_salary || item.job_min_salary) * mult * fx,
          currency: 'COP',
        };
      }
      return EmpleoCO.normalizeJob({
        id: `jsearch-${item.job_id}`,
        title: item.job_title,
        company: item.employer_name,
        sourceId: 'byok:jsearch',
        sourceLabel: item.job_publisher ? `Google Jobs · ${item.job_publisher}` : 'Google Jobs CO',
        sourceType: 'jsearch',
        locationText: loc,
        modalityFlags: { remote: Boolean(item.job_is_remote), hybrid: false },
        rawContract: item.job_employment_type || '',
        structuredSalary,
        publishedAt: item.job_posted_at_datetime_utc || (item.job_posted_at_timestamp ? item.job_posted_at_timestamp * 1000 : 0),
        descriptionText: item.job_description || '',
        descriptionHtml: item.job_description
          ? `<p>${EmpleoCO.escapeHtml(item.job_description).replace(/\n\n+/g, '</p><p>').replace(/\n/g, '<br>')}</p>`
          : '',
        url: item.job_apply_link || item.job_google_link || '#',
      });
    });
  }

  /**
   * Despachador individual por tipo de fuente.
   */
  async function runSourceFetcher(source) {
    switch (source.type) {
      case 'smartrecruiters':
        return fetchSmartRecruiters(source);
      case 'ashby':
        return fetchAshby(source);
      case 'greenhouse':
        return fetchGreenhouse(source);
      case 'lever':
        return fetchLever(source);
      case 'reliefweb':
        return fetchReliefWeb(source);
      case 'themuse':
        return fetchTheMuse(source);
      case 'jobicy':
        return fetchJobicy(source);
      case 'remotive':
        return fetchRemotive(source);
      default:
        return [];
    }
  }

  /**
   * Consulta todas las fuentes activas en paralelo y notifica progresivamente al completar cada una.
   */
  EmpleoCO.fetchAllSources = async function (config, onSourceUpdate) {
    const activeSources = (config.sources || []).filter((s) => s.enabled);
    const tasks = [];

    for (const src of activeSources) {
      tasks.push(
        (async () => {
          const started = performance.now();
          if (onSourceUpdate) onSourceUpdate({ id: src.id, label: src.label, status: 'loading', count: 0, ms: 0 });
          try {
            const jobs = await runSourceFetcher(src);
            const ms = Math.round(performance.now() - started);
            const report = { id: src.id, label: src.label, status: 'ok', count: jobs.length, ms, jobs };
            if (onSourceUpdate) onSourceUpdate(report);
            return report;
          } catch (err) {
            const ms = Math.round(performance.now() - started);
            const report = {
              id: src.id,
              label: src.label,
              status: 'error',
              count: 0,
              ms,
              error: err && err.message ? err.message : 'Error de red',
              jobs: [],
            };
            if (onSourceUpdate) onSourceUpdate(report);
            return report;
          }
        })()
      );
    }

    // Conectores BYOK opcionales si el usuario guardó sus llaves gratuitas
    const keys = config.apiKeys || {};
    if (keys.jooble && keys.jooble.trim()) {
      tasks.push(
        (async () => {
          const started = performance.now();
          if (onSourceUpdate) onSourceUpdate({ id: 'byok:jooble', label: 'Jooble Colombia', status: 'loading', count: 0, ms: 0 });
          try {
            const jobs = await fetchJoobleColombia(keys.jooble, config.query, EmpleoCO.getCityById(config.city));
            const ms = Math.round(performance.now() - started);
            const report = { id: 'byok:jooble', label: 'Jooble Colombia', status: 'ok', count: jobs.length, ms, jobs };
            if (onSourceUpdate) onSourceUpdate(report);
            return report;
          } catch (err) {
            const ms = Math.round(performance.now() - started);
            const report = { id: 'byok:jooble', label: 'Jooble Colombia', status: 'error', count: 0, ms, error: err.message, jobs: [] };
            if (onSourceUpdate) onSourceUpdate(report);
            return report;
          }
        })()
      );
    }

    if (keys.jsearch && keys.jsearch.trim()) {
      tasks.push(
        (async () => {
          const started = performance.now();
          if (onSourceUpdate) onSourceUpdate({ id: 'byok:jsearch', label: 'Google Jobs CO', status: 'loading', count: 0, ms: 0 });
          try {
            const jobs = await fetchJSearchColombia(keys.jsearch, config.query, EmpleoCO.getCityById(config.city), config.dateRange);
            const ms = Math.round(performance.now() - started);
            const report = { id: 'byok:jsearch', label: 'Google Jobs CO', status: 'ok', count: jobs.length, ms, jobs };
            if (onSourceUpdate) onSourceUpdate(report);
            return report;
          } catch (err) {
            const ms = Math.round(performance.now() - started);
            const report = { id: 'byok:jsearch', label: 'Google Jobs CO', status: 'error', count: 0, ms, error: err.message, jobs: [] };
            if (onSourceUpdate) onSourceUpdate(report);
            return report;
          }
        })()
      );
    }

    const reports = await Promise.all(tasks);
    const allJobs = reports.flatMap((r) => r.jobs || []);
    return {
      jobs: EmpleoCO.deduplicateJobs(allJobs),
      reports,
    };
  };

  /**
   * Catálogo de demostración offline (claramente etiquetado como "Ejemplo / Demo")
   * para probar filtros de salario, ciudad, fechas y exclusión cuando no hay conexión a APIs externas.
   */
  EmpleoCO.getDemoColombiaJobs = function () {
    const now = Date.now();
    const hoursAgo = (h) => now - h * 3600000;
    const daysAgo = (d) => now - d * 86400000;

    const samples = [
      {
        id: 'demo-1',
        title: 'Auxiliar Administrativo y Facturación',
        company: 'Distribuidora Andina S.A.S.',
        sourceId: 'demo:colombia',
        sourceLabel: 'Catálogo Ejemplo CO',
        locationText: 'Bogotá, D.C., Zona Industrial Montevideo',
        modality: 'presencial',
        contractType: 'tiempo_completo',
        department: 'Administración',
        structuredSalary: { minCOP: 2150000, maxCOP: 2400000, currency: 'COP' },
        publishedAt: hoursAgo(4),
        descriptionHtml: '<p><strong>Modalidad 100% presencial en Bogotá (Montevideo).</strong> Buscamos técnico o tecnólogo en gestión administrativa o contable para manejo de facturación electrónica DIAN, cartera y apoyo a compras.</p><ul><li>Horario: lunes a viernes 7:30 a.m. a 5:00 p.m., sábados mediodía.</li><li>Contrato directo a término indefinido con todas las prestaciones de ley.</li><li>Salario base $2.150.000 a $2.400.000 COP + auxilio de alimentación.</li></ul>',
        url: 'https://co.computrabajo.com/trabajo-de-auxiliar-administrativo-en-bogota-dc',
      },
      {
        id: 'demo-2',
        title: 'Ingeniero de Mantenimiento Industrial',
        company: 'Industrias Metálicas del Aburrá',
        sourceId: 'demo:colombia',
        sourceLabel: 'Catálogo Ejemplo CO',
        locationText: 'Medellín, Guayabal, Antioquia',
        modality: 'presencial',
        contractType: 'tiempo_completo',
        department: 'Ingeniería y Planta',
        structuredSalary: { minCOP: 4800000, maxCOP: 5600000, currency: 'COP' },
        publishedAt: hoursAgo(9),
        descriptionHtml: '<p>Lidera planes de mantenimiento preventivo y correctivo en planta de producción ubicada en Guayabal, Medellín.</p><ul><li>Profesional en Ingeniería Mecánica, Electromecánica o Mecatrónica.</li><li>Experiencia mínima de 3 años en PLC, hidráulica y gestión de equipos técnicos en planta.</li><li>Trabajo 100% presencial con vinculación directa e indefinida.</li></ul>',
        url: 'https://co.computrabajo.com/trabajo-de-ingeniero-de-mantenimiento-en-medellin',
      },
      {
        id: 'demo-3',
        title: 'Asesor Comercial Externo B2B — Ferretería e Industria',
        company: 'Soluciones Ferreteras del Valle',
        sourceId: 'demo:colombia',
        sourceLabel: 'Catálogo Ejemplo CO',
        locationText: 'Cali, Yumbo, Valle del Cauca',
        modality: 'presencial',
        contractType: 'tiempo_completo',
        department: 'Ventas en Campo',
        structuredSalary: { minCOP: 2800000, maxCOP: 4500000, currency: 'COP' },
        publishedAt: daysAgo(1),
        descriptionHtml: '<p>Gestión presencial de cartera de clientes industriales y ferreterías en Cali y zona industrial de Yumbo.</p><ul><li>Salario básico $2.800.000 COP + comisiones sin techo + rodamiento.</li><li>Requiere moto o vehículo propio con documentos al día.</li><li>Contrato indefinido directo con la compañía.</li></ul>',
        url: 'https://co.computrabajo.com/trabajo-de-asesor-comercial-en-cali',
      },
      {
        id: 'demo-4',
        title: 'Coordinador de Logística y Despachos Portuarios',
        company: 'Operador Logístico Caribe S.A.',
        sourceId: 'demo:colombia',
        sourceLabel: 'Catálogo Ejemplo CO',
        locationText: 'Barranquilla, Vía 40, Atlántico',
        modality: 'presencial',
        contractType: 'tiempo_completo',
        department: 'Logística y Bodega',
        structuredSalary: { minCOP: 3900000, maxCOP: 4400000, currency: 'COP' },
        publishedAt: daysAgo(2),
        descriptionHtml: '<p>Supervisión presencial de inventarios, alistamiento de contenedores, ruteo nacional y coordinación con transportadoras en Barranquilla.</p><ul><li>Experiencia de 2+ años en WMS, Excel avanzado y comercio exterior.</li><li>Turnos diurnos presenciales de lunes a sábado.</li></ul>',
        url: 'https://www.elempleo.com/co/ofertas-empleo/barranquilla?trabajo=logistica',
      },
      {
        id: 'demo-5',
        title: 'Contador Público — Impuestos y Nómina',
        company: 'Grupo Empresarial Santander',
        sourceId: 'demo:colombia',
        sourceLabel: 'Catálogo Ejemplo CO',
        locationText: 'Bucaramanga, Cabecera, Santander',
        modality: 'presencial',
        contractType: 'tiempo_completo',
        department: 'Contabilidad y Finanzas',
        structuredSalary: { minCOP: 4200000, maxCOP: 4800000, currency: 'COP' },
        publishedAt: daysAgo(2),
        descriptionHtml: '<p>Contador titulado con tarjeta profesional vigente para liderar cierres contables NIIF, declaraciones tributarias DIAN y revisión de nómina electrónica en sede Bucaramanga.</p><ul><li>Manejo de Siigo o World Office.</li><li>Jornada presencial lunes a viernes 8:00 a.m. a 5:30 p.m.</li></ul>',
        url: 'https://www.elempleo.com/co/ofertas-empleo/bucaramanga?trabajo=contador',
      },
      {
        id: 'demo-6',
        title: 'Técnico de Soporte en Sitio y Redes',
        company: 'Tecnologías Integradas de Colombia',
        sourceId: 'demo:colombia',
        sourceLabel: 'Catálogo Ejemplo CO',
        locationText: 'Bogotá, D.C., Chapinero',
        modality: 'presencial',
        contractType: 'tiempo_completo',
        department: 'Soporte TI',
        structuredSalary: { minCOP: 2600000, maxCOP: 3100000, currency: 'COP' },
        publishedAt: hoursAgo(15),
        descriptionHtml: '<p>Atención presencial a usuarios corporativos, mantenimiento preventivo de estaciones Windows/Mac, cableado estructurado y soporte de impresoras y redes Wi-Fi.</p><ul><li>Tecnólogo en Sistemas o Redes con 1 año de experiencia.</li><li>Sede en Chapinero, Bogotá.</li></ul>',
        url: 'https://www.magneto365.com/co/trabajos/buscar/loc-bogota-d.c.-co?search=soporte',
      },
      {
        id: 'demo-7',
        title: 'Auxiliar de Bodega e Inventarios (Sin trasnocho)',
        company: 'Comercializadora Eje Cafetero',
        sourceId: 'demo:colombia',
        sourceLabel: 'Catálogo Ejemplo CO',
        locationText: 'Pereira, Dosquebradas, Risaralda',
        modality: 'presencial',
        contractType: 'tiempo_completo',
        department: 'Logística y Bodega',
        structuredSalary: { minCOP: 1850000, maxCOP: 2050000, currency: 'COP' },
        publishedAt: daysAgo(1),
        descriptionHtml: '<p>Recepción de mercancía, picking, packing, conteos cíclicos y despacho en centro de distribución en Dosquebradas / Pereira.</p><ul><li>Horario fijo diurno, prestaciones de ley + auxilio de transporte.</li><li>Bachiller con mínimo 6 meses de experiencia en bodega.</li></ul>',
        url: 'https://co.computrabajo.com/trabajo-de-auxiliar-de-bodega-en-pereira',
      },
      {
        id: 'demo-8',
        title: 'Enfermero(a) Jefe — Urgencias y Hospitalización',
        company: 'Clínica del Caribe Salud',
        sourceId: 'demo:colombia',
        sourceLabel: 'Catálogo Ejemplo CO',
        locationText: 'Cartagena, Bocagrande, Bolívar',
        modality: 'presencial',
        contractType: 'tiempo_completo',
        department: 'Salud',
        structuredSalary: { minCOP: 3700000, maxCOP: 4200000, currency: 'COP' },
        publishedAt: daysAgo(3),
        descriptionHtml: '<p>Profesional en Enfermería con Rethus activo y curso BLS/ACLS vigente para atención asistencial presencial en clínica de alta complejidad en Cartagena.</p><ul><li>Contrato directo a término indefinido con recargos de ley.</li></ul>',
        url: 'https://www.elempleo.com/co/ofertas-empleo/cartagena?trabajo=enfermeria',
      },
      {
        id: 'demo-9',
        title: 'Desarrollador Full Stack Java / Angular (Oficina)',
        company: 'Financiera Tecnológica de Antioquia',
        sourceId: 'demo:colombia',
        sourceLabel: 'Catálogo Ejemplo CO',
        locationText: 'Medellín, El Poblado, Antioquia',
        modality: 'hibrido',
        contractType: 'tiempo_completo',
        department: 'Tecnología',
        structuredSalary: { minCOP: 7500000, maxCOP: 9500000, currency: 'COP' },
        publishedAt: daysAgo(2),
        descriptionHtml: '<p>Desarrollo de microservicios en Spring Boot y aplicaciones web en Angular. Modalidad híbrida (3 días en oficina El Poblado, 2 días en casa).</p><ul><li>Medicina prepagada, prima extralegal y contrato indefinido.</li></ul>',
        url: 'https://www.linkedin.com/jobs/search/?keywords=Desarrollador&location=Medell%C3%ADn%2C%20Colombia',
      },
      {
        id: 'demo-10',
        title: 'Analista de Gestión Humana y Selección',
        company: 'Alimentos del Pacífico S.A.',
        sourceId: 'demo:colombia',
        sourceLabel: 'Catálogo Ejemplo CO',
        locationText: 'Cali, Norte, Valle del Cauca',
        modality: 'presencial',
        contractType: 'tiempo_completo',
        department: 'Talento Humano',
        structuredSalary: { minCOP: 3100000, maxCOP: 3500000, currency: 'COP' },
        publishedAt: daysAgo(4),
        descriptionHtml: '<p>Psicólogo(a) organizacional para procesos de reclutamiento operativo y administrativo, contratación, afiliaciones de seguridad social y bienestar laboral presencial en Cali.</p>',
        url: 'https://www.magneto365.com/co/trabajos/buscar/loc-cali-valle-del-cauca?search=seleccion',
      },
      {
        id: 'demo-11',
        title: 'Agente de Servicio al Cliente Bilingüe (Call Center)',
        company: 'BPO Américas Colombia',
        sourceId: 'demo:colombia',
        sourceLabel: 'Catálogo Ejemplo CO',
        locationText: 'Bogotá, D.C., Zona Franca Fontibón',
        modality: 'presencial',
        contractType: 'tiempo_completo',
        department: 'Servicio al Cliente',
        structuredSalary: { minCOP: 2900000, maxCOP: 3300000, currency: 'COP' },
        publishedAt: hoursAgo(6),
        descriptionHtml: '<p>Atención telefónica y por chat en inglés B2+ para cuentas internacionales en sede Zona Franca Bogotá. Turnos rotativos, bonificaciones por métricas y ruta nocturna.</p>',
        url: 'https://co.computrabajo.com/trabajo-de-call-center-en-bogota-dc',
      },
      {
        id: 'demo-12',
        title: 'Aprendiz SENA — Gestión Empresarial o Contable',
        company: 'Logística Nacional Express',
        sourceId: 'demo:colombia',
        sourceLabel: 'Catálogo Ejemplo CO',
        locationText: 'Bogotá, D.C., Puente Aranda',
        modality: 'presencial',
        contractType: 'practicas',
        department: 'Prácticas',
        structuredSalary: { minCOP: 1750905, maxCOP: 1750905, currency: 'COP' },
        publishedAt: daysAgo(5),
        descriptionHtml: '<p>Buscamos aprendiz SENA en etapa productiva para apoyar archivo, control documental, inventarios administrativos y atención interna. Apoyo de sostenimiento 100% SMMLV + EPS y ARL.</p>',
        url: 'https://co.computrabajo.com/trabajo-de-aprendiz-sena-en-bogota-dc',
      },
      {
        id: 'demo-13',
        title: 'Supervisor de Obra Civil y Presupuestos',
        company: 'Constructora Caldas & Eje',
        sourceId: 'demo:colombia',
        sourceLabel: 'Catálogo Ejemplo CO',
        locationText: 'Manizales, Caldas',
        modality: 'presencial',
        contractType: 'temporal',
        department: 'Construcción',
        structuredSalary: { minCOP: 5200000, maxCOP: 6000000, currency: 'COP' },
        publishedAt: daysAgo(6),
        descriptionHtml: '<p>Ingeniero Civil o Arquitecto residente con experiencia en control de obra, actas de avance, contratistas y seguridad industrial en proyecto de vivienda en Manizales.</p>',
        url: 'https://co.computrabajo.com/trabajo-de-ingeniero-civil-en-manizales',
      },
      {
        id: 'demo-14',
        title: 'Operario de Producción y Control de Calidad',
        company: 'Laboratorios Farmacéuticos de Occidente',
        sourceId: 'demo:colombia',
        sourceLabel: 'Catálogo Ejemplo CO',
        locationText: 'Cali, Acopi Yumbo, Valle del Cauca',
        modality: 'presencial',
        contractType: 'tiempo_completo',
        department: 'Producción',
        structuredSalary: { minCOP: 1950000, maxCOP: 2250000, currency: 'COP' },
        publishedAt: daysAgo(1),
        descriptionHtml: '<p>Operación de líneas de empaque y verificación de estándares BPM en planta farmacéutica. Casino subsidiado, ruta de acercamiento y recargos de ley.</p>',
        url: 'https://co.computrabajo.com/trabajo-de-operario-de-produccion-en-cali',
      },
      {
        id: 'demo-15',
        title: 'Analista de Datos Comerciales (Power BI / SQL)',
        company: 'Retail Moderno Colombia',
        sourceId: 'demo:colombia',
        sourceLabel: 'Catálogo Ejemplo CO',
        locationText: 'Medellín, Laureles, Antioquia',
        modality: 'hibrido',
        contractType: 'tiempo_completo',
        department: 'Analítica',
        structuredSalary: { minCOP: 5000000, maxCOP: 6200000, currency: 'COP' },
        publishedAt: daysAgo(3),
        descriptionHtml: '<p>Construcción de tableros de ventas por punto físico, análisis de rotación de inventario y pronóstico de demanda. Esquema híbrido en Medellín.</p>',
        url: 'https://www.magneto365.com/co/trabajos/buscar/loc-medellin-antioquia?search=analista+de+datos',
      },
      {
        id: 'demo-16',
        title: 'Especialista de Soporte Técnico Remoto (LATAM)',
        company: 'CloudSuite Software',
        sourceId: 'demo:colombia',
        sourceLabel: 'Catálogo Ejemplo CO',
        locationText: 'Colombia (100% Remoto)',
        modality: 'remoto',
        contractType: 'tiempo_completo',
        department: 'Tecnología',
        structuredSalary: { minCOP: 4600000, maxCOP: 5400000, currency: 'COP' },
        publishedAt: daysAgo(4),
        descriptionHtml: '<p>Resolución de tickets técnicos SaaS, integraciones API y capacitación a clientes empresariales desde cualquier ciudad de Colombia.</p>',
        url: 'https://www.linkedin.com/jobs/search/?keywords=Soporte%20Tecnico&location=Colombia&f_WT=2',
      },
    ];

    return samples.map((s) => EmpleoCO.normalizeJob(Object.assign({ isDemo: true }, s)));
  };
})(window);
