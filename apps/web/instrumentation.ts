export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  // Ojo: este archivo corre en otra instancia de módulo que el bundle de las
  // páginas, así que ni el histórico de rendimiento ni el calentamiento del
  // índice de búsqueda se hacen aquí (van en el layout raíz, ver
  // apps/web/lib/timings.ts y apps/web/lib/dataset-busqueda.ts).
}
