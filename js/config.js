/**
 * EmpleoRápido CO — Configuración general, ciudades de Colombia, fuentes públicas y generadores de enlaces multi-portal.
 */
(function (global) {
  'use strict';

  const EmpleoCO = (global.EmpleoCO = global.EmpleoCO || {});

  // Salario Mínimo Mensual Legal Vigente Colombia 2026 (Decreto 1469 de 2025)
  EmpleoCO.SMMLV_COP = 1750905;
  EmpleoCO.AUXILIO_TRANSPORTE_COP = 249095;
  EmpleoCO.USD_TO_COP_ESTIMATE = 4100;

  EmpleoCO.COLOMBIA_CITIES = [
    {
      id: 'todas',
      name: 'Toda Colombia',
      short: 'Toda Colombia',
      department: 'Colombia',
      aliases: ['colombia'],
      computrabajo: '',
      elempleo: '',
      magneto: '',
      linkedin: 'Colombia',
      indeed: 'Colombia',
    },
    {
      id: 'bogota',
      name: 'Bogotá, D.C.',
      short: 'Bogotá',
      department: 'Cundinamarca',
      aliases: ['bogota', 'bogotá', 'bogota d.c.', 'bogota dc', 'cundinamarca', 'chia', 'chía', 'soacha', 'cajica', 'cajicá', 'mosquera', 'funza', 'cota', 'madrid', 'zipaquira', 'zipaquirá', 'tocancipa', 'tocancipá', 'siberia'],
      computrabajo: 'bogota-dc',
      elempleo: 'bogota',
      magneto: 'loc-bogota-d.c.-co',
      linkedin: 'Bogotá, Distrito Capital, Colombia',
      indeed: 'Bogotá, Cundinamarca',
    },
    {
      id: 'medellin',
      name: 'Medellín',
      short: 'Medellín',
      department: 'Antioquia',
      aliases: ['medellin', 'medellín', 'antioquia', 'envigado', 'sabaneta', 'itagui', 'itagüí', 'bello', 'rionegro', 'la estrella', 'copacabana', 'guayabal'],
      computrabajo: 'medellin',
      elempleo: 'medellin',
      magneto: 'loc-medellin-antioquia',
      linkedin: 'Medellín, Antioquia, Colombia',
      indeed: 'Medellín, Antioquia',
    },
    {
      id: 'cali',
      name: 'Cali',
      short: 'Cali',
      department: 'Valle del Cauca',
      aliases: ['cali', 'santiago de cali', 'valle del cauca', 'yumbo', 'palmira', 'jamundi', 'jamundí', 'buga', 'tulua', 'tuluá'],
      computrabajo: 'cali',
      elempleo: 'cali',
      magneto: 'loc-cali-valle-del-cauca',
      linkedin: 'Cali, Valle del Cauca, Colombia',
      indeed: 'Cali, Valle del Cauca',
    },
    {
      id: 'barranquilla',
      name: 'Barranquilla',
      short: 'Barranquilla',
      department: 'Atlántico',
      aliases: ['barranquilla', 'atlantico', 'atlántico', 'soledad', 'malambo', 'puerto colombia'],
      computrabajo: 'barranquilla',
      elempleo: 'barranquilla',
      magneto: 'loc-barranquilla-atlantico',
      linkedin: 'Barranquilla, Atlántico, Colombia',
      indeed: 'Barranquilla, Atlántico',
    },
    {
      id: 'bucaramanga',
      name: 'Bucaramanga',
      short: 'Bucaramanga',
      department: 'Santander',
      aliases: ['bucaramanga', 'santander', 'floridablanca', 'giron', 'girón', 'piedecuesta', 'barrancabermeja'],
      computrabajo: 'bucaramanga',
      elempleo: 'bucaramanga',
      magneto: 'loc-bucaramanga-santander',
      linkedin: 'Bucaramanga, Santander, Colombia',
      indeed: 'Bucaramanga, Santander',
    },
    {
      id: 'cartagena',
      name: 'Cartagena',
      short: 'Cartagena',
      department: 'Bolívar',
      aliases: ['cartagena', 'cartagena de indias', 'bolivar', 'bolívar', 'turbaco', 'mamonal'],
      computrabajo: 'cartagena-de-indias',
      elempleo: 'cartagena',
      magneto: 'loc-cartagena-bolivar',
      linkedin: 'Cartagena, Bolívar, Colombia',
      indeed: 'Cartagena, Bolívar',
    },
    {
      id: 'pereira',
      name: 'Pereira',
      short: 'Pereira',
      department: 'Risaralda',
      aliases: ['pereira', 'risaralda', 'dosquebradas', 'santa rosa de cabal'],
      computrabajo: 'pereira',
      elempleo: 'pereira',
      magneto: 'loc-pereira-risaralda',
      linkedin: 'Pereira, Risaralda, Colombia',
      indeed: 'Pereira, Risaralda',
    },
    {
      id: 'manizales',
      name: 'Manizales',
      short: 'Manizales',
      department: 'Caldas',
      aliases: ['manizales', 'caldas', 'villamaria', 'villamaría', 'chinchina'],
      computrabajo: 'manizales',
      elempleo: 'manizales',
      magneto: 'loc-manizales-caldas',
      linkedin: 'Manizales, Caldas, Colombia',
      indeed: 'Manizales, Caldas',
    },
    {
      id: 'cucuta',
      name: 'Cúcuta',
      short: 'Cúcuta',
      department: 'Norte de Santander',
      aliases: ['cucuta', 'cúcuta', 'norte de santander', 'villa del rosario', 'los patios'],
      computrabajo: 'cucuta',
      elempleo: 'cucuta',
      magneto: 'loc-cucuta-norte-de-santander',
      linkedin: 'Cúcuta, Norte de Santander, Colombia',
      indeed: 'Cúcuta, Norte de Santander',
    },
    {
      id: 'ibague',
      name: 'Ibagué',
      short: 'Ibagué',
      department: 'Tolima',
      aliases: ['ibague', 'ibagué', 'tolima'],
      computrabajo: 'ibague',
      elempleo: 'ibague',
      magneto: 'loc-ibague-tolima',
      linkedin: 'Ibagué, Tolima, Colombia',
      indeed: 'Ibagué, Tolima',
    },
    {
      id: 'santa_marta',
      name: 'Santa Marta',
      short: 'Santa Marta',
      department: 'Magdalena',
      aliases: ['santa marta', 'magdalena'],
      computrabajo: 'santa-marta',
      elempleo: 'santa-marta',
      magneto: 'loc-santa-marta-magdalena',
      linkedin: 'Santa Marta, Magdalena, Colombia',
      indeed: 'Santa Marta, Magdalena',
    },
    {
      id: 'villavicencio',
      name: 'Villavicencio',
      short: 'Villavicencio',
      department: 'Meta',
      aliases: ['villavicencio', 'meta', 'acacias', 'acacías'],
      computrabajo: 'villavicencio',
      elempleo: 'villavicencio',
      magneto: 'loc-villavicencio-meta',
      linkedin: 'Villavicencio, Meta, Colombia',
      indeed: 'Villavicencio, Meta',
    },
    {
      id: 'armenia',
      name: 'Armenia',
      short: 'Armenia',
      department: 'Quindío',
      aliases: ['armenia', 'quindio', 'quindío'],
      computrabajo: 'armenia',
      elempleo: 'armenia',
      magneto: 'loc-armenia-quindio',
      linkedin: 'Armenia, Quindío, Colombia',
      indeed: 'Armenia, Quindío',
    },
    {
      id: 'pasto',
      name: 'Pasto',
      short: 'Pasto',
      department: 'Nariño',
      aliases: ['pasto', 'san juan de pasto', 'narino', 'nariño', 'ipiales'],
      computrabajo: 'pasto',
      elempleo: 'pasto',
      magneto: 'loc-pasto-narino',
      linkedin: 'Pasto, Nariño, Colombia',
      indeed: 'Pasto, Nariño',
    },
    {
      id: 'monteria',
      name: 'Montería',
      short: 'Montería',
      department: 'Córdoba',
      aliases: ['monteria', 'montería', 'cordoba', 'córdoba'],
      computrabajo: 'monteria',
      elempleo: 'monteria',
      magneto: 'loc-monteria-cordoba',
      linkedin: 'Montería, Córdoba, Colombia',
      indeed: 'Montería, Córdoba',
    },
    {
      id: 'neiva',
      name: 'Neiva',
      short: 'Neiva',
      department: 'Huila',
      aliases: ['neiva', 'huila'],
      computrabajo: 'neiva',
      elempleo: 'neiva',
      magneto: 'loc-neiva-huila',
      linkedin: 'Neiva, Huila, Colombia',
      indeed: 'Neiva, Huila',
    },
    {
      id: 'valledupar',
      name: 'Valledupar',
      short: 'Valledupar',
      department: 'Cesar',
      aliases: ['valledupar', 'cesar'],
      computrabajo: 'valledupar',
      elempleo: 'valledupar',
      magneto: 'loc-valledupar-cesar',
      linkedin: 'Valledupar, Cesar, Colombia',
      indeed: 'Valledupar, Cesar',
    },
    {
      id: 'riohacha',
      name: 'Riohacha',
      short: 'Riohacha',
      department: 'La Guajira',
      aliases: ['riohacha', 'guajira', 'la guajira', 'maicao'],
      computrabajo: 'riohacha',
      elempleo: 'riohacha',
      magneto: 'loc-riohacha-la-guajira',
      linkedin: 'Riohacha, La Guajira, Colombia',
      indeed: 'Riohacha, La Guajira',
    },
    {
      id: 'quibdo',
      name: 'Quibdó',
      short: 'Quibdó',
      department: 'Chocó',
      aliases: ['quibdo', 'quibdó', 'choco', 'chocó'],
      computrabajo: 'quibdo',
      elempleo: 'quibdo',
      magneto: 'loc-quibdo-choco',
      linkedin: 'Quibdó, Chocó, Colombia',
      indeed: 'Quibdó, Chocó',
    },
  ];

  EmpleoCO.QUICK_CITY_IDS = ['todas', 'bogota', 'medellin', 'cali', 'barranquilla', 'bucaramanga', 'cartagena', 'pereira'];

  EmpleoCO.QUICK_ROLES = [
    'Auxiliar administrativo',
    'Ventas',
    'Ingeniero',
    'Logística',
    'Contabilidad',
    'Servicio al cliente',
    'Operaciones',
    'Desarrollador',
  ];

  EmpleoCO.EXCLUDE_SUGGESTIONS = [
    'prácticas',
    'call center',
    'bilingüe',
    'senior',
    'comisión',
    'nocturno',
  ];

  EmpleoCO.DATE_OPTIONS = [
    { id: 'all', label: 'Cualquier fecha', days: null, linkedinSec: '', computrabajo: '', indeed: '' },
    { id: '1', label: 'Últimas 24 h', days: 1, linkedinSec: 'r86400', computrabajo: '1', indeed: '1' },
    { id: '3', label: 'Últimos 3 días', days: 3, linkedinSec: 'r259200', computrabajo: '3', indeed: '3' },
    { id: '7', label: 'Última semana', days: 7, linkedinSec: 'r604800', computrabajo: '7', indeed: '7' },
    { id: '30', label: 'Último mes', days: 30, linkedinSec: 'r2592000', computrabajo: '30', indeed: '30' },
  ];

  EmpleoCO.SALARY_PRESETS = [
    { value: 0, label: 'Cualquiera' },
    { value: 1750000, label: '1 SMMLV+' },
    { value: 2500000, label: '$2,5M+' },
    { value: 4000000, label: '$4M+' },
    { value: 6000000, label: '$6M+' },
    { value: 10000000, label: '$10M+' },
  ];

  /**
   * Fuentes públicas gratuitas verificadas con vacantes activas en Colombia (sin clave requerida).
   */
  EmpleoCO.DEFAULT_SOURCES = [
    { id: 'sr:BoschGroup', type: 'smartrecruiters', slug: 'BoschGroup', label: 'Bosch Colombia', category: 'Industria e Ingeniería', enabled: true },
    { id: 'sr:SGS', type: 'smartrecruiters', slug: 'SGS', label: 'SGS Colombia', category: 'Calidad, Lab y Logística', enabled: true },
    { id: 'sr:Genfar', type: 'smartrecruiters', slug: 'Genfar', label: 'Genfar', category: 'Farma y Manufactura', enabled: true },
    { id: 'sr:NielsenIQ', type: 'smartrecruiters', slug: 'NielsenIQ', label: 'NielsenIQ Colombia', category: 'Finanzas y Analítica', enabled: true },
    { id: 'sr:Sutherland', type: 'smartrecruiters', slug: 'Sutherland', label: 'Sutherland Colombia', category: 'Operaciones y Servicio', enabled: true },
    { id: 'sr:AveryDennison', type: 'smartrecruiters', slug: 'AveryDennison', label: 'Avery Dennison', category: 'Manufactura y Soporte', enabled: true },
    { id: 'sr:RedBull', type: 'smartrecruiters', slug: 'RedBull', label: 'Red Bull Colombia', category: 'Comercial y Marketing', enabled: true },
    { id: 'sr:DrReddysLaboratoriesLimited', type: 'smartrecruiters', slug: 'DrReddysLaboratoriesLimited', label: "Dr. Reddy's CO", category: 'Salud y Ventas', enabled: true },
    { id: 'sr:AlpadiaLanguageSchoolsSA', type: 'smartrecruiters', slug: 'AlpadiaLanguageSchoolsSA', label: 'Alpadia Bogotá', category: 'Marketing y Educación', enabled: true },
    { id: 'sr:TurnerTownsend', type: 'smartrecruiters', slug: 'TurnerTownsend', label: 'Turner & Townsend', category: 'Proyectos e Ingeniería', enabled: true },
    { id: 'ashby:addi', type: 'ashby', slug: 'addi', label: 'Addi Colombia', category: 'Ventas en Campo y Fintech', enabled: true },
    { id: 'ashby:Skydropx', type: 'ashby', slug: 'Skydropx', label: 'Skydropx CO', category: 'Logística y Clientes', enabled: true },
    { id: 'ashby:nubank', type: 'ashby', slug: 'nubank', label: 'Nu Colombia', category: 'Banca y Tecnología', enabled: true },
    { id: 'ashby:doctoralia-colombia', type: 'ashby', slug: 'doctoralia-colombia', label: 'Doctoralia CO', category: 'Salud y Comercial', enabled: true },
    { id: 'sr:Eurofins', type: 'smartrecruiters', slug: 'Eurofins', label: 'Eurofins Colombia', category: 'Laboratorio y Talento Humano', enabled: true },
    { id: 'sr:Experian', type: 'smartrecruiters', slug: 'Experian', label: 'Experian Colombia', category: 'Compras, Finanzas y Datos', enabled: true },
    { id: 'ashby:simetrik', type: 'ashby', slug: 'simetrik', label: 'Simetrik Colombia', category: 'Finanzas y Tecnología', enabled: true },
    { id: 'jobicy:latam', type: 'jobicy', slug: 'latam', label: 'Jobicy LATAM', category: 'Remoto / Híbrido LATAM', enabled: false },
    { id: 'remotive:all', type: 'remotive', slug: 'all', label: 'Remotive Global', category: 'Remoto Internacional', enabled: false },
  ];

  function slugifyEs(text) {
    return (text || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  function buildBooleanQuery(query, excludeTerms) {
    const base = (query || '').trim();
    const negs = (excludeTerms || [])
      .map((t) => t.trim())
      .filter(Boolean)
      .map((t) => (/\s/.test(t) ? `-"${t}"` : `-${t}`));
    return [base, ...negs].filter(Boolean).join(' ').trim();
  }

  EmpleoCO.getCityById = function (cityId) {
    return EmpleoCO.COLOMBIA_CITIES.find((c) => c.id === cityId) || EmpleoCO.COLOMBIA_CITIES[0];
  };

  /**
   * Construye enlaces directos con filtros precargados para los 9 portales más usados en Colombia.
   */
  EmpleoCO.buildPortalLinks = function (state) {
    const query = (state.query || '').trim();
    const city = EmpleoCO.getCityById(state.city);
    const modality = state.modality || 'presencial';
    const dateOpt = EmpleoCO.DATE_OPTIONS.find((d) => d.id === state.dateRange) || EmpleoCO.DATE_OPTIONS[0];
    const excludes = state.excludeTerms || [];

    const qSlug = slugifyEs(query);
    const boolQ = buildBooleanQuery(query, excludes);
    const modalityWord = modality === 'presencial' ? 'presencial' : modality === 'hibrido' ? 'hibrido' : modality === 'remoto' ? 'remoto' : '';

    // 1. Computrabajo Colombia
    let computrabajoUrl = 'https://co.computrabajo.com/ofertas-de-trabajo/';
    if (qSlug && city.computrabajo) {
      computrabajoUrl = `https://co.computrabajo.com/trabajo-de-${qSlug}-en-${city.computrabajo}`;
    } else if (qSlug) {
      computrabajoUrl = `https://co.computrabajo.com/trabajo-de-${qSlug}`;
    } else if (city.computrabajo) {
      computrabajoUrl = `https://co.computrabajo.com/empleos-en-${city.computrabajo}`;
    }
    const ctParams = new URLSearchParams();
    if (dateOpt.computrabajo) ctParams.set('pubdate', dateOpt.computrabajo);
    if (ctParams.toString()) computrabajoUrl += `?${ctParams.toString()}`;

    // 2. ElEmpleo.com Colombia
    let elempleoUrl = 'https://www.elempleo.com/co/ofertas-empleo/';
    if (city.elempleo) elempleoUrl += `${city.elempleo}`;
    if (query) {
      elempleoUrl += `?trabajo=${encodeURIComponent(query)}`;
    }

    // 3. Magneto 365 Colombia
    let magnetoUrl = 'https://www.magneto365.com/co/trabajos/buscar';
    if (city.magneto) magnetoUrl += `/${city.magneto}`;
    if (query) {
      magnetoUrl += `?search=${encodeURIComponent(query)}`;
    }

    // 4. LinkedIn Colombia (f_WT: 1=Presencial, 3=Híbrido, 2=Remoto)
    const liParams = new URLSearchParams();
    if (boolQ) liParams.set('keywords', boolQ);
    liParams.set('location', city.linkedin);
    if (modality === 'presencial') liParams.set('f_WT', '1');
    else if (modality === 'hibrido') liParams.set('f_WT', '3');
    else if (modality === 'remoto') liParams.set('f_WT', '2');
    if (dateOpt.linkedinSec) liParams.set('f_TPR', dateOpt.linkedinSec);
    liParams.set('sortBy', 'DD');
    const linkedinUrl = `https://www.linkedin.com/jobs/search/?${liParams.toString()}`;

    // 5. Indeed Colombia
    const indParams = new URLSearchParams();
    const indQ = [query, modality === 'presencial' ? 'presencial' : modality === 'hibrido' ? 'hibrido' : '', ...excludes.map((t) => `-${t}`)].filter(Boolean).join(' ').trim();
    if (indQ) indParams.set('q', indQ);
    indParams.set('l', city.indeed);
    if (dateOpt.indeed) indParams.set('fromage', dateOpt.indeed);
    indParams.set('sort', 'date');
    const indeedUrl = `https://co.indeed.com/jobs?${indParams.toString()}`;

    // 6. Google Empleos (Google Jobs Colombia)
    const googleQuery = [query || 'empleo', modalityWord, city.id === 'todas' ? 'Colombia' : `${city.short} Colombia`, ...excludes.map((t) => `-${t}`)]
      .filter(Boolean)
      .join(' ');
    const googleJobsUrl = `https://www.google.com/search?q=${encodeURIComponent(googleQuery)}&ibp=htl;jobs`;

    // 7. Jooble Colombia
    const joobleParams = new URLSearchParams();
    if (query) joobleParams.set('ukw', query);
    if (city.id !== 'todas') joobleParams.set('rgns', city.short);
    const joobleUrl = `https://co.jooble.org/SearchResult?${joobleParams.toString()}`;

    // 8. Opcionempleo Colombia
    const opParams = new URLSearchParams();
    if (query) opParams.set('s', query);
    opParams.set('l', city.id === 'todas' ? 'Colombia' : city.short);
    const opcionUrl = `https://www.opcionempleo.com.co/empleos?${opParams.toString()}`;

    // 9. Servicio Público de Empleo (SPE Colombia)
    const speUrl = 'https://www.buscadordeempleo.gov.co/';

    return [
      { id: 'computrabajo', name: 'Computrabajo', url: computrabajoUrl, top: true },
      { id: 'elempleo', name: 'ElEmpleo', url: elempleoUrl, top: true },
      { id: 'magneto', name: 'Magneto 365', url: magnetoUrl, top: true },
      { id: 'linkedin', name: 'LinkedIn', url: linkedinUrl, top: true },
      { id: 'indeed', name: 'Indeed CO', url: indeedUrl, top: false },
      { id: 'google', name: 'Google Empleos', url: googleJobsUrl, top: false },
      { id: 'jooble', name: 'Jooble CO', url: joobleUrl, top: false },
      { id: 'opcionempleo', name: 'Opcionempleo', url: opcionUrl, top: false },
      { id: 'spe', name: 'SPE Gobierno', url: speUrl, top: false },
    ];
  };
})(window);
