import { NextResponse } from "next/server";
import { canViewCase, defaultOrgId, getActor } from "@/lib/auth";
import { getEscritoTexto } from "@/lib/dataset";
import { authorizationGrants } from "@/lib/grants";
import { crearDocx, parrafosDeTexto } from "@pipeline/docx";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TIPOS = ["RECURSO_CASACION", "ALEGACIONES", "OPOSICION"];

/**
 * Descarga del borrador como `.docx` editable en Word.
 * Sin dependencias: el empaquetado lo hace `pipeline/lib/docx.ts`.
 */
export async function GET(request: Request): Promise<Response> {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  const url = new URL(request.url);
  const caseId = url.searchParams.get("case") ?? "";
  if (!/^case_\d{6}$/.test(caseId)) {
    return NextResponse.json({ error: "Caso no válido" }, { status: 400 });
  }
  const orgId = await defaultOrgId();
  const grants = await authorizationGrants();
  if (!canViewCase(actor, caseId, orgId, grants)) {
    return NextResponse.json({ error: "Sin permiso sobre este caso" }, { status: 403 });
  }

  const tipoBruto = (url.searchParams.get("tipo") ?? "RECURSO_CASACION").toUpperCase();
  const tipo = TIPOS.includes(tipoBruto) ? tipoBruto : "RECURSO_CASACION";
  const texto = await getEscritoTexto(caseId, tipo);
  if (!texto) {
    return NextResponse.json({ error: "Sin borrador de ese tipo para este caso" }, { status: 404 });
  }

  const lineas = parrafosDeTexto(texto);
  const docx = crearDocx({ titulo: lineas[0], parrafos: lineas.slice(1) });

  return new NextResponse(new Uint8Array(docx), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${caseId}_${tipo.toLowerCase()}.docx"`,
      "Content-Length": String(docx.length),
      "Cache-Control": "no-store",
    },
  });
}
