import type { Metadata } from "next";
import { getUsuario } from "@/lib/auth";
import { sair } from "@/app/login/actions";
import { MenuUsuario } from "@/components/publico/MenuUsuario";
import { Manual } from "./Manual";
import "./manual.css";

export const metadata: Metadata = {
  title: "Como usar o app — Instituto IVAS",
  description: "Manual interativo do participante: criar conta, se inscrever em um ritual, contribuir, comprar e ceder pacotes e anexar comprovante.",
  openGraph: {
    title: "Manual de como usar o app do IVAS",
    description: "Passo a passo para criar conta, participar dos rituais, contribuir e usar seus créditos.",
    type: "website",
    images: [{ url: "/icons/og-image-manual.png", width: 1200, height: 630, alt: "Manual de como usar o app do IVAS" }],
  },
  twitter: { card: "summary_large_image", title: "Manual de como usar o app do IVAS", images: ["/icons/og-image-manual.png"] },
};

const GUARNICAO_URL = (process.env.GUARNICAO_URL ?? "https://guarnicao.virtudes.net.br").replace(/\/+$/, "");

// O conteúdo do manual é só exemplo: não lê nem grava dados no banco. A única consulta é a da sessão,
// para trocar Entrar/Criar conta por Minha conta/Agenda quando a pessoa já está logada.
export default async function ComoUsar() {
  const usuario = await getUsuario();
  // Logado: o mesmo menu (avatar + "Minha conta") do cabeçalho das demais páginas públicas.
  const menuConta = usuario ? (
    <MenuUsuario
      nome={usuario.nome}
      foto={usuario.foto}
      sair={sair}
      guarnicaoUrl={usuario.funcaoRitual === "guardiao" || usuario.perfil === "coordenador" ? `${GUARNICAO_URL}/guarnicao` : null}
      admin={usuario.perfil === "admin" || usuario.perfil === "coordenador"}
    />
  ) : null;
  return <Manual logado={!!usuario} menuConta={menuConta} />;
}
