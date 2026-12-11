export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { warmSearchIndex } = await import("./lib/dataset");
  warmSearchIndex();
  // Ojo: este archivo corre en otra instancia de módulo que el bundle de las
  // páginas, así que el histórico de rendimiento NO se carga aquí (se carga en
  // el layout raíz, ver apps/web/lib/timings.ts).
}
