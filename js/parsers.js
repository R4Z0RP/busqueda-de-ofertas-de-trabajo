/**
 * EmpleoRápido CO — Normalización, detección de modalidad/ciudad, extracción de salario COP y sanitización segura.
 */
(function (global) {
  'use strict';

  const EmpleoCO = (global.EmpleoCO = global.EmpleoCO || {});

  /**
   * Normaliza texto en español sin tildes y en minúsculas para búsquedas rápidas.
   */
  EmpleoCO.normalizeText = function (str) {
    if (!str) return '';
    return String(str)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  };

  /**
   * Convierte HTML arbitrario a texto plano limpio para snippets y búsqueda.
   */
  EmpleoCO.stripHtml = function (html) {
    if (!html) return '';
    const temp = document.createElement('div');
    temp.innerHTML = String(html);
    return (temp.textContent || temp.innerText || '').replace(/\s+/g, ' ').trim();
  };

  /**
   * Sanitiza HTML de ofertas externas permitiendo solo etiquetas semánticas seguras (protección XSS).
   */
  EmpleoCO.sanitizeHtml = function (html) {
    if (!html) return '';
    const allowedTags = new Set(['P', 'BR', 'UL', 'OL', 'LI', 'STRONG', 'B', 'EM', 'I', 'H2', 'H3', 'H4', 'A', 'DIV', 'SPAN']);
    const template = document.createElement('template');
    template.innerHTML = String(html);

    const walk = (node) => {
      const children = Array.from(node.childNodes);
      for (const child of children) {
        if (child.nodeType === Node.ELEMENT_NODE) {
          const tag = child.tagName.toUpperCase();
          if (!allowedTags.has(tag)) {
            if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'IFRAME' || tag === 'OBJECT' || tag === 'EMBED') {
              child.remove();
            } else {
              // Preservar texto interno de etiquetas no listadas
              const frag = document.createDocumentFragment();
              while (child.firstChild) frag.appendChild(child.firstChild);
              walk(frag);
              child.replaceWith(frag);
            }
            continue;
          }
          // Limpiar atributos peligrosos
          for (const attr of Array.from(child.attributes)) {
            const name = attr.name.toLowerCase();
            if (tag === 'A' && name === 'href') {
              const val = attr.value.trim();
              if (!/^https?:\/\//i.test(val)) {
                child.removeAttribute('href');
              } else {
                child.setAttribute('target', '_blank');
                child.setAttribute('rel', 'noopener noreferrer');
              }
            } else {
              child.removeAttribute(attr.name);
            }
          }
          walk(child);
        }
      }
    };

    walk(template.content);
    return template.innerHTML;
  };

  /**
   * Escapa texto plano para inyección segura en plantillas HTML.
   */
  EmpleoCO.escapeHtml = function (str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  /**
   * Detecta si una ubicación/texto corresponde a Colombia.
   */
  EmpleoCO.isColombiaLocation = function (locationText, countryCode, extraText) {
    const code = (countryCode || '').toLowerCase().trim();
    if (code === 'co' || code === 'col' || code === 'colombia') return true;
    const combined = EmpleoCO.normalizeText(`${locationText || ''} ${extraText || ''}`);
    if (!combined) return false;
    if (/\bcolombia\b/.test(combined)) return true;
    for (const city of EmpleoCO.COLOMBIA_CITIES) {
      if (city.id === 'todas') continue;
      for (const alias of city.aliases) {
        const normAlias = EmpleoCO.normalizeText(alias);
        if (normAlias.length >= 4 && new RegExp(`\\b${normAlias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(combined)) {
          return true;
        }
      }
    }
    return false;
  };

  /**
   * Identifica la ciudad colombiana principal de la oferta.
   */
  EmpleoCO.detectCity = function (locationText, title, description) {
    const primary = EmpleoCO.normalizeText(locationText || '');
    const secondary = EmpleoCO.normalizeText(`${title || ''} ${(description || '').slice(0, 450)}`);

    const searchIn = (haystack) => {
      for (const city of EmpleoCO.COLOMBIA_CITIES) {
        if (city.id === 'todas') continue;
        for (const alias of city.aliases) {
          const normAlias = EmpleoCO.normalizeText(alias);
          if (new RegExp(`\\b${normAlias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(haystack)) {
            return { cityId: city.id, cityName: city.name, department: city.department };
          }
        }
      }
      return null;
    };

    return (
      searchIn(primary) ||
      searchIn(secondary) || {
        cityId: 'otras',
        cityName: (locationText && locationText.trim()) || 'Colombia',
        department: 'Colombia',
      }
    );
  };

  /**
   * Clasifica modalidad en 'presencial' | 'hibrido' | 'remoto'.
   */
  EmpleoCO.detectModality = function (flags, locationText, title, description) {
    if (flags) {
      if (flags.workplaceType) {
        const wt = String(flags.workplaceType).toLowerCase();
        if (wt === 'onsite' || wt === 'on_site' || wt === 'on-site' || wt === 'presencial') return 'presencial';
        if (wt === 'hybrid' || wt === 'hibrido') return 'hibrido';
        if (wt === 'remote' || wt === 'remoto') return 'remoto';
      }
      if (flags.hybrid === true) return 'hibrido';
      if (flags.remote === true && flags.hybrid !== true) return 'remoto';
      if (flags.remote === false && flags.hybrid === false) {
        // Confirmar si el texto aclara híbrido o presencial
        const hint = EmpleoCO.normalizeText(`${title || ''} ${locationText || ''}`);
        if (/\b(hibrid[oa]|hybrid|semipresencial)\b/.test(hint)) return 'hibrido';
        return 'presencial';
      }
    }

    const headerText = EmpleoCO.normalizeText(`${title || ''} ${locationText || ''}`);
    const bodyText = EmpleoCO.normalizeText((description || '').slice(0, 1200));

    if (/\b(100%\s*presencial|presencial|en sitio|en oficina|on-?site|in-?person|trabajo en campo|field sales)\b/.test(headerText)) {
      return 'presencial';
    }
    if (/\b(hibrid[oa]|hybrid|semipresencial|alternancia)\b/.test(headerText)) {
      return 'hibrido';
    }
    if (/\b(100%\s*remoto|remoto|remote|work from home|teletrabajo|desde casa)\b/.test(headerText)) {
      return 'remoto';
    }

    if (/\b(100%\s*presencial|esquema:\s*100%\s*presencial|modalidad presencial|trabajo presencial)\b/.test(bodyText)) {
      return 'presencial';
    }
    if (/\b(modalidad hibrida|hybrid mode|trabajo hibrido|dias oficina|esquema hibrido)\b/.test(bodyText)) {
      return 'hibrido';
    }
    if (/\b(100%\s*remoto|trabajo 100%\s*remoto|fully remote|remote-first)\b/.test(bodyText)) {
      return 'remoto';
    }

    // Por defecto, vacantes con ciudad física colombiana sin mención remota son presenciales
    return 'presencial';
  };

  /**
   * Clasifica tipo de contrato / jornada.
   */
  EmpleoCO.detectContractType = function (rawType, title, description) {
    const text = EmpleoCO.normalizeText(`${rawType || ''} ${title || ''} ${(description || '').slice(0, 300)}`);
    if (/\b(practicante|practica|aprendiz|sena|intern|internship|pasante|pasantia)\b/.test(text)) return 'practicas';
    if (/\b(medio tiempo|part-?time|horas|fines de semana)\b/.test(text)) return 'medio_tiempo';
    if (/\b(temporal|obra o labor|prestacion de servicios|contractor|freelance|termino fijo)\b/.test(text)) return 'temporal';
    return 'tiempo_completo';
  };

  EmpleoCO.CONTRACT_LABELS = {
    tiempo_completo: 'Tiempo completo',
    medio_tiempo: 'Medio tiempo',
    practicas: 'Prácticas / SENA',
    temporal: 'Temporal / Obra',
  };

  EmpleoCO.MODALITY_LABELS = {
    presencial: 'Presencial',
    hibrido: 'Híbrido',
    remoto: 'Remoto',
  };

  /**
   * Parsea un monto numérico colombiano o estadounidense a valor entero.
   */
  function parseMoneyNumber(rawNum) {
    if (!rawNum) return null;
    const cleaned = String(rawNum).trim();
    // Caso "3,5 millones" o "3.5M"
    const millMatch = cleaned.match(/^(\d+(?:[.,]\d+)?)\s*(?:m|millon|millones)\b/i);
    if (millMatch) {
      return Math.round(parseFloat(millMatch[1].replace(',', '.')) * 1000000);
    }
    // Quitar separadores de miles (. o , seguidos de 3 dígitos)
    const digitsOnly = cleaned.replace(/[.,](?=\d{3}(?:\D|$))/g, '').replace(',', '.');
    const val = parseFloat(digitsOnly);
    return Number.isFinite(val) ? Math.round(val) : null;
  }

  /**
   * Extrae salario mensual estimado en COP desde metadatos o texto de la vacante.
   */
  EmpleoCO.extractSalary = function (rawSalaryText, descriptionText, structured) {
    // 1. Si viene salario estructurado (p.ej. JSearch / Demo / Ashby)
    if (structured && structured.minCOP) {
      return {
        minCOP: Math.round(structured.minCOP),
        maxCOP: Math.round(structured.maxCOP || structured.minCOP),
        display: structured.display || EmpleoCO.formatSalaryRange(structured.minCOP, structured.maxCOP, 'COP'),
        currency: structured.currency || 'COP',
      };
    }

    const combined = `${rawSalaryText || ''} ${(descriptionText || '').slice(0, 1800)}`;
    if (!combined.trim()) return null;

    // 2. Patrón explícito COP / Pesos colombianos
    const copRegex = /(?:COP|COL\$|\$)\s*(\d{1,3}(?:[.,]\d{3}){2}|\d+(?:[.,]\d+)?\s*(?:millones|millon|M))(?:\s*(?:a|hasta|-|–)\s*(?:COP|COL\$|\$)?\s*(\d{1,3}(?:[.,]\d{3}){2}|\d+(?:[.,]\d+)?\s*(?:millones|millon|M)))?/i;
    const copMatch = combined.match(copRegex);
    if (copMatch) {
      let minVal = parseMoneyNumber(copMatch[1]);
      let maxVal = copMatch[2] ? parseMoneyNumber(copMatch[2]) : minVal;
      if (minVal && minVal >= 500000) {
        // Si parece salario anual (>= 36M y menciona anual/año/year), convertir a mensual
        const around = combined.slice(Math.max(0, copMatch.index - 40), copMatch.index + copMatch[0].length + 40).toLowerCase();
        if (minVal >= 36000000 && /(anual|annual|year|año|ano)/.test(around)) {
          minVal = Math.round(minVal / 12);
          maxVal = Math.round((maxVal || minVal) / 12);
        }
        if (minVal >= 900000 && minVal <= 45000000) {
          return {
            minCOP: minVal,
            maxCOP: maxVal && maxVal >= minVal ? maxVal : minVal,
            display: EmpleoCO.formatSalaryRange(minVal, maxVal, 'COP'),
            currency: 'COP',
          };
        }
      }
    }

    // 3. Patrón SMMLV / SMLV
    const smmlvMatch = combined.match(/\b(\d+(?:[.,]\d+)?)\s*(?:smmlv|smlmv|smlv|salarios?\s+minimos?)\b/i);
    if (smmlvMatch) {
      const mult = parseFloat(smmlvMatch[1].replace(',', '.'));
      if (Number.isFinite(mult) && mult >= 0.5 && mult <= 20) {
        const val = Math.round(mult * EmpleoCO.SMMLV_COP);
        return {
          minCOP: val,
          maxCOP: val,
          display: `${EmpleoCO.formatCOP(val)}/mes (${mult} SMMLV)`,
          currency: 'COP',
        };
      }
    }
    if (/\bsmmlv\b|\bsmlv\b|\bsalario minimo\b/i.test(combined)) {
      return {
        minCOP: EmpleoCO.SMMLV_COP,
        maxCOP: EmpleoCO.SMMLV_COP,
        display: `${EmpleoCO.formatCOP(EmpleoCO.SMMLV_COP)}/mes (1 SMMLV)`,
        currency: 'COP',
      };
    }

    // 4. Patrón USD (convertir para permitir filtro en COP, mostrando USD original)
    const usdMatch = combined.match(/(?:US\$|USD)\s*\$?\s*(\d{1,3}(?:,\d{3})+|\d{3,6})(?:\s*(?:-|–|to|a)\s*(?:US\$|USD)?\s*\$?\s*(\d{1,3}(?:,\d{3})+|\d{3,6}))?/i);
    if (usdMatch) {
      let minUsd = parseMoneyNumber(usdMatch[1]);
      let maxUsd = usdMatch[2] ? parseMoneyNumber(usdMatch[2]) : minUsd;
      if (minUsd && minUsd >= 300) {
        const isAnnual = minUsd >= 20000;
        const monthlyMinUsd = isAnnual ? Math.round(minUsd / 12) : minUsd;
        const monthlyMaxUsd = isAnnual ? Math.round((maxUsd || minUsd) / 12) : maxUsd || minUsd;
        const minCOP = monthlyMinUsd * EmpleoCO.USD_TO_COP_ESTIMATE;
        const maxCOP = monthlyMaxUsd * EmpleoCO.USD_TO_COP_ESTIMATE;
        const usdLabel =
          monthlyMaxUsd > monthlyMinUsd
            ? `USD $${monthlyMinUsd.toLocaleString('en-US')}–$${monthlyMaxUsd.toLocaleString('en-US')}/mes`
            : `USD $${monthlyMinUsd.toLocaleString('en-US')}/mes`;
        return {
          minCOP,
          maxCOP,
          display: `${usdLabel} (~${EmpleoCO.formatShortCOP(minCOP)})`,
          currency: 'USD',
        };
      }
    }

    return null;
  };

  EmpleoCO.formatCOP = function (amount) {
    if (!amount || !Number.isFinite(amount)) return '';
    return '$' + Math.round(amount).toLocaleString('es-CO');
  };

  EmpleoCO.formatShortCOP = function (amount) {
    if (!amount) return '';
    const m = amount / 1000000;
    return `$${m.toFixed(m >= 10 ? 0 : 1).replace('.', ',')}M COP`;
  };

  EmpleoCO.formatSalaryRange = function (minCOP, maxCOP, currency) {
    if (!minCOP) return '';
    if (maxCOP && maxCOP > minCOP) {
      return `${EmpleoCO.formatCOP(minCOP)} – ${EmpleoCO.formatCOP(maxCOP)} ${currency || 'COP'}/mes`;
    }
    return `${EmpleoCO.formatCOP(minCOP)} ${currency || 'COP'}/mes`;
  };

  /**
   * Calcula días desde publicación y etiqueta legible en español.
   */
  EmpleoCO.parseDateInfo = function (dateInput) {
    if (!dateInput) {
      return { timestamp: 0, daysAgo: 999, label: 'Fecha reciente', isFresh: false };
    }
    const ts = typeof dateInput === 'number' ? dateInput : Date.parse(dateInput);
    if (!Number.isFinite(ts)) {
      return { timestamp: 0, daysAgo: 999, label: 'Fecha reciente', isFresh: false };
    }
    const now = Date.now();
    const diffMs = Math.max(0, now - ts);
    const diffHours = Math.floor(diffMs / 3600000);
    const daysAgo = Math.floor(diffMs / 86400000);

    let label = '';
    if (diffHours < 1) label = 'Hace unos minutos';
    else if (diffHours < 24) label = diffHours === 1 ? 'Hace 1 hora' : `Hace ${diffHours} horas`;
    else if (daysAgo === 1) label = 'Ayer';
    else if (daysAgo < 7) label = `Hace ${daysAgo} días`;
    else if (daysAgo < 30) {
      const weeks = Math.floor(daysAgo / 7);
      label = weeks === 1 ? 'Hace 1 semana' : `Hace ${weeks} semanas`;
    } else {
      const months = Math.floor(daysAgo / 30);
      label = months === 1 ? 'Hace 1 mes' : `Hace ${months} meses`;
    }

    return {
      timestamp: ts,
      daysAgo,
      label,
      isFresh: daysAgo <= 2,
    };
  };

  /**
   * Limpia textos de ubicación provenientes de ATS externos (quita "//BOGOTA", comas vacías y segmentos duplicados).
   */
  EmpleoCO.cleanLocationText = function (rawLoc, fallbackCity) {
    if (!rawLoc) return fallbackCity || 'Colombia';
    const cleaned = String(rawLoc)
      .replace(/\/\/[A-Za-z0-9_\-\s]+/g, '')
      .replace(/\bBogota\b/g, 'Bogotá')
      .replace(/\bMedellin\b/g, 'Medellín')
      .replace(/\bCucuta\b/g, 'Cúcuta')
      .replace(/\bIbague\b/g, 'Ibagué')
      .replace(/\bMonteria\b/g, 'Montería')
      .replace(/\bQuibdo\b/g, 'Quibdó')
      .replace(/\bCO\b(?=\s*$)/, 'Colombia');

    const seen = new Set();
    const parts = [];
    for (const seg of cleaned.split(',')) {
      const trimmed = seg.replace(/\s+/g, ' ').trim();
      if (!trimmed || trimmed === '-' || trimmed === 'N/A') continue;
      const key = EmpleoCO.normalizeText(trimmed);
      if (seen.has(key)) continue;
      seen.add(key);
      parts.push(trimmed);
    }
    return parts.length > 0 ? parts.join(', ') : fallbackCity || 'Colombia';
  };

  /**
   * Normaliza un objeto oferta al formato unificado interno y precalcula texto indexado para filtrado en <5ms.
   */
  EmpleoCO.normalizeJob = function (raw) {
    const plainDesc = raw.descriptionText || EmpleoCO.stripHtml(raw.descriptionHtml || '');
    const cityInfo = EmpleoCO.detectCity(raw.locationText, raw.title, plainDesc);
    const cleanLocation = EmpleoCO.cleanLocationText(raw.locationText, cityInfo.cityName);
    const modality = raw.modality || EmpleoCO.detectModality(raw.modalityFlags, cleanLocation, raw.title, plainDesc);
    const contractType = raw.contractType || EmpleoCO.detectContractType(raw.rawContract, raw.title, plainDesc);
    const salary = raw.salaryObj || EmpleoCO.extractSalary(raw.salaryText, plainDesc, raw.structuredSalary);
    const dateInfo = EmpleoCO.parseDateInfo(raw.publishedAt);

    const snippetSource = plainDesc || raw.summary || `${raw.department || ''} ${cleanLocation}`.trim();
    const snippet = snippetSource.length > 210 ? `${snippetSource.slice(0, 207).trim()}…` : snippetSource;

    const searchBlob = EmpleoCO.normalizeText(
      [
        raw.title,
        raw.company,
        cityInfo.cityName,
        cityInfo.department,
        cleanLocation,
        raw.department,
        raw.sourceLabel,
        EmpleoCO.MODALITY_LABELS[modality],
        EmpleoCO.CONTRACT_LABELS[contractType],
        plainDesc.slice(0, 2400),
      ].join(' ')
    );

    return {
      id: String(raw.id),
      title: (raw.title || 'Vacante sin título').trim(),
      company: (raw.company || raw.sourceLabel || 'Empresa en Colombia').trim(),
      sourceId: raw.sourceId || 'custom',
      sourceLabel: raw.sourceLabel || raw.company || 'API Pública',
      sourceType: raw.sourceType || 'api',
      cityId: cityInfo.cityId,
      cityName: cityInfo.cityName,
      department: cityInfo.department,
      locationText: cleanLocation,
      modality,
      contractType,
      departmentArea: (raw.department || '').trim(),
      salary,
      publishedAt: dateInfo.timestamp,
      daysAgo: dateInfo.daysAgo,
      dateLabel: dateInfo.label,
      isFresh: dateInfo.isFresh,
      snippet,
      descriptionHtml: raw.descriptionHtml || '',
      descriptionText: plainDesc,
      url: raw.url || '#',
      detailFetchRef: raw.detailFetchRef || null,
      isDemo: Boolean(raw.isDemo),
      searchBlob,
    };
  };

  /**
   * Elimina duplicados entre fuentes manteniendo la oferta con más información.
   */
  EmpleoCO.deduplicateJobs = function (jobs) {
    const map = new Map();
    for (const job of jobs) {
      const key = EmpleoCO.normalizeText(`${job.title}|${job.company}|${job.cityId}`);
      const existing = map.get(key);
      if (!existing) {
        map.set(key, job);
      } else {
        const existingScore = (existing.salary ? 2 : 0) + (existing.descriptionText.length > 100 ? 2 : 0) + (existing.publishedAt > 0 ? 1 : 0);
        const newScore = (job.salary ? 2 : 0) + (job.descriptionText.length > 100 ? 2 : 0) + (job.publishedAt > 0 ? 1 : 0);
        if (newScore > existingScore || (newScore === existingScore && job.publishedAt > existing.publishedAt)) {
          map.set(key, job);
        }
      }
    }
    return Array.from(map.values());
  };
})(window);
