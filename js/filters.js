/**
 * EmpleoRápido CO — Motor de filtrado ultrarrápido en cliente (modalidad, fecha, salario, fuente, ciudad, exclusiones y orden).
 */
(function (global) {
  'use strict';

  const EmpleoCO = (global.EmpleoCO = global.EmpleoCO || {});

  /**
   * Extrae términos positivos y exclusiones inline (-palabra) desde la barra de búsqueda.
   */
  EmpleoCO.parseSearchQuery = function (rawQuery, explicitExcludes) {
    const tokens = (rawQuery || '').trim().split(/\s+/).filter(Boolean);
    const positive = [];
    const inlineExcludes = [];

    for (const token of tokens) {
      if (token.startsWith('-') && token.length > 1) {
        const clean = EmpleoCO.normalizeText(token.slice(1).replace(/^["']|["']$/g, ''));
        if (clean) inlineExcludes.push(clean);
      } else {
        const clean = EmpleoCO.normalizeText(token.replace(/^["']|["']$/g, ''));
        if (clean) positive.push(clean);
      }
    }

    const allExcludes = Array.from(
      new Set([
        ...inlineExcludes,
        ...(explicitExcludes || []).map((t) => EmpleoCO.normalizeText(t)).filter(Boolean),
      ])
    );

    return { positive, allExcludes };
  };

  /**
   * Evalúa si una oferta cumple todos los criterios excepto una dimensión opcional (para conteos de facetas).
   */
  function matchesJob(job, state, parsedQuery, skipDimension) {
    // Ocultas por el usuario
    if (state.hiddenIds && state.hiddenIds.has(job.id) && !state.onlySaved) {
      return false;
    }

    // Solo guardadas
    if (state.onlySaved && (!state.savedIds || !state.savedIds.has(job.id))) {
      return false;
    }

    // 1. Exclusiones de palabras clave (siempre prioritarias)
    if (parsedQuery.allExcludes.length > 0) {
      for (const ex of parsedQuery.allExcludes) {
        if (job.searchBlob.includes(ex)) return false;
      }
    }

    // 2. Búsqueda de texto positiva (todas las palabras deben coincidir)
    if (parsedQuery.positive.length > 0) {
      for (const term of parsedQuery.positive) {
        if (!job.searchBlob.includes(term)) return false;
      }
    }

    // 3. Ciudad de Colombia
    if (skipDimension !== 'city' && state.city && state.city !== 'todas') {
      if (job.cityId !== state.city) {
        const cityCfg = EmpleoCO.getCityById(state.city);
        const locNorm = EmpleoCO.normalizeText(`${job.locationText} ${job.title}`);
        const matchesAlias = cityCfg.aliases.some((al) => locNorm.includes(EmpleoCO.normalizeText(al)));
        if (!matchesAlias) return false;
      }
    }

    // 4. Modalidad
    if (skipDimension !== 'modality' && state.modality && state.modality !== 'todas') {
      if (job.modality !== state.modality) return false;
    }

    // 5. Fecha de publicación (máximo 7 días)
    if (skipDimension !== 'date') {
      const requestedDays = Number(state.dateRange);
      const maxCap = EmpleoCO.MAX_DATE_DAYS || 7;
      const maxDays = Number.isFinite(requestedDays) && requestedDays > 0 ? Math.min(maxCap, requestedDays) : maxCap;
      if (job.daysAgo > maxDays) return false;
    }

    // 6. Salario mínimo en COP / solo con salario publicado
    if (skipDimension !== 'salary') {
      const minSal = Number(state.minSalaryCOP) || 0;
      if (state.onlyWithSalary && !job.salary) return false;
      if (minSal > 0) {
        if (!job.salary || (job.salary.maxCOP || job.salary.minCOP || 0) < minSal) {
          return false;
        }
      }
    }

    // 7. Tipo de contrato / jornada
    if (skipDimension !== 'contract' && state.contractType && state.contractType !== 'todas') {
      if (job.contractType !== state.contractType) return false;
    }

    // 8. Fuente / empresa específica
    if (skipDimension !== 'source' && state.selectedSources && state.selectedSources.size > 0) {
      if (!state.selectedSources.has(job.sourceId)) return false;
    }

    return true;
  }

  /**
   * Calcula puntuación de relevancia para ordenar resultados cuando hay palabras clave.
   */
  function computeRelevance(job, positiveTerms) {
    let score = 0;
    const titleNorm = EmpleoCO.normalizeText(job.title);
    const companyNorm = EmpleoCO.normalizeText(job.company);

    if (positiveTerms.length > 0) {
      const fullPhrase = positiveTerms.join(' ');
      if (titleNorm.includes(fullPhrase)) score += 60;
      for (const t of positiveTerms) {
        if (titleNorm.includes(t)) score += 25;
        if (companyNorm.includes(t)) score += 10;
      }
    }

    // Impulso ligero por frescura y completitud
    if (job.daysAgo <= 1) score += 16;
    else if (job.daysAgo <= 3) score += 10;
    else if (job.daysAgo <= 7) score += 6;
    if (job.salary) score += 8;
    if (job.modality === 'presencial') score += 4;
    return score;
  }

  /**
   * Ejecuta el filtrado completo y calcula conteos en vivo por modalidad, ciudad y fuente.
   */
  EmpleoCO.applyFilters = function (allJobs, state) {
    const parsedQuery = EmpleoCO.parseSearchQuery(state.query, state.excludeTerms);

    const filtered = [];
    const modalityCounts = { todas: 0, presencial: 0, hibrido: 0, remoto: 0 };
    const sourceCounts = new Map();
    const cityCounts = new Map();
    let withoutSalaryFilterCount = 0;

    for (const job of allJobs) {
      // Conteo por modalidad (aplicando todos los demás filtros)
      if (matchesJob(job, state, parsedQuery, 'modality')) {
        modalityCounts.todas += 1;
        if (modalityCounts[job.modality] !== undefined) {
          modalityCounts[job.modality] += 1;
        }
      }

      // Conteo por fuente (aplicando todos los demás filtros)
      if (matchesJob(job, state, parsedQuery, 'source')) {
        const entry = sourceCounts.get(job.sourceId) || { id: job.sourceId, label: job.sourceLabel, count: 0 };
        entry.count += 1;
        sourceCounts.set(job.sourceId, entry);
      }

      // Conteo por ciudad (aplicando todos los demás filtros)
      if (matchesJob(job, state, parsedQuery, 'city')) {
        cityCounts.set(job.cityId, (cityCounts.get(job.cityId) || 0) + 1);
      }

      // Conteo ignorando filtro salarial (útil cuando ATS no publica salario en el listado)
      if (matchesJob(job, state, parsedQuery, 'salary')) {
        withoutSalaryFilterCount += 1;
      }

      // Coincidencia final exacta
      if (matchesJob(job, state, parsedQuery, null)) {
        filtered.push(job);
      }
    }

    // Ordenamiento
    const sortBy = state.sortBy || 'date';
    filtered.sort((a, b) => {
      if (sortBy === 'salary') {
        const sa = a.salary ? a.salary.maxCOP || a.salary.minCOP : -1;
        const sb = b.salary ? b.salary.maxCOP || b.salary.minCOP : -1;
        if (sb !== sa) return sb - sa;
        return (b.publishedAt || 0) - (a.publishedAt || 0);
      }
      if (sortBy === 'company') {
        return a.company.localeCompare(b.company, 'es', { sensitivity: 'base' });
      }
      if (sortBy === 'relevance') {
        const ra = computeRelevance(a, parsedQuery.positive);
        const rb = computeRelevance(b, parsedQuery.positive);
        if (rb !== ra) return rb - ra;
        return (b.publishedAt || 0) - (a.publishedAt || 0);
      }
      // Por defecto: más recientes primero
      if ((b.publishedAt || 0) !== (a.publishedAt || 0)) {
        return (b.publishedAt || 0) - (a.publishedAt || 0);
      }
      return computeRelevance(b, parsedQuery.positive) - computeRelevance(a, parsedQuery.positive);
    });

    const sourceList = Array.from(sourceCounts.values()).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'es'));

    return {
      jobs: filtered,
      modalityCounts,
      sourceList,
      cityCounts,
      withoutSalaryFilterCount,
      positiveTerms: parsedQuery.positive,
      allExcludes: parsedQuery.allExcludes,
    };
  };

  /**
   * Resalta palabras clave buscadas en texto ya escapado para lectura instantánea.
   */
  EmpleoCO.highlightText = function (text, terms) {
    const safe = EmpleoCO.escapeHtml(text || '');
    if (!terms || terms.length === 0) return safe;
    const escapedTerms = terms
      .filter((t) => t.length >= 2)
      .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    if (escapedTerms.length === 0) return safe;
    const regex = new RegExp(`(${escapedTerms.join('|')})`, 'gi');
    return safe.replace(regex, '<mark>$1</mark>');
  };
})(window);
