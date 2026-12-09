// Acciones comunes sobre la interfaz de BikeGo (mapa, alquiler, escáner y devolución).
// Centraliza los selectores para que un cambio visual se ajuste en un solo lugar.
const visible = (l, timeout = 15000) => l.waitFor({ state: 'visible', timeout });
/**
 * Pulsa una sección de la navegación principal (barra lateral o barra inferior).
 * En móvil algunas secciones, como el catálogo de códigos, se abren desde la hoja de Explorar.
 */
async function ir(page, name) {
  const enNav = page.getByRole('navigation').getByRole('button', { name, exact: true });
  if (await enNav.count()) return enNav.first().click();
  await page.getByRole('button', { name, exact: true }).first().click();
}

async function login(page, base, correo, password = 'BikeGo123!') {
  await page.goto(base);
  await page.getByLabel('Correo electrónico', { exact: true }).fill(correo);
  await page.locator('input[autocomplete="current-password"], input[autocomplete="new-password"]').first().fill(password);
  await page.getByRole('button', { name: 'Vamos a rodar →', exact: true }).click();
  await visible(page.getByRole('button', { name: 'Explorar', exact: true }).first());
}

/** Elige la estación de partida: selector nativo en escritorio, buscador en móvil. */
async function elegirEstacion(page, id) {
  const selector = page.getByLabel('Estación', { exact: true });
  // Espera a que aparezca el selector de escritorio o el buscador móvil antes de decidir.
  await page.locator('select#estacion, .buscador').first().waitFor({ state: 'visible', timeout: 30000 });
  if (await selector.isVisible().catch(() => false)) return selector.selectOption(id);
  const estaciones = await (await page.request.get(new URL('/api/estaciones', page.url()).href)).json();
  const estacion = estaciones.find((e) => e.id === id);
  if (!estacion) throw new Error(`Estación ${id} no encontrada`);
  await page.locator('.buscador').click();
  await page.locator('.su-opcion').filter({ has: page.getByText(estacion.nombre, { exact: true }) }).first().click();
}

const filaBici = (page, id) => page.locator('.lista-bicis .tarjeta-bici').filter({ hasText: id });
const listaBicis = (page) => page.locator('.lista-bicis');

async function seleccionarBici(page, id) {
  await visible(filaBici(page, id));
  await filaBici(page, id).click();
  await visible(page.getByRole('button', { name: 'Alquilar esta bici', exact: true }));
}

/** Desde el mapa: selecciona la bici, confirma el alquiler y abre el escáner. */
async function abrirEscaner(page, id) {
  await seleccionarBici(page, id);
  await page.getByRole('button', { name: 'Alquilar esta bici', exact: true }).click();
  await page.getByRole('button', { name: 'Escanear QR para desbloquear', exact: true }).click();
  await visible(page.getByRole('tablist', { name: 'Forma de lectura' }));
}

async function desbloquearConId(page, id) {
  await page.getByRole('tab', { name: 'Ingresar ID', exact: true }).click();
  await page.getByLabel('ID impreso bajo el QR', { exact: true }).fill(id);
  await page.getByRole('button', { name: 'Desbloquear', exact: true }).click();
}

async function desbloquearConImagen(page, archivo) {
  await page.getByRole('tab', { name: 'Imagen', exact: true }).click();
  await page.locator('.escaner input[type="file"]').setInputFiles(archivo);
}

/** Espera la pantalla de viaje activo de la bicicleta indicada. */
const esperarViaje = (page, id) => visible(page.locator('.vh-bici').filter({ hasText: id }), 25000);

async function devolverEnEstacion(page, idEstacion) {
  await page.getByLabel('O elige la estación de devolución', { exact: true }).selectOption(idEstacion);
}

module.exports = { visible, ir, login, elegirEstacion, filaBici, listaBicis, seleccionarBici, abrirEscaner, desbloquearConId, desbloquearConImagen, esperarViaje, devolverEnEstacion };
