import type { Metadata, Viewport } from "next";
import { BloqueiosMobile } from "@/components/BloqueiosMobile";
import { VIEWPORT_SEM_ZOOM } from "@/lib/viewport";
import "@fontsource-variable/inter";
import "./globals.css";
// Temas além do Ametista (padrão, em globals.css): camada gerada primeiro, ajustes à mão depois
import "./temas/floresta.gerado.css";
import "./temas/floresta.css";
import { SITE_URL } from "@/lib/site";
import { RegistrarSW } from "@/components/RegistrarSW";
import { Toaster } from "@/components/Toaster";
import { AplicarTema } from "@/components/AplicarTema";
import { getInstituto } from "@/lib/data";
import { resolverTema } from "@/lib/temas";

export const metadata: Metadata = {
  // Base dos links e imagens de compartilhamento (og:image, og:url)
  metadataBase: new URL(SITE_URL),
  title: "Rituais IVAS",
  description: "Gestão de eventos e rituais do Instituto IVAS",
  applicationName: "Instituto IVAS",
  // iPhone: ao adicionar à tela de início, abre como app (sem a barra do Safari)
  appleWebApp: { capable: true, title: "IVAS", statusBarStyle: "default" },
};

// Barra do topo (navegador e app instalado) sempre escura, igual ao manifesto
export const viewport: Viewport = { themeColor: "#111523", ...VIEWPORT_SEM_ZOOM };

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Cada área (painel e público) tem o seu tema; o script abaixo escolhe pela rota antes da primeira pintura.
  // Cadastro (/cadastro e /cadastro/...): sempre Ametista no modo claro.
  const instituto = await getInstituto();
  const temaAdmin = resolverTema(instituto.tema_admin).id;
  const temaPublico = resolverTema(instituto.tema_publico).id;
  return (
    <html lang="pt-BR" className="h-full antialiased" data-tema-admin={temaAdmin} data-tema-publico={temaPublico} suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@500;600;700;800&family=Bricolage+Grotesque:wght@500;600;700;800&family=Sora:wght@500;600;700&family=Lora:wght@500;600;700&display=swap" rel="stylesheet" />
        {/* Menu lateral do painel fino se foi escolhido ou, sem escolha, em tablet (< 1024 px); antes da pintura, no layout raiz (que não re-renderiza no cliente) */}
        <script dangerouslySetInnerHTML={{ __html: `try{var c=localStorage.getItem("menu-colapsado");if(c==="1"||(c===null&&innerWidth<1024))document.documentElement.dataset.menu="colapsado";var t=localStorage.getItem("ivas-tema-eventos")||"sistema";var p=location.pathname;var g=p.startsWith("/guarnicao")||p==="/cadastro-guarnicao"||p==="/aguardando-aprovacao";var k=p==="/cadastro"||p.startsWith("/cadastro/");var d=!k&&(t==="escuro"||(t==="sistema"&&matchMedia("(prefers-color-scheme: dark)").matches));if(!g)document.documentElement.dataset.temaIvas=d?"escuro":"claro";document.documentElement.dataset.temaPreferencia=t}catch(e){}try{var h=document.documentElement;var q=location.pathname;h.dataset.tema=q==="/cadastro"||q.startsWith("/cadastro/")?"ametista":q.startsWith("/admin")?h.dataset.temaAdmin:h.dataset.temaPublico}catch(e){}` }} />
      </head>
      <body className="min-h-full font-sans">
        {children}
        <AplicarTema />
        <RegistrarSW />
        <Toaster />
        <BloqueiosMobile />
      </body>
    </html>
  );
}
