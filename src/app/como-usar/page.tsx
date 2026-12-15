import type { Metadata } from "next";
import { Manual } from "./Manual";
import "./manual.css";

export const metadata: Metadata = {
  title: "Como usar o app — Instituto IVAS",
  description: "Manual interativo do participante: criar conta, se inscrever em um ritual, contribuir, comprar e ceder pacotes e anexar comprovante.",
};

// Página 100% estática e de exemplo: não lê nem grava nada no banco.
export default function ComoUsar() {
  return <Manual />;
}
