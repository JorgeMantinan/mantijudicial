import { NextResponse } from "next/server";
import { canViewCase, defaultOrgId, getActor } from "@/lib/auth";
import { getCase, getComparisons } from "@/lib/dataset";
import { authorizationGrants } from "@/lib/grants";
import { parrafosDeComparacion } from "@/lib/comparacion-docx";
import { crearDocx } from "@pipeline/docx";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Descarga del informe comparativo de dos casos como `.docx`.
 * Mismas reglas que el resto de exportaciones: sesión, y permiso de VISUALIZACIÓN
 * sobre LOS DOS casos (comparar no puede servir para mirar un caso ajeno).
 */
export async function GET(request: Request): Promise<Response> {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  const url = new URL(request.url);
  const base = url.searchParams.get("a") ?? "";
  const otro = url.searchParams.get("b") ?? "";
  if (!/^case_\d{6}$/.test(base) || !/^case_\d{6}$/.test(otro) || base === otro) {
    return NextResponse.json({ error: "Casos no válidos" }, { status: 400 });
  }

  const orgId = await defaultOrgId();
  const grants = await authorizationGrants();
  if (!canViewCase(actor, base, orgId, grants) || !canViewCase(actor, otro, orgId, grants)) {
    return NextResponse.json({ error: "Sin permiso sobre uno de los casos" }, { status: 403 });
  }

  const [detalleBase, detalleOtro, comparaciones] = await Promise.all([
    getCase(base),
    getCase(otro),
    getComparisons(base),
  ]);
  if (!detalleBase || !detalleOtro) {
    return NextResponse.json({ error: "Caso no encontrado" }, { status: 404 });
  }
  const comparacion = comparaciones.find((item) => item.otro_caso === otro);
  if (!comparacion?.report) {
    return NextResponse.json({ error: "Todavía no hay comparación entre estos dos casos" }, { status: 404 });
  }

  const lineas = parrafosDeComparacion(
    { id: base, headline: detalleBase.headline },
    { id: otro, headline: detalleOtro.headline },
    comparacion.report,
    comparacion.generated_at ? new Date(comparacion.generated_at).toLocaleString("es-ES") : null,
  );
  const docx = crearDocx({
    titulo: "Informe comparativo",
    subtitulo: `${detalleBase.headline} vs ${detalleOtro.headline}`,
    parrafos: lineas,
  });

  return new NextResponse(new Uint8Array(docx), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="comparacion_${base}_${otro}.docx"`,
      "Content-Length": String(docx.length),
      "Cache-Control": "no-store",
    },
  });
}
