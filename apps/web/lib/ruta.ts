/**
 * Segmentos de ruta dinámicos.
 *
 * Esta versión de Next entrega los parámetros de ruta **percent-encoded**:
 * `/temas/actos%20propios` llega como `"actos%20propios"`, no como
 * `"actos propios"`. Con un id (`case_000001`, `BOE-A-2000-323`) no se nota,
 * pero cualquier tema o cliente con espacios o acentos no encontraba su
 * ficha y la página redirigía.
 *
 * `candidatosParam` devuelve las formas posibles —tal cual llega y
 * descifrada— para que la página pruebe ambas y el enlace salga siempre con
 * el texto real. Si el valor ya venía descifrado y contiene un `%` literal
 * (p. ej. «100% legal»), `decodeURIComponent` falla y se conserva el original.
 */
export function candidatosParam(valor: string): string[] {
  const candidatos = [valor];
  if (!valor.includes("%")) return candidatos;
  try {
    const descifrado = decodeURIComponent(valor);
    if (descifrado !== valor) candidatos.push(descifrado);
  } catch {
    /* no es percent-encoding: se queda como llegó */
  }
  return candidatos;
}

/** La forma descifrada del segmento (o el original si no había nada que descifrar). */
export function descifrarParam(valor: string): string {
  const candidatos = candidatosParam(valor);
  return candidatos[candidatos.length - 1] ?? valor;
}
