import { arquivos } from "@/lib/arquivos";

// Serve a pasta `backgrounds/` do bucket público (arquivos colocados direto no R2). Só essa pasta fica exposta.
const CACHE = "public, max-age=86400, s-maxage=86400";

export async function GET(_req: Request, ctx: RouteContext<"/api/arquivo/backgrounds/[...nome]">) {
  const { nome } = await ctx.params;
  try {
    const { bytes, tipo } = await arquivos.getObjetoPublico(`backgrounds/${nome.join("/")}`);
    return new Response(bytes, { headers: { "Content-Type": tipo, "Cache-Control": CACHE } });
  } catch {
    return new Response("Não encontrado", { status: 404 });
  }
}
