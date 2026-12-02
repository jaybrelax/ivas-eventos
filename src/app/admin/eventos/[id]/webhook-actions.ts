"use server";

import { revalidatePath } from "next/cache";
import { exigir } from "@/lib/auth";
import { PODE } from "@/lib/config";
import { getEvento } from "@/lib/data";
import { dispararWebhooksAtivos } from "@/lib/webhooks";

export async function enviarListaParticipantesWebhook(eventoId: string): Promise<{ ok?: string; erro?: string }> {
  await exigir(PODE.editarEventos);
  const evento = await getEvento(eventoId);
  if (!evento) return { erro: "Evento não encontrado." };
  try {
    const resultados = await dispararWebhooksAtivos("lista_participantes", undefined, { eventoId });
    if (!resultados.length) return { erro: "Nenhum webhook ativo para envio da lista." };
    const falhas = resultados.filter((r) => !r.ok).length;
    revalidatePath(`/admin/eventos/${eventoId}`);
    return falhas ? { erro: `${falhas} de ${resultados.length} webhook(s) falharam. Consulte Configurações > Webhooks para reenviar.` } : { ok: "Lista enviada ao fluxo externo." };
  } catch (e) {
    console.error("Envio manual da lista por webhook:", e instanceof Error ? e.message : e);
    return { erro: "Não foi possível acionar o webhook da lista." };
  }
}
