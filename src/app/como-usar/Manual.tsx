"use client";

import { useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from "react";
import { Apple, ArrowRight, Check, ChevronDown, ChevronLeft, ChevronRight, Lightbulb, Menu, MousePointerClick, Plus, RotateCcw, ShieldCheck, Smartphone, Sparkles, User, X } from "lucide-react";
import { DemoAcompanhar, DemoCeder, DemoConta, DemoFormas, DemoInscricao, DemoInstalarAndroid, DemoInstalarIphone, DemoPacote, DemoPix, DemoQuitar, ModoAuto, type DemoProps } from "./demos";

type Passo = { titulo: string; texto: string };
type Cap = { id: string; nav: string; titulo: string; resumo: string; passos: Passo[]; dica?: string; Demo: ComponentType<DemoProps> };

const CAPITULOS: Cap[] = [
  {
    id: "conta", nav: "Criar conta", titulo: "Crie sua conta em três etapas",
    resumo: "Você faz o cadastro uma vez só. Depois disso, entra com o Google ou com e-mail e senha.",
    Demo: DemoConta,
    passos: [
      { titulo: "Escolha como entrar", texto: "Use sua conta Google, que já traz nome, e-mail e foto, ou faça o cadastro manualmente. Os dois caminhos levam ao mesmo lugar." },
      { titulo: "Etapa 1: seus dados", texto: "Informe nome completo, e-mail, WhatsApp, data de nascimento, CPF e gênero. O WhatsApp é por onde a coordenação avisa sobre o ritual." },
      { titulo: "Etapa 2: onde você mora", texto: "Escolha estado e cidade. O endereço é opcional. Aqui você também pode contar sobre você, para a equipe cuidar melhor da sua experiência." },
      { titulo: "Etapa 3: foto e senha", texto: "Coloque uma foto se quiser, crie uma senha com pelo menos 8 caracteres, aceite os termos e toque em Criar cadastro." },
      { titulo: "Pronto, você já está dentro", texto: "A conta nasce ativa e você entra direto no app. O que faltar no cadastro pode ser completado depois, em Minha conta." },
    ],
    dica: "Se esquecer algum dado, o app mostra o aviso “Complete seu cadastro” em Minha conta, dizendo exatamente o que falta.",
  },
  {
    id: "inscricao", nav: "Inscrição", titulo: "Inscreva-se em um ritual",
    resumo: "Cada ritual tem sua página, com data, local e vagas. A inscrição leva poucos segundos.",
    Demo: DemoInscricao,
    passos: [
      { titulo: "Abra a página do ritual", texto: "Na agenda, toque no ritual que quer fazer. O botão verde Participar do Ritual fica na própria página." },
      { titulo: "Confirme sua participação", texto: "Uma janela mostra data, horário e vagas. Se você ainda não entrou, ela pede para entrar ou criar o cadastro. Toque em Confirmar participação. Use a chave da janela para ver o que acontece quando as vagas acabam." },
      { titulo: "Presença confirmada", texto: "O selo verde mostra que a vaga é sua. Sem vagas, você entra na lista de espera, vê sua posição e é confirmado automaticamente se alguém sair." },
    ],
    dica: "Alguns rituais têm entrada gratuita. Neles o botão diz “Garantir minha vaga (grátis)” e não há contribuição.",
  },
  {
    id: "contribuicao", nav: "Contribuição", titulo: "Escolha como contribuir",
    resumo: "Logo depois de confirmar, o app pergunta como você quer registrar a contribuição do ritual. Toque em cada opção para ver o que ela faz.",
    Demo: DemoFormas,
    passos: [
      { titulo: "Usar um crédito", texto: "Gasta 1 crédito do seu pacote e pronto: sem Pix, sem comprovante. Só aparece para quem tem crédito disponível." },
      { titulo: "Bônus de aniversário", texto: "Uma participação especial por ano, válida em qualquer ritual do mês do seu aniversário." },
      { titulo: "Contribuir via Pix", texto: "Mostra o QR Code e o Pix copia e cola com o valor certo. Depois você anexa o comprovante." },
      { titulo: "Pagar em dinheiro", texto: "Sua vaga fica reservada e você contribui no dia do ritual, pessoalmente." },
      { titulo: "Já fiz a contribuição", texto: "Para quem pagou antes por fora. Anexe o comprovante e a coordenação confere." },
    ],
    dica: "Você pode mudar de ideia: enquanto a contribuição não estiver confirmada, a opção pode ser refeita em Minha conta, na aba Participações.",
  },
  {
    id: "pix", nav: "Pix e comprovante", titulo: "Pague com Pix e anexe o comprovante",
    resumo: "O comprovante é o que permite à coordenação conferir o seu pagamento. Faça nesta ordem: pagar, anexar, confirmar.",
    Demo: DemoPix,
    passos: [
      { titulo: "Escolha Contribuir via Pix", texto: "É a opção recomendada para quem não tem crédito." },
      { titulo: "Copie o Pix", texto: "Escaneie o QR Code ou toque em Pix copiar e colar e cole no app do seu banco. O valor já vai preenchido." },
      { titulo: "Pague e volte para anexar", texto: "Depois de pagar, volte ao app e toque em Anexar comprovante do Pix. Sem o comprovante em mãos, dá para usar Informar sem comprovante e anexar depois." },
      { titulo: "Envie a imagem", texto: "Escolha uma foto, print ou PDF legível do comprovante e toque em Confirmar contribuição. O app otimiza a imagem sozinho." },
      { titulo: "Aguarde a conferência", texto: "A contribuição fica como Informada até a coordenação conferir. Depois muda para Contribuiu. Toque no botão da tela para simular." },
    ],
    dica: "Um comprovante bom mostra valor, data e o nome de quem recebeu. Prefira o print do app do banco.",
  },
  {
    id: "pacote", nav: "Pacotes", titulo: "Compre um pacote de créditos",
    resumo: "Um pacote guarda vários créditos de uma vez. Cada crédito paga uma participação, e eles não têm prazo de validade.",
    Demo: DemoPacote,
    passos: [
      { titulo: "Abra a aba Créditos", texto: "Em Minha conta, toque em Créditos. Lá ficam seu saldo, seus pacotes e o histórico. Toque em Comprar pacote." },
      { titulo: "Escolha o pacote", texto: "Cada cartão mostra quantos créditos vêm e o valor. O pacote com a etiqueta Destaque é o que o Instituto recomenda." },
      { titulo: "Pague e finalize", texto: "Toque em Pix copiar e colar e pague no app do seu banco. Depois toque no cartão para anexar o comprovante (opcional, mas ajuda a confirmar mais rápido) e finalize." },
      { titulo: "Aguarde a confirmação", texto: "O pacote fica como Para conferir e os créditos aparecem como aguardando pagamento. Eles ainda não podem ser usados." },
      { titulo: "Créditos liberados", texto: "Quando a coordenação confirma, o pacote vira Ativo e o saldo sobe. Cada ticket é um crédito pronto para usar." },
    ],
    dica: "Se você participou de algum ritual sem crédito, o app avisa em vermelho. Com saldo, dá para quitar tocando em Quitar com 1 crédito.",
  },
  {
    id: "quitar", nav: "Quitar com crédito", titulo: "Quite uma participação com seus créditos",
    resumo: "Foi a um ritual sem crédito e ainda não contribuiu? Se você tem saldo no pacote, dá para quitar essa pendência com um toque.",
    Demo: DemoQuitar,
    passos: [
      { titulo: "Encontre o aviso vermelho", texto: "Em Minha conta, na aba Créditos, o app lista os rituais em que você participou sem crédito. Com saldo disponível, cada um ganha o botão Quitar com 1 crédito." },
      { titulo: "Confirme o uso do crédito", texto: "O app pergunta se você quer usar 1 crédito para quitar aquela participação. Toque em Sim, quitar. Se mudou de ideia, toque em Cancelar." },
      { titulo: "Quite de uma vez", texto: "Foi um a menos. Se ainda restam pendências, o botão Quitar todos usa seus créditos em sequência, até onde o saldo der." },
      { titulo: "Tudo em dia", texto: "O aviso some, a participação deixa de ficar pendente e o saldo mostra o que sobrou. Cada participação quitada consome 1 crédito." },
    ],
    dica: "Sem créditos no saldo? Compre um pacote. Dependendo da configuração do Instituto, ele já quita as pendências sozinho quando for liberado.",
  },
  {
    id: "ceder", nav: "Ceder créditos", titulo: "Ceda créditos para outra pessoa",
    resumo: "Sobrou crédito e um amigo quer participar? Você pode passar créditos do seu pacote para ele, direto pelo app.",
    Demo: DemoCeder,
    passos: [
      { titulo: "Toque em Ceder créditos", texto: "O botão fica na aba Créditos, ao lado de Comprar pacote. Ele só aparece se você tem créditos que podem ser cedidos." },
      { titulo: "Diga quanto e para quem", texto: "Escolha o pacote e a quantidade. Você pode ceder até metade do seu saldo. Informe o e-mail exato da pessoa: ela precisa ter cadastro. Use + e − para testar a quantidade." },
      { titulo: "Confira o nome", texto: "O app mostra o nome da pessoa encontrada. Se for ela mesma, toque em Confirmar cessão. Se não for, volte e corrija o e-mail." },
      { titulo: "Cessão feita", texto: "Seu saldo diminui e a operação aparece no histórico. A pessoa já vê os créditos na conta dela." },
    ],
    dica: "A cessão não tem volta pelo app. Confira bem o nome antes de confirmar.",
  },
  {
    id: "acompanhar", nav: "Anexar comprovante", titulo: "Anexar comprovante",
    resumo: "Não deu para anexar na hora? Sem problema. Tudo o que está pendente fica em Minha conta.",
    Demo: DemoAcompanhar,
    passos: [
      { titulo: "Veja o status", texto: "Em Participações, cada inscrição mostra a situação da contribuição: pendente, informado, contribuiu, crédito ou bônus." },
      { titulo: "Anexe quando puder", texto: "Toque em Realizar contribuição (ou Informar comprovante) para voltar à etapa de envio e escolher a imagem." },
      { titulo: "Comprovante enviado", texto: "Pronto. A coordenação confere e o status é atualizado. O botão Ver comprovante fica disponível para você consultar." },
    ],
    dica: "Se precisar desistir, dá para cancelar pelo app até 4 horas antes do ritual, enquanto a contribuição não estiver confirmada.",
  },
];

const INSTALAR: Record<"iphone" | "android", Cap> = {
  iphone: {
    id: "instalar", nav: "Instalar", titulo: "Tenha o app na tela inicial",
    resumo: "Coloque o ícone do IVAS junto dos seus aplicativos. Ele abre direto na agenda, em tela cheia, sem baixar nada de loja. Escolha o seu celular:",
    Demo: DemoInstalarIphone,
    passos: [
      { titulo: "Abra o site no Safari", texto: "Entre em virtudes.net.br pelo Safari e toque em Compartilhar, o quadrado com a seta para cima, na barra de baixo. Em versões mais novas do iPhone, ele fica dentro do botão “…”." },
      { titulo: "Adicionar à Tela de Início", texto: "Na lista de opções, toque em Adicionar à Tela de Início. Se não aparecer, role a lista um pouco para baixo." },
      { titulo: "Confirme em Adicionar", texto: "O nome IVAS já vem preenchido. Se aparecer a opção Abrir como app, deixe ligada. Toque em Adicionar, no canto de cima." },
      { titulo: "Pronto: o ícone chegou", texto: "O ícone do IVAS aparece na tela inicial, junto dos outros aplicativos. Toque nele para abrir." },
      { titulo: "Abre como aplicativo", texto: "O IVAS abre em tela cheia, sem a barra do navegador, e você continua conectado à sua conta." },
    ],
    dica: "Use o Safari: é o caminho mais garantido no iPhone. Se você estiver em outro navegador, copie o endereço e abra no Safari.",
  },
  android: {
    id: "instalar", nav: "Instalar", titulo: "Tenha o app na tela inicial",
    resumo: "Coloque o ícone do IVAS junto dos seus aplicativos. Ele abre direto na agenda, em tela cheia, sem baixar nada de loja. Escolha o seu celular:",
    Demo: DemoInstalarAndroid,
    passos: [
      { titulo: "Abra o site no Chrome", texto: "Entre em virtudes.net.br pelo Chrome e toque nos três pontinhos, no canto de cima, à direita." },
      { titulo: "Toque em Instalar app", texto: "No menu, toque em Instalar app. Em alguns celulares a opção aparece como Adicionar à tela inicial." },
      { titulo: "Confirme em Instalar", texto: "Uma janela mostra o nome e o ícone do Instituto IVAS. Toque em Instalar." },
      { titulo: "Pronto: o ícone chegou", texto: "Em poucos segundos o ícone do IVAS aparece na tela inicial ou na lista de aplicativos. Toque nele para abrir." },
      { titulo: "Abre como aplicativo", texto: "O IVAS abre em tela cheia, sem a barra do navegador, e você continua conectado à sua conta." },
    ],
    dica: "Atalho: com a conta aberta no app, toque na sua foto no topo da página e em Instalar app. O celular pergunta se quer instalar, e é só confirmar.",
  },
};

type Sistema = "iphone" | "android";


const FAQ: { p: string; r: string }[] = [
  { p: "Posso cancelar minha inscrição?", r: "Sim, pelo app, até 4 horas antes do início e enquanto a coordenação não tiver confirmado sua contribuição. Fora desse prazo, fale com a coordenação." },
  { p: "E se as vagas acabarem?", r: "Você entra na lista de espera e vê sua posição. Se alguém desistir, você é confirmado automaticamente e recebe o aviso." },
  { p: "Os créditos têm validade?", r: "Não. Os créditos ficam na sua conta até serem usados. Cada crédito vale uma participação em um ritual." },
  { p: "Comprei um pacote e não consigo usar os créditos.", r: "Os créditos só são liberados depois que a coordenação confirma o pagamento. Até lá eles aparecem como aguardando pagamento. Anexar o comprovante acelera a conferência." },
  { p: "Para quem posso ceder créditos?", r: "Para qualquer pessoa que já tenha cadastro, usando o e-mail exato dela. O app mostra o nome para você conferir. O limite é metade do seu saldo atual." },
  { p: "Participei sem crédito. E agora?", r: "O app mostra um aviso em vermelho com os rituais em aberto. Quem tem saldo quita tocando em Quitar com 1 crédito. Quem não tem pode comprar um pacote." },
  { p: "Posso enviar PDF como comprovante?", r: "Pode. O app aceita foto, print e PDF legível, e converte e otimiza o arquivo antes de enviar." },
  { p: "Esqueci de anexar o comprovante.", r: "Entre em Minha conta, na aba Participações, e toque em Realizar contribuição ou Informar comprovante na inscrição correspondente." },
  { p: "Preciso baixar o app em alguma loja?", r: "Não. O IVAS vai para a tela inicial direto pelo navegador, sem App Store nem Google Play. O capítulo Tenha o app na tela inicial mostra como fazer no iPhone e no Android." },
  { p: "Como funciona o bônus de aniversário?", r: "É uma participação especial por ano, válida em qualquer ritual do mês do seu aniversário. Quando disponível, aparece em Minha conta e entre as formas de contribuir." },
];

/** Lê a posição de rolagem e diz qual aula está na tela. `dentro`: já passou do hero e ainda não chegou ao fim (a barra de baixo só aparece aí). */
function useCapituloAtivo(ids: string[]) {
  const [ativo, setAtivo] = useState(ids[0]);
  const [prog, setProg] = useState(0);
  const [dentro, setDentro] = useState(false);
  useEffect(() => {
    const secoes = ids.map((id) => document.getElementById(id)).filter((e): e is HTMLElement => !!e);
    const obs = new IntersectionObserver(
      (es) => { const v = es.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0]; if (v) setAtivo(v.target.id); },
      { rootMargin: "-30% 0px -55% 0px", threshold: [0, 0.2, 0.5] },
    );
    secoes.forEach((s) => obs.observe(s));
    let raf = 0;
    const aoRolar = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const max = document.documentElement.scrollHeight - innerHeight;
        setProg(max > 0 ? Math.min(1, scrollY / max) : 0);
        const miolo = document.querySelector(".man-miolo")?.getBoundingClientRect();
        setDentro(!!miolo && miolo.top < innerHeight * 0.55 && miolo.bottom > innerHeight * 0.45);
      });
    };
    aoRolar();
    addEventListener("scroll", aoRolar, { passive: true });
    return () => { obs.disconnect(); removeEventListener("scroll", aoRolar); cancelAnimationFrame(raf); };
  }, [ids]);
  return { ativo, prog, dentro };
}

/** Hero: o telefone conta sozinho a história da inscrição, em ciclo. */
function HeroTelefone() {
  const [passo, setPasso] = useState(0);
  const [ciclo, setCiclo] = useState(0);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { setPasso(2); return; }
    const t = setInterval(() => setCiclo((c) => c + 1), 2900);
    return () => clearInterval(t);
  }, []);
  useEffect(() => { if (ciclo) setPasso(ciclo % 3); }, [ciclo]);
  return (
    <ModoAuto value>
      <Telefone rotulo="Demonstração automática: inscrição em um ritual">
        <DemoInscricao passo={passo} ir={() => {}} />
      </Telefone>
    </ModoAuto>
  );
}

/**
 * `seguir`: em telas baixas (celular) o conteúdo do aparelho pode passar da altura; quando o anel dourado
 * muda de lugar, a tela simulada rola sozinha até ele, para o próximo toque estar sempre à vista.
 */
function Telefone({ children, rotulo, seguir = false }: { children: React.ReactNode; rotulo: string; seguir?: boolean }) {
  const telaRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const raiz = telaRef.current;
    if (!seguir || !raiz) return;
    let t = 0;
    const ajustar = () => {
      clearTimeout(t);
      t = window.setTimeout(() => {
        const alvo = raiz.querySelector<HTMLElement>(".u-toque.on");
        const rolagem = alvo?.closest<HTMLElement>(".u-modal, .u-tela");
        if (!alvo || !rolagem) return;
        const a = alvo.getBoundingClientRect(), r = rolagem.getBoundingClientRect();
        if (a.top >= r.top + 8 && a.bottom <= r.bottom - 16) return;
        const reduzir = matchMedia("(prefers-reduced-motion: reduce)").matches;
        rolagem.scrollBy({ top: a.top - r.top - Math.max(8, (r.height - a.height) / 2), behavior: reduzir ? "auto" : "smooth" });
      }, 420);
    };
    const mo = new MutationObserver(ajustar);
    mo.observe(raiz, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
    ajustar();
    return () => { mo.disconnect(); clearTimeout(t); };
  }, [seguir]);

  return (
    <div className="man-fone" role="group" aria-label={rotulo}>
      <div className="man-fone-tela" ref={telaRef}>
        <span className="man-fone-barra" aria-hidden />
        <span className="man-fone-ilha" aria-hidden />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="man-fone-logo" src="/icons/logo-ivas.png" alt="" width={65} height={26} aria-hidden />
        <span className="man-sim" aria-hidden>
          <span className="man-sim-txt"><b>Você</b><small>Sua conta</small></span>
          <span className="man-sim-av"><User size={12} strokeWidth={2.4} /></span>
        </span>
        {children}
        <span className="man-fone-selo" aria-hidden />
      </div>
    </div>
  );
}

/** Celular (< 1024 px): a lista de passos fica abaixo do aparelho; ao tocar num passo, o aparelho volta para a tela. */
const ehCelular = () => typeof window !== "undefined" && matchMedia("(max-width: 1023px)").matches;

function Capitulo({ cap, indice, passo, onPasso, concluida, onConcluir, extra }: { cap: Cap; indice: number; passo: number; onPasso: (n: number) => void; concluida: boolean; onConcluir: () => void; extra?: ReactNode }) {
  const total = cap.passos.length;
  const { Demo } = cap;
  const foneRef = useRef<HTMLDivElement>(null);
  const toque = useRef<{ x: number; y: number } | null>(null);
  const irPara = (n: number) => onPasso(Math.max(0, Math.min(total - 1, n)));
  const atual = cap.passos[passo];
  // Nas telas simuladas, o botão do último passo ("Concluir aula") chama ir(0): aqui isso encerra a aula em vez de reiniciar
  const irDemo = (n: number) => { if (n === 0 && passo === total - 1) onConcluir(); else irPara(n); };

  const escolherNaLista = (i: number) => {
    irPara(i);
    if (ehCelular()) foneRef.current?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  };

  // Deslizar o dedo para os lados sobre o celular troca de passo (o gesto vertical continua rolando a página)
  const inicio = (e: React.TouchEvent) => { const t = e.touches[0]; toque.current = { x: t.clientX, y: t.clientY }; };
  const fim = (e: React.TouchEvent) => {
    const i = toque.current; toque.current = null;
    if (!i) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - i.x, dy = t.clientY - i.y;
    if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.6) irPara(passo + (dx < 0 ? 1 : -1));
  };

  return (
    <section id={cap.id} className="man-cap" aria-labelledby={`${cap.id}-t`} data-aula={indice + 1}>
      <div className="man-cap-intro">
        <span className="man-cap-num" aria-hidden>{indice + 1}</span>
        <h2 id={`${cap.id}-t`}>{cap.titulo}</h2>
        <p className="man-cap-resumo">{cap.resumo}</p>
        {extra}
      </div>

      <div className="man-cap-fone" ref={foneRef}>
        {/* Só no celular: o passo atual fica logo acima do aparelho */}
        <div className="man-legenda" aria-live="polite">
          <p className="man-legenda-n">Passo {passo + 1} de {total}<span>{concluida ? " · aula concluída ✓" : passo === total - 1 ? " · toque em Concluir aula" : " · toque no círculo dourado"}</span></p>
          <p className="man-legenda-t" key={passo}>{atual.titulo}</p>
          <p className="man-legenda-d" key={`d${passo}`}>{atual.texto}</p>
        </div>
        <div onTouchStart={inicio} onTouchEnd={fim} className="man-fone-gesto">
          <Telefone rotulo={`Simulação interativa: ${cap.titulo}`} seguir>
            <Demo passo={passo} ir={irDemo} />
          </Telefone>
        </div>
        <div className="man-controles">
          <button type="button" className="man-ctrl" onClick={() => irPara(passo - 1)} disabled={passo === 0} aria-label="Passo anterior"><ChevronLeft size={18} /></button>
          <div className="man-pontos" aria-hidden>{cap.passos.map((_, i) => <i key={i} className={i === passo && !concluida ? "on" : i < passo || concluida ? "feito" : ""} />)}</div>
          {passo < total - 1
            ? <button type="button" className="man-ctrl forte" onClick={() => irPara(passo + 1)}>Próximo <ChevronRight size={17} /></button>
            : <button type="button" className={`man-ctrl forte ${concluida ? "" : "fim"}`} onClick={onConcluir}><Check size={16} /> Concluir aula</button>}
        </div>
        <p className="man-dica-toque"><b aria-hidden /> <span className="so-desktop">Toque no círculo dourado dentro do celular</span><span className="so-celular">Toque no círculo dourado ou deslize para os lados</span></p>
      </div>

      <div className="man-cap-lista">
        <ol className="man-passos" aria-label={`Passos: ${cap.titulo}`}>
          {cap.passos.map((p, i) => (
            <li key={p.titulo} className={`man-passo ${i === passo ? "ativo" : ""} ${i < passo ? "feito" : ""}`}>
              <button type="button" onClick={() => escolherNaLista(i)} aria-current={i === passo ? "step" : undefined}>
                <span className="man-passo-n" aria-hidden>{i < passo ? "✓" : i + 1}</span>
                <span style={{ minWidth: 0 }}>
                  <span className="man-passo-t">{p.titulo}</span>
                  <span className="man-passo-d"><span><span>{p.texto}</span></span></span>
                </span>
              </button>
            </li>
          ))}
        </ol>
        {cap.dica && <p className="man-dica"><Lightbulb size={16} aria-hidden /><span>{cap.dica}</span></p>}
      </div>
    </section>
  );
}

type ItemMenu = { id: string; num: string; titulo: string; sub: string; feito: boolean };

/** Folha com todas as aulas (celular): toque numa aula e a página vai direto até ela. */
/** Atalhos de conta: visitante entra ou cria conta; quem já está logado volta para Minha conta ou para a agenda. */
function AcoesConta({ logado, classe = "man-link-topo" }: { logado: boolean; classe?: string }) {
  return logado ? (
    <>
      <a href="/minha-conta" className={classe}>Minha conta</a>
      <a href="/eventos" className={`${classe} ouro`}>Agenda</a>
    </>
  ) : (
    <>
      <a href="/login" className={classe}>Entrar</a>
      <a href="/cadastro" className={`${classe} ouro`}>Criar conta</a>
    </>
  );
}

function MenuAulas({ itens, ativo, onEscolher, onFechar, logado }: { itens: ItemMenu[]; ativo: string; onEscolher: (id: string) => void; onFechar: () => void; logado: boolean }) {
  const raiz = useRef<HTMLDivElement>(null);
  const fechar = useRef(onFechar);
  fechar.current = onFechar;
  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null;
    const html = document.documentElement;
    const overflow = html.style.overflow;
    html.style.overflow = "hidden";
    raiz.current?.querySelector<HTMLElement>('[aria-current="true"], button')?.focus();
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") { fechar.current(); return; }
      if (e.key !== "Tab" || !raiz.current) return;
      const foco = [...raiz.current.querySelectorAll<HTMLElement>("button, a[href]")];
      if (!foco.length) return;
      const [primeiro, ultimo] = [foco[0], foco[foco.length - 1]];
      if (e.shiftKey && document.activeElement === primeiro) { e.preventDefault(); ultimo.focus(); }
      else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primeiro.focus(); }
    };
    addEventListener("keydown", tecla);
    return () => { removeEventListener("keydown", tecla); html.style.overflow = overflow; anterior?.focus?.(); };
  }, []);

  return (
    <div className="man-folha-fundo" onClick={onFechar}>
      <div ref={raiz} className="man-folha" role="dialog" aria-modal="true" aria-labelledby="man-folha-t" onClick={(e) => e.stopPropagation()}>
        <div className="man-folha-topo">
          <h2 id="man-folha-t">Todas as aulas</h2>
          <button type="button" className="man-folha-x" onClick={onFechar} aria-label="Fechar menu de aulas"><X size={20} /></button>
        </div>
        <ol className="man-folha-lista">
          {itens.map((it) => (
            <li key={it.id}>
              <button type="button" onClick={() => onEscolher(it.id)} aria-current={ativo === it.id ? "true" : undefined}>
                <span className="man-folha-n" aria-hidden>{it.feito ? <Check size={16} strokeWidth={3} /> : it.num}</span>
                <span className="man-folha-t"><b>{it.titulo}</b><small>{it.sub}</small></span>
                <ChevronRight size={18} aria-hidden />
              </button>
            </li>
          ))}
        </ol>
        <div className="man-folha-rodape">
          <AcoesConta logado={logado} />
        </div>
      </div>
    </div>
  );
}

/** `menuConta`: o mesmo menu com avatar e "Minha conta" do cabeçalho público (só quando há sessão). */
const TEMPO_INTRO = 10000;

/** Tela cheia entre uma aula e outra: fundo desfocado, título em destaque e o botão "Ver aula". Fecha sozinha em 4 s. */
function IntroAula({ num, total, titulo, resumo, onFechar }: { num: number; total: number; titulo: string; resumo: string; onFechar: () => void }) {
  const botao = useRef<HTMLButtonElement>(null);
  const fechar = useRef(onFechar);
  fechar.current = onFechar;

  useEffect(() => {
    const antes = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    botao.current?.focus();
    const t = setTimeout(() => fechar.current(), TEMPO_INTRO);
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") fechar.current();
      if (e.key === "Tab") { e.preventDefault(); botao.current?.focus(); }
    };
    document.addEventListener("keydown", tecla);
    return () => { clearTimeout(t); document.removeEventListener("keydown", tecla); document.documentElement.style.overflow = antes; };
  }, []);

  return (
    <div className="man-intro" role="dialog" aria-modal="true" aria-label={`Aula ${num}: ${titulo}`}>
      <div className="man-intro-miolo">
        <p className="man-intro-n">Aula {num} de {total}</p>
        <h2 className="man-intro-t">{titulo}</h2>
        <p className="man-intro-r">{resumo}</p>
        <button ref={botao} type="button" className="man-btn ouro man-intro-btn" onClick={onFechar}>Ver aula <ArrowRight size={17} /></button>
      </div>
      <span className="man-intro-tempo" style={{ animationDuration: `${TEMPO_INTRO}ms` }} aria-hidden />
    </div>
  );
}

export function Manual({ logado = false, menuConta = null }: { logado?: boolean; menuConta?: ReactNode }) {
  // Quem já está logado não precisa da aula de criar conta: a primeira aula passa a ser a inscrição
  const capitulos = useMemo(() => (logado ? CAPITULOS.filter((c) => c.id !== "conta") : CAPITULOS), [logado]);
  const aulas = useMemo(() => [...capitulos.map((c) => c.id), "instalar"], [capitulos]);
  const ids = useMemo(() => [...aulas, "duvidas"], [aulas]);
  const { ativo, prog, dentro } = useCapituloAtivo(ids);
  const navRef = useRef<HTMLDivElement>(null);
  const [passos, setPassos] = useState<Record<string, number>>({});
  const [feitas, setFeitas] = useState<Record<string, boolean>>({});
  const [sistema, setSistema] = useState<Sistema>("iphone");
  const [menuAberto, setMenuAberto] = useState(false);
  const [intro, setIntro] = useState<string | null>(null);

  useEffect(() => { if (/android/i.test(navigator.userAgent)) setSistema("android"); }, []);

  const capDe = (id: string): Cap => (id === "instalar" ? INSTALAR[sistema] : CAPITULOS.find((c) => c.id === id)!);
  const passoDe = (id: string) => passos[id] ?? 0;
  const definir = (id: string, n: number) => setPassos((p) => ({ ...p, [id]: n }));
  const movimento = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth") as ScrollBehavior;

  /** Vai direto a uma aula (e a um passo dela), deixando o aparelho no topo da tela. */
  const irParaAula = (id: string, passo?: number, comIntro = false) => {
    if (passo !== undefined) definir(id, passo);
    if (comIntro) setIntro(id);
    document.getElementById(id)?.scrollIntoView({ behavior: comIntro ? "auto" : movimento(), block: "start" });
    history.replaceState(null, "", `#${id}`);
  };

  /** Fecha a aula: marca como concluída e, depois de um instante para ver isso, segue para a próxima (ou para as dúvidas). */
  const concluir = (id: string) => {
    setFeitas((f) => ({ ...f, [id]: true }));
    const i = aulas.indexOf(id);
    setTimeout(() => {
      if (i < aulas.length - 1) irParaAula(aulas[i + 1], 0, true);
      else { document.getElementById("duvidas")?.scrollIntoView({ behavior: movimento(), block: "start" }); history.replaceState(null, "", "#duvidas"); }
    }, 700);
  };

  const idx = aulas.indexOf(ativo);
  const emAula = idx >= 0 && dentro;
  const capAtivo = emAula ? capDe(ativo) : null;
  const passoAtivo = emAula ? passoDe(ativo) : 0;
  const totalAtivo = capAtivo?.passos.length ?? 0;
  const ultimaAula = idx === aulas.length - 1;

  const voltar = () => {
    if (!emAula) return;
    if (passoAtivo > 0) definir(ativo, passoAtivo - 1);
    else if (idx > 0) { const ant = aulas[idx - 1]; irParaAula(ant, capDe(ant).passos.length - 1, true); }
  };
  const avancar = () => {
    if (!emAula) return;
    if (passoAtivo < totalAtivo - 1) definir(ativo, passoAtivo + 1);
    else concluir(ativo);
  };

  const escolherNoMenu = (id: string) => {
    setMenuAberto(false);
    setTimeout(() => {
      if (id === "duvidas") { document.getElementById("duvidas")?.scrollIntoView({ behavior: movimento(), block: "start" }); history.replaceState(null, "", "#duvidas"); }
      else irParaAula(id);
    }, 60);
  };

  const itensMenu: ItemMenu[] = [
    ...aulas.map((id, i) => {
      const c = capDe(id), p = passoDe(id);
      return { id, num: String(i + 1), titulo: c.titulo, sub: feitas[id] ? "Concluída" : p > 0 ? `Passo ${p + 1} de ${c.passos.length}` : `${c.passos.length} passos`, feito: !!feitas[id] };
    }),
    { id: "duvidas", num: "?", titulo: "Dúvidas comuns", sub: `${FAQ.length} perguntas`, feito: false },
  ];

  // A pílula do capítulo atual desliza para o centro da barra (só na horizontal, sem mexer na rolagem da página)
  useEffect(() => {
    const lista = navRef.current;
    const item = lista?.querySelector<HTMLElement>(`[data-id="${ativo}"]`);
    if (!lista || !item) return;
    const alvo = item.offsetLeft - (lista.clientWidth - item.offsetWidth) / 2;
    lista.scrollTo({ left: Math.max(0, alvo), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [ativo]);

  const rotuloMenu = emAula ? `Aula ${idx + 1} de ${aulas.length}${feitas[ativo] ? " · concluída ✓" : ""}` : ativo === "duvidas" && dentro ? "Dúvidas" : "Aulas";
  const tituloMenu = emAula ? capAtivo!.titulo : ativo === "duvidas" && dentro ? "Dúvidas comuns" : "Todas as aulas";

  return (
    <div className="man">
      <header className="man-topo">
        <div className="man-topo-linha">
          <a href="/" className="man-marca">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/icon-192.png" alt="" width={28} height={28} />
            <span>Instituto IVAS<small>Manual do participante</small></span>
          </a>
          <div className="man-topo-acoes">
            {logado && menuConta ? menuConta : <AcoesConta logado={logado} />}
          </div>
        </div>
      </header>
      {/* Só a barra de capítulos acompanha a rolagem: no celular, sobra mais tela para o aparelho */}
      <div className="man-fixo">
        <div className="man-menu-linha">
          {/* Símbolo do IVAS: leva para Minha conta quando há sessão e para a Home quando não há */}
          <a href={logado ? "/minha-conta" : "/"} className="man-menu-logo" aria-label={logado ? "Ir para Minha conta" : "Ir para a página inicial"}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/icon-192.png" alt="" width={36} height={36} />
          </a>
          <button type="button" className="man-menu-btn" onClick={() => setMenuAberto(true)} aria-haspopup="dialog" aria-expanded={menuAberto}>
            <span className="man-menu-txt"><small>{rotuloMenu}</small><b>{tituloMenu}</b></span>
            <Menu size={22} aria-hidden />
          </button>
        </div>
        <nav className="man-nav" aria-label="Capítulos do manual">
          <div className="man-nav-lista" ref={navRef}>
            {capitulos.map((c) => <a key={c.id} href={`#${c.id}`} aria-current={ativo === c.id} data-id={c.id} className={feitas[c.id] ? "feito" : undefined}>{c.nav}</a>)}
            <a href="#instalar" aria-current={ativo === "instalar"} data-id="instalar" className={feitas.instalar ? "feito" : undefined}>Instalar</a>
            <a href="#duvidas" aria-current={ativo === "duvidas"} data-id="duvidas">Dúvidas</a>
          </div>
        </nav>
        <div className="man-progresso" aria-hidden><span style={{ ["--p" as string]: prog }} /></div>
      </div>

      <section className="man-hero" aria-labelledby="man-h1">
        <div className="man-hero-raios" aria-hidden />
        <div className="man-hero-grade">
          <div>
            <h1 id="man-h1">Do cadastro ao ritual, sem dúvidas.</h1>
            <p className="man-hero-sub">{logado ? "Aprenda a se inscrever, contribuir, comprar pacotes e ceder créditos." : "Aprenda a criar sua conta, se inscrever, contribuir, comprar pacotes e ceder créditos."} Cada passo abaixo é uma simulação: toque, teste e veja como funciona no app.</p>
            <div className="man-hero-cta">
              <a href={logado ? "#inscricao" : "#conta"} className="man-btn ouro">{logado ? "Começar o passo a passo" : "Começar pelo cadastro"} <ArrowRight size={17} /></a>
              <a href="#pacote" className="man-btn vazado">Ir para os pacotes</a>
            </div>
            <div className="man-hero-pontos">
              <span><Sparkles size={15} /> Interativo, no seu ritmo</span>
              <span><Smartphone size={15} /> Feito para o celular</span>
              <span><ShieldCheck size={15} /> Nada é enviado</span>
            </div>
          </div>
          <div className="man-hero-fone">
            <HeroTelefone />
            <p className="man-hero-legenda">Assim é a inscrição em um ritual</p>
          </div>
        </div>
      </section>

      <div className="man-miolo">
        {capitulos.map((c, i) => <Capitulo key={c.id} cap={c} indice={i} passo={passoDe(c.id)} onPasso={(n) => definir(c.id, n)} concluida={!!feitas[c.id]} onConcluir={() => concluir(c.id)} />)}
        <Capitulo
          key={sistema}
          cap={INSTALAR[sistema]}
          indice={capitulos.length}
          passo={passoDe("instalar")}
          onPasso={(n) => definir("instalar", n)}
          concluida={!!feitas.instalar}
          onConcluir={() => concluir("instalar")}
          extra={
            <div className="man-sistema" role="group" aria-label="Escolha o seu celular">
              <button type="button" aria-pressed={sistema === "iphone"} onClick={() => setSistema("iphone")}><Apple size={16} aria-hidden /> iPhone</button>
              <button type="button" aria-pressed={sistema === "android"} onClick={() => setSistema("android")}><Smartphone size={16} aria-hidden /> Android</button>
            </div>
          }
        />

        <section id="duvidas" className="man-duvidas" aria-labelledby="duvidas-t">
          <div>
            <h2 id="duvidas-t">Dúvidas comuns</h2>
            <p className="man-cap-resumo">Respostas rápidas para o que mais perguntam. Se não achou a sua, fale com a coordenação pelo WhatsApp do Instituto.</p>
          </div>
          <div className="man-faq">
            {FAQ.map((f) => (
              <details key={f.p}>
                <summary>{f.p}<Plus size={20} aria-hidden /></summary>
                <p>{f.r}</p>
              </details>
            ))}
          </div>
        </section>
      </div>

      <section className="man-final">
        <h2>Pronto para o seu próximo ritual?</h2>
        <p>{logado ? "Escolha um ritual na agenda e siga os passos que você acabou de ver. Seus créditos e participações ficam em Minha conta." : "Crie sua conta, escolha um ritual na agenda e siga os passos que você acabou de ver."}</p>
        <div className="man-hero-cta">
          {logado ? (
            <>
              <a href="/eventos" className="man-btn ouro"><MousePointerClick size={17} /> Ver a agenda de rituais</a>
              <a href="/minha-conta" className="man-btn vazado">Ir para Minha conta</a>
            </>
          ) : (
            <>
              <a href="/cadastro" className="man-btn ouro"><MousePointerClick size={17} /> Criar minha conta</a>
              <a href="/eventos" className="man-btn vazado">Ver a agenda</a>
            </>
          )}
        </div>
      </section>
      <footer className="man-rodape">Este manual é uma simulação ilustrativa. Nomes, valores e dados são exemplos e nada é enviado ao servidor.</footer>

      {/* Celular: os botões da aula ficam sempre no rodapé da tela, e Próximo continua para a aula seguinte */}
      <div className={`man-barra ${emAula ? "on" : ""}`} role="group" aria-label="Navegar pela aula" inert={!emAula}>
        <button type="button" className="man-barra-btn" onClick={voltar} disabled={idx === 0 && passoAtivo === 0}>
          <ChevronLeft size={20} aria-hidden /> Voltar
        </button>
        <div className="man-barra-meio" aria-hidden>
          <small>Passo {passoAtivo + 1} de {totalAtivo || 1}</small>
          <div className="man-pontos">{Array.from({ length: totalAtivo }, (_, i) => <i key={i} className={i === passoAtivo && !feitas[ativo] ? "on" : i < passoAtivo || feitas[ativo] ? "feito" : ""} />)}</div>
        </div>
        <button type="button" className={`man-barra-btn forte ${passoAtivo === totalAtivo - 1 && !feitas[ativo] ? "fim" : ""}`} onClick={avancar}>
          {passoAtivo < totalAtivo - 1 ? <>Próximo <ChevronRight size={20} aria-hidden /></> : <><Check size={20} aria-hidden /> Concluir aula</>}
        </button>
      </div>

      {intro && (
        <IntroAula num={aulas.indexOf(intro) + 1} total={aulas.length} titulo={capDe(intro).titulo} resumo={capDe(intro).resumo} onFechar={() => setIntro(null)} />
      )}
      {menuAberto && <MenuAulas itens={itensMenu} ativo={ativo} onEscolher={escolherNoMenu} onFechar={() => setMenuAberto(false)} logado={logado} />}
    </div>
  );
}
