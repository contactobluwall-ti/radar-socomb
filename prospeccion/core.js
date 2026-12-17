// Lectura del Excel de BIMSA y cruce con el Radar. Sin datos: todo llega del archivo o de Supabase.
(function (root) {
  const norm = x => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const GENERICAS = new Set('grupo desarrollos desarrolladora inmobiliaria inmobiliario inmobiliarios sa sapi de cv s rl constructora the group corporativo real estate developer mexico'.split(' '));
  function key(n) {
    const w = norm(String(n || '').replace(/\(.*?\)/g, '')).match(/[a-z0-9&]+/g) || [];
    let k = w.filter(x => !GENERICAS.has(x)).join(' ') || w.join(' ');
    k = [...new Set(k.split(' '))].join(' ');
    return k === 'corporacion vesta' ? 'vesta' : k;
  }
  const TIPOS = [['Hotelería', /hotel|turistic|motel/], ['Vivienda', /vivienda|condominio|residenc|departament/], ['Industrial', /industrial|nave|bodega|carga|logistic/], ['Salud', /salud|hospital|clinica/], ['Educación', /educa|escuela/], ['Comercial y oficinas', /comerci|plaza|oficina|tienda|autoservicio|agencia|gasolin/], ['Infraestructura', /infraestructura|carretera|ferre|tren|puente|hidro|termo|aeropuerto|agua|drenaje|paviment|urbaniz|maritim|obra publica|tratamiento/]];
  const tipoObra = t => { const n = norm(t), f = TIPOS.find(x => x[1].test(n)); return f ? f[0] : 'Otros'; };
  const rol = (r, sector) => (r === 'Desarrollador' || ((r === 'Propietario' || r === 'Inversionista') && sector !== 'Gobierno')) ? 'D' : (/^(Contratista|Subcontratista)/.test(r) ? 'C' : null);

  // ---------- Excel de BIMSA ----------
  const COLUMNAS = ['Clave Proyecto', 'Proyecto', 'Etapa', 'Sector', 'Genero', 'Estado Proyecto', 'Municipio Proyecto', 'Localizacion', 'Inversión (Pesos Mexicanos)', 'Fecha Inicio', 'Fecha Terminacion', 'Rol Compania', 'Compania', 'Telefono1', 'Pagina Web', 'Sup Construida (m²)', 'Descripcion', 'Acabados', 'Contacto 1', 'Puesto 1', 'Email 1'];
  const PLANTILLA = [...COLUMNAS, 'Contacto 2', 'Puesto 2', 'Email 2', 'Contacto 3', 'Puesto 3', 'Email 3', 'Telefono2', 'Telefono3', 'Extension 1', 'Extension 2', 'Extension 3'];
  function parseBimsa(rows) {
    const h = rows.findIndex(r => r && r.some(c => String(c).trim() === 'Clave Proyecto'));
    if (h < 0) throw new Error('No encontré la columna "Clave Proyecto". ¿Es el Excel de BIMSA?');
    const col = {};
    rows[h].forEach((c, i) => { col[String(c || '').trim()] = i; });
    const faltan = COLUMNAS.filter(c => !(c in col));
    if (faltan.length) throw new Error('Al archivo le faltan columnas: ' + faltan.join(', '));
    const texto = v => v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? '').replace(/\s+/g, ' ').trim();
    const vistos = new Set(), obras = [];
    for (const r of rows.slice(h + 1)) {
      const s = c => texto(r[col[c]]), num = c => Math.trunc(Number(s(c).replace(/[$,]/g, '')) || 0);
      const clave = s('Clave Proyecto');
      if (!clave || vistos.has(clave)) continue;
      vistos.add(clave);
      const ct = [];
      for (const i of [1, 2, 3]) {
        const n = col['Contacto ' + i] === undefined ? '' : s('Contacto ' + i), m = col['Email ' + i] === undefined ? '' : s('Email ' + i).toLowerCase();
        if (n || m) ct.push([n, col['Puesto ' + i] === undefined ? '' : s('Puesto ' + i), m, col['Extension ' + i] === undefined ? '' : s('Extension ' + i)]);
      }
      obras.push([clave, s('Proyecto'), s('Etapa'), s('Sector'), s('Genero'), s('Estado Proyecto'), s('Municipio Proyecto'), s('Localizacion'), num('Inversión (Pesos Mexicanos)'), s('Fecha Inicio').slice(0, 10), s('Fecha Terminacion').slice(0, 10), s('Rol Compania'), s('Compania'), [...new Set(['Telefono1', 'Telefono2', 'Telefono3'].map(c => col[c] === undefined ? '' : s(c)).filter(Boolean))].join(' / '), s('Pagina Web'), ct, num('Sup Construida (m²)'), s('Descripcion').slice(0, 320), s('Acabados').slice(0, 320)]);
    }
    if (!obras.length) throw new Error('El archivo no trae obras.');
    return obras;
  }

  // ---------- Cruce ----------
  const CALLE = /\b(av|ave|avenida|blvd|boulevard|bulevar|calle|carr|carretera|calz|calzada|prol|prolongacion|paseo|circuito|camino|periferico|libramiento|anillo|autopista|privada)\b|(#|\bkm\.?)\s*\d/;
  const GOB = /gobierno|imss|issste|infonavit|universidad|ayuntamiento|secretar|instituto|unam|infejal|imife|fovissste|convocante|federal|sict|scop|iifeq|idefeey|dif /;
  const limpia = (t, primero) => {
    t = String(t || '').replace(/\s*\([^()]*\)/g, '');
    if (primero) t = t.split(';')[0];
    return /^\s*no publicad/i.test(t) ? '' : t.replace(/^[ .;]+|[ .;]+$/g, '');
  };
  const nombresDe = t => limpia(t, true).split(/,| y | con /).map(x => x.trim()).filter(x => x && x.length <= 45 && !/no publicad|por confirmar|no confirmad|no nombrad|no identificad|por definir|^inversi|^programa|por licitar|autoridades|municipales|sedena|conavi|secihti|attrapi|privad[oa]s?$|:/i.test(x) && !GOB.test(norm(x) + ' '));
  const VACIAS = new Set('de del la las los el en y a para con sin torre torres residencial residences hotel resort proyecto obra fase etapa departamentos casas parque park plaza centro nuevo nueva edificio'.split(' '));
  const palabras = n => new Set((norm(n).match(/[a-z0-9]{3,}/g) || []).filter(w => !VACIAS.has(w)));

  function armar({ estados, bimsa, obras, contactos, empresas, ajustes }) {
    const EMP = [], ei = new Map(), CT = [], ci = new Map(), OB = [];
    const estadoDe = t => { const n = norm(t).replace('edo. de mexico', 'estado de mexico'); const i = estados.findIndex(x => norm(x) === n); if (i >= 0) return i;
      return estados.reduce((m, x, j) => n.startsWith(norm(x)) && (m < 0 || x.length > estados[m].length) ? j : m, -1); };
    function compania(nombre, tel = '', web = '') {
      const k = key(nombre);
      if (!ei.has(k)) { ei.set(k, EMP.length); EMP.push([nombre, tel, web]); }
      else { const e = EMP[ei.get(k)]; e[1] = e[1] || tel; e[2] = e[2] || web; }
      return ei.get(k);
    }
    function contacto(c, nombre, puesto, correo, nota = '', li = '') {
      const k = c + '|' + norm(nombre) + '|' + correo;
      if (!ci.has(k)) { ci.set(k, CT.length); CT.push([c, nombre, puesto, correo, nota, li]); }
      return ci.get(k);
    }

    for (const [clave, nombre, etapa, sector, genero, estado, mun, dir, inv, ini, fin, rc, comp, tel, web, cts, m2, desc, acab] of bimsa) {
      const t = rol(rc, sector);
      let links = [], ids = [];
      if (t && comp) {
        const c = compania(comp, tel, web);
        links = [[c, t]];
        ids = [...new Set(cts.map(x => { const i = contacto(c, x[0], x[1], x[2]); if (x[3] && !CT[i][7]) { CT[i][7] = x[3]; CT[i][8] = tel; } return i; }))];
      }
      const o = { id: clave, n: nombre, f: ['B'], e: estadoDe(estado), mun, dir, tipo: tipoObra(genero), gen: genero, etapa, sector, inv, ini, fin, emp: links, ct: ids, m2, desc, acab };
      const nd = norm(dir);
      if (dir && !nd.startsWith('red federal')) {
        if (CALLE.test(nd)) o.loc = ['x', dir];
        else {
          const conocidos = new Set([norm(mun), norm(estado), 'edo. de mexico', 'cd. ' + norm(mun)]);
          const partes = dir.split(',').map(x => x.trim()).filter(x => !conocidos.has(norm(x)));
          if (partes.length) o.loc = ['r', partes.join(', ') + ', ' + mun];
        }
      }
      OB.push(o);
    }
    const porClave = new Map(OB.map(o => [o.id, o]));

    const agrupa = (lista) => { const m = new Map(); for (const x of lista) { if (!m.has(x.obra_id)) m.set(x.obra_id, []); m.get(x.obra_id).push(x); } return m; };
    const ctPor = agrupa(contactos), empPor = agrupa(empresas), aj = new Map(ajustes.map(a => [a.obra_id, a]));

    for (const r of [...obras].sort((a, b) => a.id.localeCompare(b.id))) {
      const a = aj.get(r.id), links = [], lm = new Map(), deObra = empPor.get(r.id) || [];
      const liga = (n, t) => { const k = key(n); if (!k || lm.has(k + t)) return; const c = compania(n); lm.set(k + t, c); links.push([c, t]); };
      for (const [n, t] of (a && a.empresas) || []) liga(n, t);
      if (!(a && a.empresas && a.empresas.length)) {
        for (const x of deObra) if (x.rol === 'desarrollador' || x.rol === 'constructora') liga(limpia(x.nombre), x.rol === 'desarrollador' ? 'D' : 'C');
        if (!links.length && !a) { nombresDe(r.desarrollador).forEach(n => liga(n, 'D')); nombresDe(r.constructora).forEach(n => liga(n, 'C')); }
      }
      const porNombre = new Map(links.map(([c]) => [key(EMP[c][0]), c]));
      for (const x of deObra) {
        const c = porNombre.get(key(x.nombre));
        if (x.rol !== 'gerencia' && c !== undefined) { EMP[c][1] = EMP[c][1] || x.telefono || ''; EMP[c][2] = EMP[c][2] || x.sitio_web || ''; }
      }
      const ids = [];
      for (const x of (ctPor.get(r.id) || []).slice().sort((p, q) => p.id - q.id)) {
        if (x.tipo !== 'decisor' || !x.nombre || x.dato_ok === false || x.correo_estado === 'invalido') continue;
        const ek = key(x.empresa || ''), cargo = x.cargo || '';
        let c;
        if (ek) for (const [k, v] of porNombre) if (k === ek || ek.includes(k) || k.includes(ek)) { c = v; break; }
        if (c === undefined) for (const [k, v] of porNombre) if (new RegExp('\\b' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(norm(cargo))) { c = v; break; }
        if (c === undefined) {
          const t = { desarrollador: 'D', constructora: 'C' }[x.rol_empresa], cand = links.filter(l => l[1] === t);
          if (cand.length === 1) c = cand[0][0];
        }
        const mail = (x.correo || '').toLowerCase();
        const i = contacto(c === undefined ? -1 : c, x.nombre, cargo, mail, mail && x.correo_estado !== 'verificado' ? 'Correo sin verificar' : '', x.linkedin_url || '');
        if (x.telefono) CT[i][6] = x.telefono;
        if (!ids.includes(i)) ids.push(i);
      }
      const extra = { soc: r.id, url: r.fuente_url || '', et_r: limpia(r.etapa, true), ahora: limpia(r.familias_ahora), despues: limpia(r.familias_despues), tel: limpia(r.telefono_empresa, true), mail: limpia(r.correo_empresa, true), web: limpia(r.sitio_web, true).split(' ')[0], puntos: r.puntos };
      if (r.estado && r.estado !== 'no') extra.seg = [r.estado, String(r.estado_cambiado_en || '').slice(0, 10)];
      const e = estadoDe(r.entidad);
      // Misma obra en BIMSA: clave anotada, o mismo estado, misma empresa y nombre casi igual
      let igual = a && a.bimsa_clave && porClave.get(a.bimsa_clave);
      if (!igual) {
        const mias = palabras(r.obra), cs = new Set(links.map(l => l[0]));
        igual = OB.find(o => {
          if (o.f.includes('R') || o.e !== e || !o.emp.some(l => cs.has(l[0]))) return false;
          const otras = palabras(o.n), comunes = [...mias].filter(w => otras.has(w));
          return comunes.length >= 2 && comunes.length >= Math.min(mias.size, otras.size) * 0.75;
        });
      }
      if (igual) {
        igual.f.push('R'); igual.r = extra;
        const ya = new Set(igual.emp.map(l => l[0]));
        igual.emp = igual.emp.concat(links.filter(l => !ya.has(l[0])));
        igual.ct = igual.ct.concat(ids.filter(i => !igual.ct.includes(i)));
        continue;
      }
      const o = { id: r.id, n: r.obra, f: ['R'], e, mun: limpia(r.ciudad), dir: limpia(r.obra_direccion, true), tipo: tipoObra(r.categoria), gen: r.categoria || '', etapa: 'Según radar', sector: GOB.test(norm(r.desarrollador)) ? 'Gobierno' : 'Privado', inv: 0, ini: '', fin: '', emp: links, ct: ids, m2: 0, desc: '', acab: '', r: extra };
      if ((a && a.exacta) || r.obra_ubicacion_precision === 'exacta') { if (o.dir) o.loc = ['x', o.dir]; }
      else if (a && a.referencia) o.loc = ['r', a.referencia];
      else if (r.obra_ubicacion_precision === 'aproximada' && o.dir) o.loc = ['r', o.dir];
      OB.push(o);
    }
    return { empresas: EMP, contactos: CT, obras: OB };
  }

  const api = { norm, key, parseBimsa, armar , PLANTILLA};
  if (typeof module !== 'undefined') module.exports = api; else root.Cruce = api;
})(this);
