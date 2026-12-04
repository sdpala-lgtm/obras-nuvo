/**
 * BUZÓN DE COMPROBANTES · Nuvó / DP / TS
 * Recibe fotos, escaneos y PDF desde la app y los guarda en Drive:
 *   <carpeta de la obra>/COMPROBANTES/<archivo>
 * Si la obra no tiene carpeta cargada en la app, usa  <raíz>/<Cliente - Obra>/COMPROBANTES.
 *
 * Una vez: editar configurar(), ejecutarla, y publicar como "Aplicación web"
 * (Ejecutar como: yo · Quién tiene acceso: cualquier persona).
 */
function configurar() {
  PropertiesService.getScriptProperties().setProperties({
    // Cada espacio es independiente. Dejá sin tocar los que no uses.
    TOKEN_NUVO: 'CAMBIAR', ROOT_NUVO: 'CAMBIAR',   // raíz: carpeta de Nuvó en Drive
    TOKEN_ARQ:  'CAMBIAR', ROOT_ARQ:  'CAMBIAR',   // DP
    TOKEN_TS:   'CAMBIAR', ROOT_TS:   'CAMBIAR'    // TS
  });
}

function doGet() { return salida_({ ok: true, msg: 'Buzón de comprobantes activo' }); }

function doPost(e) {
  try {
    var b = JSON.parse(e.postData.contents);
    var sp = String(b.space || '').toUpperCase();
    if (sp === 'DP') sp = 'ARQ';
    if (['NUVO', 'ARQ', 'TS'].indexOf(sp) < 0) return salida_({ ok: false, error: 'espacio inválido' });
    var P = PropertiesService.getScriptProperties();
    var tok = P.getProperty('TOKEN_' + sp), root = P.getProperty('ROOT_' + sp);
    if (!tok || tok === 'CAMBIAR' || !root || root === 'CAMBIAR' || b.token !== tok)
      return salida_({ ok: false, error: 'no autorizado' });
    var u = b.upload;
    if (!u || !u.data) return salida_({ ok: false, error: 'sin archivo' });

    var lock = LockService.getScriptLock();
    lock.waitLock(25000);
    try {
      var carpeta = carpetaComprobantes_(root, u);
      var nombre = limpiar_(u.name || ('comprobante_' + Date.now()), 120);
      var bytes = Utilities.base64Decode(u.data);
      var it = carpeta.getFilesByName(nombre);
      while (it.hasNext()) {                       // reintento del mismo archivo: no duplicar
        var f0 = it.next();
        if (f0.getSize() === bytes.length) return salida_({ ok: true, url: f0.getUrl(), id: f0.getId(), repetido: true });
        nombre = nombre.replace(/(\.\w+)?$/, '_' + (Date.now() % 100000) + '$1');
      }
      var blob = Utilities.newBlob(bytes, u.mime || 'application/octet-stream', nombre);
      var f = carpeta.createFile(blob);
      f.setDescription([u.tipo, u.obra, u.cliente, u.concepto, u.proveedor, u.fecha, u.importe && (u.moneda + ' ' + u.importe)]
        .filter(String).join(' · '));
      return salida_({ ok: true, url: f.getUrl(), id: f.getId(), carpeta: carpeta.getUrl() });
    } finally { lock.releaseLock(); }
  } catch (err) {
    return salida_({ ok: false, error: String(err) });
  }
}

function carpetaComprobantes_(rootId, u) {
  var base = null;
  if (u.folderId) { try { base = DriveApp.getFolderById(u.folderId); } catch (e) { base = null; } }
  if (!base) {
    var raiz = DriveApp.getFolderById(rootId);
    base = sub_(raiz, limpiar_((u.cliente ? u.cliente + ' - ' : '') + (u.obra || 'Sin obra'), 80));
  }
  return sub_(base, 'COMPROBANTES');
}
function sub_(padre, nombre) {
  var it = padre.getFoldersByName(nombre);
  return it.hasNext() ? it.next() : padre.createFolder(nombre);
}
function limpiar_(s, max) {
  return String(s).replace(/[\\\/:*?"<>|#%&{}$!'@+`=\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}
function salida_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
