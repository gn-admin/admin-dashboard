/*
 * Redireccion de la pagina antigua de firma al flujo nuevo de la web publica.
 *
 * Los enlaces enviados antes apuntan a `gn-admin.github.io/admin-dashboard/
 * firma.html?token=...`. En produccion se manda al nuevo formulario, que ya
 * incluye DNI + OTP + descarga/editor PDF. En local (localhost) o en cualquier
 * otro host se mantiene la pagina antigua para no romper las pruebas.
 */
(function () {
  'use strict';

  var host = String(window.location.hostname || '').toLowerCase();
  var produccion = host === 'gn-admin.github.io' || host === 'gruponebak.net' || host === 'www.gruponebak.net';
  if (!produccion) return;

  var token = '';
  try {
    token = new URLSearchParams(window.location.search).get('token') || '';
  } catch (e) {
    token = '';
  }
  if (!token) return;

  window.location.replace('https://www.gruponebak.net/firma-contrato/?token=' + encodeURIComponent(token));
})();
