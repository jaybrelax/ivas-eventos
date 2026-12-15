import type { Metadata } from "next";
import { getUsuario } from "@/lib/auth";
import { Manual } from "./Manual";
import "./manual.css";

export const metadata: Metadata = {
  title: "Como usar o app — Instituto IVAS",
  description: "Manual interativo do participante: criar conta, se inscrever em um ritual, contribuir, comprar e ceder pacotes e anexar comprovante.",
};

// O conteúdo do manual é só exemplo: não lê nem grava dados no banco. A única consulta é a da sessão,
// para trocar Entrar/Criar conta por Minha conta/Agenda quando a pessoa já está logada.
export default async function ComoUsar() {
  const usuario = await getUsuario();
  return <Manual logado={!!usuario} />;
}
