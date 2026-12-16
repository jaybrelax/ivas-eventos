"use client";

import { createContext, Fragment, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowRight, BookOpen, CalendarCheck, CalendarDays, Check, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Clock3, Copy, Download, EllipsisVertical, Gift, Glasses, Hourglass, House, IdCard, Info, RotateCw, Share, Smartphone, SquarePlus, Star,
  ImagePlus, Lock, LockKeyhole, Mail, MapPin, MessageCircle, Minus, Package, Plus, QrCode, Receipt, Send, ShoppingBag, Ticket, UserRound, X,
} from "lucide-react";

/** Valores e nomes abaixo são só de exemplo: nenhuma tela deste manual conversa com o servidor. */

export type DemoProps = { passo: number; ir: (n: number) => void; aoTocar?: () => void };

/** No hero a demonstração roda sozinha: os botões mostram o anel, mas não respondem ao toque. */
const AutoCtx = createContext(false);
export const ModoAuto = AutoCtx.Provider;

/** Ação "simulada" (ex.: a coordenação confirmar): o botão aparece no card de informações do passo, fora do layout do celular. */
export type AcaoSimulada = { rotulo: string; executar: () => void };
export const SimulaCtx = createContext<(a: AcaoSimulada | null) => void>(() => {});
function useAcaoSimulada(rotulo: string | null, executar: () => void) {
  const publicar = useContext(SimulaCtx);
  const ref = useRef(executar);
  ref.current = executar;
  useEffect(() => {
    publicar(rotulo ? { rotulo, executar: () => ref.current() } : null);
    return () => publicar(null);
  }, [publicar, rotulo]);
}

function Toque({ ativo, habilitado, onClick, children, rotulo }: { ativo: boolean; habilitado?: boolean; onClick?: () => void; children: ReactNode; rotulo: string }) {
  const auto = useContext(AutoCtx);
  const pode = (habilitado ?? ativo) && !auto;
  const ref = useRef<HTMLButtonElement>(null);
  // O contorno de destaque copia o arredondamento do elemento tocável (botão, cartão, pílula...)
  useLayoutEffect(() => {
    const el = ref.current;
    const filho = el?.firstElementChild;
    if (!el || !filho) return;
    const raio = getComputedStyle(filho).borderTopLeftRadius;
    if (raio && raio !== "0px") el.style.setProperty("--r-toque", raio);
  });
  return (
    <button ref={ref} type="button" className={`u-toque ${ativo ? "on" : ""}`} disabled={!pode} onClick={onClick} aria-label={rotulo} tabIndex={pode ? 0 : -1}>
      {children}
    </button>
  );
}

function Campo({ rotulo, valor, Icone, atraso = 0 }: { rotulo: string; valor: string; Icone: typeof Mail; atraso?: number }) {
  return (
    <div className="u-campo">
      <Icone size={14} aria-hidden />
      <small>{rotulo}</small>
      <span><span className="u-digita" style={{ ["--d" as string]: `${atraso}s` }}>{valor}</span></span>
    </div>
  );
}

/** QR de enfeite (padrão fixo): serve só para ilustrar o Pix. */
function QrFalso() {
  const n = 21;
  let s = 7;
  const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  const cel: ReactNode[] = [];
  const finder = (x: number, y: number) => (x < 8 && y < 8) || (x > n - 9 && y < 8) || (x < 8 && y > n - 9);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!finder(x, y) && rnd() > 0.52) cel.push(<rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" />);
  const loc = (x: number, y: number) => (
    <g key={`${x}${y}`} transform={`translate(${x} ${y})`}>
      <rect width="7" height="7" /><rect x="1" y="1" width="5" height="5" fill="#fff" /><rect x="2" y="2" width="3" height="3" />
    </g>
  );
  return <svg viewBox={`0 0 ${n} ${n}`} fill="#1c1917" aria-hidden shapeRendering="crispEdges">{cel}{loc(0, 0)}{loc(n - 7, 0)}{loc(0, n - 7)}</svg>;
}

const ROSETA = Array.from({ length: 24 }, (_, i) => {
  const a = (i / 24) * Math.PI * 2 - Math.PI / 2;
  const r = i % 2 === 0 ? 40 : 35.5;
  return `${(60 + r * Math.cos(a)).toFixed(2)},${(60 + r * Math.sin(a)).toFixed(2)}`;
}).join(" ");

function Selo({ espera = false }: { espera?: boolean }) {
  if (espera) return <div className="u-selo espera" aria-hidden><span><Hourglass size={32} strokeWidth={2.4} /></span></div>;
  return (
    <div className="u-selo" aria-hidden>
      <svg viewBox="0 0 120 120">
        <defs>
          <linearGradient id="man-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#34d399" /><stop offset="0.55" stopColor="#10b981" /><stop offset="1" stopColor="#047857" /></linearGradient>
        </defs>
        <circle className="halo" cx="60" cy="60" r="50" fill="none" stroke="#34d399" strokeWidth="2" />
        {Array.from({ length: 10 }, (_, i) => <circle key={i} className="part" cx="60" cy="60" r="2.6" fill={i % 2 ? "#f0c25a" : "#6ee7b7"} style={{ ["--a" as string]: `${i * 36}deg` }} />)}
        <g className="roseta">
          <polygon points={ROSETA} fill="url(#man-g)" stroke="url(#man-g)" strokeWidth="7" strokeLinejoin="round" />
          <circle cx="60" cy="60" r="29" fill="none" stroke="#fff" strokeOpacity="0.5" strokeWidth="1.6" />
        </g>
        <path className="check" d="M46 61.5 L55.5 71 L75 50.5" fill="none" stroke="#fff" strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

/** Imagem de fundo do banner do ritual (troque o arquivo em public/icons/ritual-capa.webp). */
const CAPA_IMAGEM = "/icons/ritual-capa.webp";

function Capa({ titulo, data, rotulo }: { titulo: string; data: string; rotulo?: string }) {
  return (
    <div className="u-capa" role="img" aria-label={rotulo ?? `${titulo}, ${data}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="u-capa-img" src={CAPA_IMAGEM} alt="" loading="lazy" decoding="async" />
      {titulo && <b>{titulo}</b>}{data && <span>{data}</span>}
    </div>
  );
}

/* =====================================================================
   1. Criar conta
   ===================================================================== */
export function DemoConta({ passo, ir }: DemoProps) {
  const [aceito, setAceito] = useState(false);

  if (passo === 0)
    return (
      <div key={passo} className="u-tela">
        <div className="u-pilha" style={{ marginTop: 28 }}>
          <p className="u-rotulo">Instituto IVAS</p>
          <h4 className="u-titulo" style={{ fontSize: 22, margin: 0 }}>Criar cadastro</h4>
          <p className="u-sub">Leva cerca de dois minutos. Você entra no app assim que terminar.</p>
          <div className="u-btn sec" style={{ minHeight: 46, marginTop: 14, justifyContent: "center" }}>
            <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z"/><path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg>
            Criar cadastro com o Google
          </div>
          <p className="u-sub" style={{ textAlign: "center" }}>ou</p>
          <Toque ativo rotulo="Fazer cadastro manualmente" onClick={() => ir(1)}>
            <span className="u-btn grande primario">Fazer cadastro manualmente</span>
          </Toque>
          <p className="u-sub" style={{ textAlign: "center", marginTop: 8 }}>Já tem conta? <b style={{ color: "var(--mata)" }}>Entrar</b></p>
        </div>
      </div>
    );

  if (passo === 1)
    return (
      <div key={passo} className="u-tela">
        <div className="u-pilha" style={{ gap: 6 }}>
          <p className="u-etapa" style={{ marginTop: 4 }}>Etapa 1 de 3</p>
          <Campo rotulo="Nome completo" valor="Maria Exemplo da Silva" Icone={UserRound} />
          <Campo rotulo="E-mail" valor="maria@exemplo.com" Icone={Mail} atraso={0.5} />
          <Campo rotulo="WhatsApp" valor="(43) 90000-0000" Icone={MessageCircle} atraso={1} />
          <Campo rotulo="Data de nascimento" valor="14/03/1990" Icone={CalendarDays} atraso={1.4} />
          <Campo rotulo="CPF" valor="000.000.000-00" Icone={IdCard} atraso={1.8} />
          <div className="u-linha" style={{ margin: "6px 0 8px" }}>
            <span className="u-chip mata">Feminino</span><span className="u-chip cin">Masculino</span>
          </div>
          <Toque ativo rotulo="Continuar" onClick={() => ir(2)}><span className="u-btn grande primario">Continuar <ArrowRight size={15} /></span></Toque>
        </div>
      </div>
    );

  if (passo === 2)
    return (
      <div key={passo} className="u-tela">
        <div className="u-pilha" style={{ gap: 8 }}>
          <div className="u-entre"><span className="u-voltar"><ChevronLeft size={13} /> Voltar</span><p className="u-etapa">Etapa 2 de 3</p></div>
          <div className="u-select"><span>Paraná</span><ChevronDown size={14} /></div>
          <div className="u-select"><span>Londrina</span><ChevronDown size={14} /></div>
          <Campo rotulo="Endereço (opcional)" valor="Rua Exemplo, 100" Icone={MapPin} atraso={0.2} />
          <div className="u-card" style={{ padding: 10 }}>
            <p style={{ fontWeight: 600, fontSize: 11.5 }}>Sobre você</p>
            <p className="u-sub" style={{ marginTop: 2 }}>Conte um pouco da sua jornada e se tem alguma condição de saúde. Ajuda a equipe a cuidar de você.</p>
          </div>
          <Toque ativo rotulo="Continuar" onClick={() => ir(3)}><span className="u-btn grande primario">Continuar <ArrowRight size={15} /></span></Toque>
        </div>
      </div>
    );

  if (passo === 3)
    return (
      <div key={passo} className="u-tela">
        <div className="u-pilha" style={{ gap: 8 }}>
          <div className="u-entre"><span className="u-voltar"><ChevronLeft size={13} /> Voltar</span><p className="u-etapa">Etapa 3 de 3</p></div>
          <div style={{ display: "grid", placeItems: "center", margin: "2px 0" }}>
            <span style={{ width: 64, height: 64, borderRadius: "50%", background: "var(--mata-100)", display: "grid", placeItems: "center", color: "var(--mata)", boxShadow: "0 0 0 3px #fff, 0 0 0 4px var(--mata-200)" }}><ImagePlus size={22} /></span>
            <p className="u-sub" style={{ marginTop: 4 }}>Foto (opcional)</p>
          </div>
          <Campo rotulo="Senha" valor="••••••••••" Icone={Lock} />
          <Campo rotulo="Confirmar senha" valor="••••••••••" Icone={LockKeyhole} atraso={0.4} />
          <Toque ativo={!aceito} habilitado rotulo="Aceitar termos de uso e política de privacidade" onClick={() => setAceito((v) => !v)}>
            <span className="u-linha" style={{ alignItems: "flex-start", padding: "6px 0", textAlign: "left" }}>
              <span className={`u-check ${aceito ? "on" : ""}`}>{aceito && <Check size={11} strokeWidth={3} />}</span>
              <span className="u-sub" style={{ fontSize: 10.5 }}>Li e concordo com os <b style={{ color: "var(--mata)" }}>Termos de uso</b> e a <b style={{ color: "var(--mata)" }}>Política de privacidade</b>.</span>
            </span>
          </Toque>
          <Toque ativo={aceito} rotulo="Criar cadastro" onClick={() => { setAceito(false); ir(4); }}>
            <span className={`u-btn grande primario ${aceito ? "" : "off"}`}>Criar cadastro <ArrowRight size={15} /></span>
          </Toque>
        </div>
      </div>
    );

  return (
    <div key={passo} className="u-tela" style={{ display: "grid", alignContent: "center", textAlign: "center", gap: 10 }}>
      <Selo />
      <h4 className="u-titulo" style={{ fontSize: 20 }}>Cadastro criado!</h4>
      <p className="u-sub" style={{ padding: "0 10px" }}>Você já está dentro do app. Agora é só escolher um ritual na agenda e se inscrever.</p>
    </div>
  );
}

/* =====================================================================
   2. Inscrever-se
   ===================================================================== */
export function DemoInscricao({ passo, ir }: DemoProps) {
  const pagina = (
    <div className="u-pilha u-pagina-capa escura">
      <div className="u-barra"><b>Próximo ritual</b><span className="u-chip mata">Acontece amanhã</span></div>
      <Capa titulo="" data="" rotulo="Capa do Ritual da Ayahuasca" />
      <h3 className="u-ritual-titulo">Ritual da Ayahuasca</h3>
      <dl className="u-faixa">
        <div className="u-faixa-i u-faixa-larga"><CalendarDays size={15} /><span><dt>Data</dt><dd>Quinta-feira, 31 de dezembro</dd></span></div>
        <div className="u-faixa-i"><Clock3 size={15} /><span><dt>Início</dt><dd>19h00</dd></span></div>
        <div className="u-faixa-i"><MapPin size={15} /><span><dt>Local</dt><dd>Sede do Instituto</dd></span></div>
      </dl>
      <Toque ativo={passo === 0} rotulo="Participar do Ritual" onClick={() => ir(1)}>
        <span className="u-btn grande verde"><CalendarCheck size={16} /> Participar do Ritual <ArrowRight size={15} /></span>
      </Toque>
    </div>
  );

  return (
    <div key={passo} className="u-tela">
      {pagina}
      {passo >= 1 && (
        <>
          <div className="u-fundo" />
          <div className="u-modal centro">
            <div className="u-linha" style={{ marginBottom: 10 }}>
              <span className="u-ic ouro"><CalendarCheck size={18} /></span>
              <div className="u-grow"><p className="u-rotulo">Inscrições & Presença</p><p className="u-titulo" style={{ fontSize: 16 }}>Participar do ritual</p></div>
              <X size={16} color="#a8a29e" />
            </div>
            {passo === 2 && (
              <div className="u-card" style={{ textAlign: "center", background: "linear-gradient(#ecfdf5, #fff)", padding: "10px 8px", marginBottom: 8 }}>
                <Selo />
                <p style={{ fontWeight: 800, fontSize: 15, color: "#065f46", marginTop: 4 }}>Presença confirmada!</p>
                <p className="u-sub" style={{ marginTop: 2 }}>Você está confirmado(a) neste evento.</p>
              </div>
            )}
            <div className="u-card u-linha" style={{ background: "#fafaf9", padding: 8 }}>
              <span className="u-mini" />
              <div><p style={{ fontWeight: 700, fontSize: 12 }}>Ritual da Ayahuasca</p><p className="u-sub">Quinta-feira, 31/12/2026 às 19:00</p></div>
            </div>
            {passo === 1 && (
              <div className="u-pilha" style={{ marginTop: 10 }}>
                <p className="u-sub">8 vagas disponíveis.</p>
                <Toque ativo rotulo="Confirmar participação" onClick={() => ir(0)}><span className="u-btn grande verde"><CalendarCheck size={16} /> Confirmar participação</span></Toque>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/* =====================================================================
   3. Formas de contribuir
   ===================================================================== */
const OPCOES = [
  { id: "credito", titulo: "Usar um crédito do seu pacote", detalhe: "Seu saldo atual: 3.", Icone: Ticket, cor: "vio", res: "Gasta 1 crédito do seu pacote. A inscrição fica paga na hora, sem Pix e sem comprovante. Só aparece se você tem crédito disponível." },
  { id: "aniversario", titulo: "Usar bônus de aniversário", detalhe: "Uma participação especial neste mês", Icone: Gift, cor: "fux", res: "Uma participação especial por ano, válida em qualquer ritual do mês do seu aniversário. Se já usou, o app avisa." },
  { id: "pix", titulo: "Contribuir via Pix", detalhe: "Anexe o comprovante para finalizar.", Icone: QrCode, cor: "ver", res: "Mostra o QR Code e o Pix copia e cola com o valor certo. Depois do pagamento, você anexa o comprovante (próximo capítulo)." },
  { id: "dinheiro", titulo: "Vou pagar em dinheiro", detalhe: "Contribuo no dia do ritual", Icone: Clock3, cor: "ver", res: "Sua vaga fica reservada e você contribui pessoalmente no dia. A coordenação registra o pagamento quando você chegar." },
  { id: "ja", titulo: "Já fiz a contribuição", detalhe: "Pagou antes? Envie o comprovante.", Icone: Check, cor: "cin", res: "Para quem já pagou por fora. Você anexa o comprovante e a coordenação confere." },
] as const;

export function DemoFormas({ passo, ir, aoTocar }: DemoProps) {
  // A explicação fica no card do passo (oculto até o 1º toque); a dica flutuante some depois que a pessoa toca na opção
  // A dica (tooltip + círculo dourado) começa na 1ª opção e vai passando para a seguinte a cada toque
  const [dicaEm, setDicaEm] = useState<number | null>(0);
  const tocar = (i: number) => {
    aoTocar?.();
    ir(i);
    setDicaEm((d) => (d !== null && i >= d ? (i + 1 < OPCOES.length ? i + 1 : null) : d));
  };
  // Passos 5 e 6: fechamento da aula (presença confirmada e a participação já com contribuição)
  if (passo === 5)
    return (
      <div key="ok" className="u-tela">
        <div className="u-pilha" style={{ marginTop: 6 }}>
          <div className="u-card" style={{ textAlign: "center", background: "linear-gradient(#ecfdf5, #fff)", padding: "12px 8px" }}>
            <Selo />
            <p style={{ fontWeight: 800, fontSize: 15, color: "#065f46", marginTop: 4 }}>Presença confirmada!</p>
            <p className="u-sub" style={{ marginTop: 2 }}>Você está confirmado(a) neste evento.</p>
          </div>
          <div className="u-card u-linha" style={{ background: "#fafaf9", padding: 8 }}>
            <span className="u-mini" />
            <div><p style={{ fontWeight: 700, fontSize: 12 }}>Ritual da Ayahuasca</p><p className="u-sub">Quinta-feira, 31/12/2026 às 19:00</p></div>
          </div>
          <Toque ativo rotulo="Ver minha participação" onClick={() => ir(6)}><span className="u-btn grande verde">Ver minha participação <ArrowRight size={15} /></span></Toque>
        </div>
      </div>
    );

  if (passo >= 6)
    return (
      <div key="part" className="u-tela">
        <div className="u-pilha" style={{ marginTop: 6 }}>
          <div className="u-card" style={{ textAlign: "center", background: "linear-gradient(#fffbeb, #fff)" }}>
            <span className="u-ic" style={{ margin: "0 auto 6px", width: 52, height: 52, borderRadius: "50%", background: "#f59e0b", color: "#fff" }}><Hourglass size={24} /></span>
            <p style={{ fontWeight: 800, fontSize: 14 }}>Contribuição informada</p>
            <p className="u-sub" style={{ marginTop: 2 }}>Aguarda a conferência da coordenação.</p>
          </div>
          <div className="u-card">
            <div className="u-linha" style={{ marginBottom: 8 }}><span className="u-mini" style={{ width: 36, height: 36 }} /><div><p style={{ fontWeight: 700 }}>Ritual da Ayahuasca</p><p className="u-sub">31/12/2026 · 19:00</p></div></div>
            <div className="u-entre">
              <span aria-hidden style={{ fontSize: 10.5, color: "#dc2626", opacity: 0.7, pointerEvents: "none", userSelect: "none" }}>Cancelar participação</span>
              <span className="u-chip ver">Contribuiu</span>
            </div>
          </div>
        </div>
      </div>
    );

  // Sem key por passo: trocar de opção não anima nem move a tela do celular
  return (
    <div className="u-tela u-tela-fixa">
      <div className="u-pilha">
        <div className="u-barra"><b>Ritual da Gratidão</b><span className="u-chip ver"><CheckCircle2 size={11} /> Inscrito</span></div>
        <div className="u-card" style={{ background: "linear-gradient(135deg, #fbf7ec, #fff)" }}>
          <div className="u-entre"><span style={{ fontWeight: 700, fontSize: 12.5 }}>Contribuição</span><span className="u-valor"><small style={{ fontSize: 13 }}>R$ </small>75</span></div>
          <p className="u-sub" style={{ marginTop: 6 }}>Escolha como deseja registrar a contribuição:</p>
          <div className="u-pilha" style={{ gap: 6, marginTop: 8 }}>
            {OPCOES.map((o, i) => {
              const dica = i === dicaEm;
              const conteudo = (
                <>
                  <span className={`u-ic ${o.cor}`}><o.Icone size={17} /></span>
                  <span className="u-grow"><b>{o.titulo}</b><small>{o.detalhe}</small></span>
                </>
              );
              return (
                <Fragment key={o.id}>
                  <div className="u-opcao-caixa">
                    {dica && <span className="u-dica-flutua" role="note">Toque aqui para ver o que acontece</span>}
                    {dica ? (
                      <Toque ativo rotulo={`Ver o que acontece: ${o.titulo}`} onClick={() => tocar(i)}>
                        <span className={`u-opcao ${o.id === "credito" ? "credito" : ""} ${i === passo ? "sel" : ""}`}>{conteudo}</span>
                      </Toque>
                    ) : (
                      <button type="button" className={`u-opcao ${o.id === "credito" ? "credito" : ""} ${i === passo ? "sel" : ""}`} onClick={() => tocar(i)} aria-pressed={i === passo}>
                        {conteudo}
                      </button>
                    )}
                  </div>
                </Fragment>
              );
            })}
          </div>
        </div>
        {dicaEm === null && (
          <Toque ativo rotulo="Continuar" onClick={() => ir(5)}><span className="u-btn grande verde">Continuar <ArrowRight size={15} /></span></Toque>
        )}
        <p className="u-sub" style={{ textAlign: "center" }}>Valor de exemplo. O real aparece na página de cada ritual.</p>
      </div>
    </div>
  );
}

/** Aula única: inscrição (passos 0-1) seguida da escolha de contribuição (passos 2-8). */
export function DemoInscreverContribuir({ passo, ir, aoTocar }: DemoProps) {
  if (passo < 2) return <DemoInscricao passo={passo} ir={(n) => ir(n === 0 ? 2 : n)} />;
  return <DemoFormas passo={passo - 2} ir={(n) => ir(n + 2)} aoTocar={aoTocar} />;
}

/* =====================================================================
   4. Pix e comprovante
   ===================================================================== */
export function DemoPix({ passo, ir }: DemoProps) {
  const [copiado, setCopiado] = useState(false);
  const [anexado, setAnexado] = useState(false);

  if (passo === 0)
    return (
      <div key={passo} className="u-tela">
        <div className="u-pilha">
          <div className="u-barra"><b>Contribuição</b><span className="u-valor" style={{ fontSize: 22 }}>R$ 75</span></div>
          <Toque ativo rotulo="Contribuir via Pix" onClick={() => ir(1)}>
            <span className="u-opcao"><span className="u-ic ver"><QrCode size={17} /></span><span className="u-grow"><span className="u-tag-dir"><span className="u-chip ver">Recomendado</span></span><b>Contribuir via Pix</b><small>Anexe o comprovante para finalizar.</small></span></span>
          </Toque>
          <span className="u-opcao" style={{ opacity: 0.55 }}><span className="u-ic ver"><Clock3 size={17} /></span><span className="u-grow"><b>Vou pagar em dinheiro</b><small>Contribuo no dia do ritual</small></span></span>
        </div>
      </div>
    );

  if (passo === 1 || passo === 2)
    return (
      <div key={passo} className="u-tela">
        <div className="u-pilha">
          <div className="u-pix">
            <div className="u-entre"><span className="u-linha" style={{ fontWeight: 700, fontSize: 12 }}><QrCode size={14} color="var(--mata-med)" /> Pix</span><X size={15} color="#78716c" /></div>
            <div className="u-qr"><QrFalso /></div>
            <p style={{ fontWeight: 600, fontSize: 11 }}>Instituto IVAS (exemplo)</p>
            <p className="u-rotulo" style={{ color: "#78716c", marginTop: 4 }}>Valor a contribuir</p>
            <p style={{ fontWeight: 700, fontSize: 20, fontVariantNumeric: "tabular-nums" }}>R$ 75</p>
            <div style={{ marginTop: 8 }}>
              <Toque ativo={passo === 1} rotulo="Pix copiar e colar" onClick={() => { setCopiado(true); ir(2); }}>
                <span className={`u-copiar ${copiado ? "ok" : ""}`}>{copiado ? <><Check size={14} /> Copiado</> : <><Copy size={13} /> Pix copiar e colar</>}</span>
              </Toque>
            </div>
          </div>
          {passo === 2 && (
            <>
              <p className="u-sub" style={{ textAlign: "center" }}>Pague no app do seu banco. Depois, anexe o comprovante.</p>
              <Toque ativo rotulo="Anexar comprovante do Pix" onClick={() => ir(3)}><span className="u-btn grande verde"><ImagePlus size={15} /> Anexar comprovante do Pix</span></Toque>
              <p className="u-btn fantasma" style={{ minHeight: 24 }}><Check size={13} /> Informar sem comprovante</p>
            </>
          )}
        </div>
      </div>
    );

  if (passo === 3)
    return (
      <div key={passo} className="u-tela">
        <div className="u-pilha">
          <div className="u-card" style={{ background: "linear-gradient(135deg, #fbf7ec, #fff)" }}>
            <div className="u-entre" style={{ marginBottom: 8 }}><span style={{ fontWeight: 700, fontSize: 12.5 }}>Contribuição</span><span className="u-valor" style={{ fontSize: 22 }}>R$ 75</span></div>
            <Toque ativo={!anexado} habilitado rotulo="Anexar comprovante" onClick={() => setAnexado(true)}>
              <span className={`u-envio ${anexado ? "feito" : ""}`} style={{ flexDirection: "column", justifyContent: "center", textAlign: "center", minHeight: 150 }}>
                {anexado ? (
                  <>
                    <span className="u-recibo" style={{ width: 54, height: 66 }}><i /><i /><i /><i /></span>
                    <span style={{ fontWeight: 600, color: "#047857", fontSize: 11.5 }}><Check size={12} strokeWidth={3} style={{ display: "inline" }} /> Comprovante anexado. Toque para trocar.</span>
                  </>
                ) : (
                  <>
                    <span className="u-ic ver" style={{ width: 44, height: 44, borderRadius: "50%" }}><ImagePlus size={22} /></span>
                    <b style={{ fontSize: 13 }}>Anexar comprovante</b>
                    <small className="u-sub">Foto, print ou PDF do comprovante</small>
                  </>
                )}
              </span>
            </Toque>
          </div>
          <div className="u-pilha" style={{ gap: 8 }}>
            <div>
              <Toque ativo={anexado} rotulo="Confirmar contribuição" onClick={() => { setAnexado(false); setCopiado(false); ir(4); }}>
                <span className={`u-btn primario grande ${anexado ? "" : "off"}`}>Confirmar contribuição</span>
              </Toque>
            </div>
            <span className="u-btn sec grande">Cancelar</span>
          </div>
        </div>
      </div>
    );

  return <ConferenciaPix ir={ir} />;
}

function ConferenciaPix({ ir }: { ir: (n: number) => void }) {
  const [conferido, setConferido] = useState(false);
  // Ao informar a contribuição, abre o modal de inscrição confirmada (selo animado) antes da tela de conferência
  const [modal, setModal] = useState(true);
  useAcaoSimulada(conferido || modal ? null : "Simular conferência da coordenação", () => setConferido(true));
  return (
    <div className="u-tela">
      {modal && (
        <>
          <div className="u-fundo" />
          <div className="u-modal centro">
            <div className="u-linha" style={{ marginBottom: 10 }}>
              <span className="u-ic ouro"><CalendarCheck size={18} /></span>
              <div className="u-grow"><p className="u-rotulo">Inscrições & Presença</p><p className="u-titulo" style={{ fontSize: 16 }}>Participar do ritual</p></div>
              <X size={16} color="#a8a29e" />
            </div>
            <div className="u-card" style={{ textAlign: "center", background: "linear-gradient(#ecfdf5, #fff)", padding: "10px 8px", marginBottom: 8 }}>
              <Selo />
              <p style={{ fontWeight: 800, fontSize: 15, color: "#065f46", marginTop: 4 }}>Presença confirmada!</p>
              <p className="u-sub" style={{ marginTop: 2 }}>Você está confirmado(a) neste evento.</p>
            </div>
            <div className="u-card u-linha" style={{ background: "#fafaf9", padding: 8, marginBottom: 10 }}>
              <span className="u-mini" />
              <div><p style={{ fontWeight: 700, fontSize: 12 }}>Ritual da Ayahuasca</p><p className="u-sub">Quinta-feira, 31/12/2026 às 19:00</p></div>
            </div>
            <Toque ativo rotulo="Ver minha participação" onClick={() => setModal(false)}><span className="u-btn grande verde">Ver minha participação <ArrowRight size={15} /></span></Toque>
          </div>
        </>
      )}
      <div className="u-pilha" style={{ marginTop: 6 }}>
        <div className="u-card" style={{ textAlign: "center", background: "linear-gradient(#fffbeb, #fff)" }}>
          <span className="u-ic" style={{ margin: "0 auto 6px", width: 52, height: 52, borderRadius: "50%", background: conferido ? "#10b981" : "#f59e0b", color: "#fff", transition: "background 0.4s" }}>
            {conferido ? <Check size={26} strokeWidth={3} /> : <Hourglass size={24} />}
          </span>
          <p style={{ fontWeight: 800, fontSize: 14 }}>{conferido ? "Contribuição confirmada" : "Contribuição informada"}</p>
          <p className="u-sub" style={{ marginTop: 2 }}>{conferido ? "A coordenação conferiu o seu comprovante. Está tudo certo." : "Aguarda a conferência da coordenação."}</p>
        </div>
        <div className="u-card">
          <div className="u-linha" style={{ marginBottom: 8 }}><span className="u-mini" style={{ width: 36, height: 36 }} /><div><p style={{ fontWeight: 700 }}>Ritual da Gratidão</p><p className="u-sub">31/12/2026 · 19:00</p></div></div>
          <div className="u-linha" style={{ flexWrap: "wrap" }}>
            <span className="u-chip cin">Pendente</span><ArrowRight size={12} color="#a8a29e" />
            <span key={String(conferido)} className={`u-chip troca ${conferido ? "cin" : "amb"}`}>Informado</span><ArrowRight size={12} color="#a8a29e" />
            <span key={`c${conferido}`} className={`u-chip ${conferido ? "ver troca" : "cin"}`}>Contribuiu</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* =====================================================================
   5. Comprar pacote
   ===================================================================== */
const PLANOS = [
  { id: 0, nome: "Pack 4", q: 4, v: "R$ 220" },
  { id: 1, nome: "Pack 5", q: 5, v: "R$ 275", destaque: true },
  { id: 2, nome: "Pack 6", q: 6, v: "R$ 330" },
];

export function DemoPacote({ passo, ir }: DemoProps) {
  const [plano, setPlano] = useState(1);
  const [copiado, setCopiado] = useState(false);
  const [anexado, setAnexado] = useState(false);
  const p = PLANOS[plano];

  if (passo === 0)
    return (
      <div key={passo} className="u-tela">
        <div className="u-abas"><span className="u-aba">Participações</span><span className="u-aba on">Créditos</span></div>
        <div className="u-card" style={{ padding: 14 }}>
          <p style={{ display: "flex", alignItems: "baseline", gap: 8 }}><span className="u-saldo">0</span><span style={{ fontWeight: 500, fontSize: 13, color: "#57534e" }}>créditos no saldo</span></p>
          <p className="u-sub" style={{ marginTop: 6 }}>Você ainda não tem créditos. Compre um pacote para usar nos próximos rituais.</p>
          <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid #f5f5f4" }}>
            <Toque ativo rotulo="Comprar pacote" onClick={() => ir(1)}><span className="u-btn grande primario"><ShoppingBag size={15} /> Comprar pacote</span></Toque>
          </div>
        </div>
        <p className="u-sub" style={{ textAlign: "center", marginTop: 10 }}>1 crédito vale 1 participação em um ritual.</p>
      </div>
    );

  if (passo === 1)
    return (
      <div key={passo} className="u-tela">
        <p className="u-titulo" style={{ fontSize: 16, display: "flex", gap: 6, alignItems: "center", marginBottom: 10 }}><Package size={17} color="var(--mata-med)" /> Escolha um pacote</p>
        <div className="u-pilha" style={{ gap: 8 }}>
          {PLANOS.map((x) => (
            <Toque key={x.id} ativo={!!x.destaque} habilitado rotulo={`${x.nome}: ${x.q} créditos por ${x.v}`} onClick={() => { setPlano(x.id); ir(2); }}>
              <span className={`u-plano ${x.destaque ? "dest" : ""}`}>
                {x.destaque && <em>Destaque</em>}
                <i aria-hidden>{x.q}</i>
                <b>{x.nome}</b><small>{x.q} {x.q === 1 ? "crédito" : "créditos"} · 1 por ritual</small>
                <span style={{ display: "flex", gap: 3, margin: "6px 0 2px", flexWrap: "wrap", maxWidth: 120 }}>{Array.from({ length: Math.min(x.q, 8) }, (_, k) => <span key={k} className="u-ticket" style={{ width: 16, height: 16 }}><Ticket size={9} /></span>)}</span>
                <strong>{x.v}</strong>
              </span>
            </Toque>
          ))}
        </div>
        <p className="u-sub" style={{ textAlign: "center", marginTop: 8 }}>Valores de exemplo. Os reais aparecem no app.</p>
      </div>
    );

  if (passo === 2)
    return (
      <div key={passo} className="u-tela">
        <p className="u-titulo" style={{ fontSize: 16, marginBottom: 8 }}>Pagar o pacote</p>
        <div className="u-pilha" style={{ gap: 8 }}>
          <div className="u-card" style={{ background: "var(--mata-50)", padding: 9, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <div><p style={{ fontWeight: 700 }}>{p.nome}</p><p className="u-sub">{p.q} {p.q === 1 ? "crédito" : "créditos"}</p></div>
            <p style={{ fontWeight: 700, fontSize: 17, color: "var(--mata-esc)", whiteSpace: "nowrap" }}>{p.v},00</p>
          </div>
          {/* Com o comprovante anexado, o card do QR Code some */}
          {!anexado && (
            <div className="u-pix" style={{ padding: 8 }}>
              <div className="u-qr" style={{ width: 84, height: 84, margin: "0 auto 6px" }}><QrFalso /></div>
              <Toque ativo={!copiado} habilitado rotulo="Pix copiar e colar" onClick={() => setCopiado(true)}>
                <span className={`u-copiar ${copiado ? "ok" : ""}`} style={{ minHeight: 32 }}>{copiado ? <><Check size={12} /> Código copiado</> : <><Copy size={12} /> Pix copiar e colar</>}</span>
              </Toque>
            </div>
          )}
          {/* Discreto até copiar o Pix; depois ganha destaque */}
          <div style={{ opacity: copiado ? 1 : 0.45, filter: copiado ? "none" : "grayscale(0.5)", transition: "opacity 0.5s ease, filter 0.5s ease" }}>
            <Toque ativo={copiado && !anexado} habilitado={copiado} rotulo="Anexar comprovante (opcional)" onClick={() => setAnexado(true)}>
              <span className={`u-envio ${anexado ? "feito" : "destaque"}`} style={{ minHeight: 52, textAlign: "left" }}>
                {anexado ? <span className="u-recibo"><i /><i /><i /></span> : <span className="u-ic cin" style={{ background: "#fff" }}><ImagePlus size={17} /></span>}
                <span style={{ fontSize: 10.5, fontWeight: 600, color: anexado ? "#047857" : "var(--acento)" }}>{anexado ? "Comprovante anexado" : "Já pagou? Toque aqui e anexe o comprovante (opcional)"}</span>
              </span>
            </Toque>
          </div>
          <div className="u-aviso"><b>Antes de finalizar:</b><ol><li>Pague pelo QR Code ou chave Pix.</li><li>Anexe o comprovante.</li><li>Toque em “Finalizar”.</li></ol></div>
          <div className="u-linha">
            <span className="u-btn sec u-grow" style={{ minHeight: 40 }}><ChevronLeft size={14} /> Voltar</span>
            <div className="u-grow"><Toque ativo={anexado} habilitado rotulo="Finalizar" onClick={() => { setAnexado(false); setCopiado(false); ir(3); }}><span className="u-btn violeta">Finalizar</span></Toque></div>
          </div>
        </div>
      </div>
    );

  return <PacoteResultado passo={passo} ir={ir} plano={p} />;
}

function PacoteResultado({ passo, ir, plano }: { passo: number; ir: (n: number) => void; plano: (typeof PLANOS)[number] }) {
  const ativo = passo === 4;
  useAcaoSimulada(ativo ? null : "Simular confirmação da coordenação", () => ir(4));
  return (
    <div key={passo} className="u-tela">
      <div className="u-abas"><span className="u-aba">Participações</span><span className="u-aba on">Créditos</span></div>
      <div className="u-pilha">
        {!ativo && <p className="u-ok" role="status">Pedido enviado! Os créditos liberam quando a coordenação confirmar o pagamento.</p>}
        <div className="u-card" style={{ padding: 14 }}>
          <p style={{ display: "flex", alignItems: "baseline", gap: 8 }}><span className="u-saldo" key={String(ativo)}>{ativo ? plano.q : 0}</span><span style={{ fontWeight: 500, fontSize: 13, color: "#57534e" }}>{ativo && plano.q === 1 ? "crédito" : "créditos"} no saldo</span></p>
          {ativo ? (
            <div className="u-tickets">{Array.from({ length: plano.q }, (_, i) => <span key={i} className="u-ticket" style={{ ["--i" as string]: i }}><Ticket size={13} /></span>)}</div>
          ) : <p className="u-sub" style={{ marginTop: 6 }}>{plano.q} {plano.q === 1 ? "crédito aguardando" : "créditos aguardando"} confirmação.</p>}
        </div>
        <p style={{ fontWeight: 700, fontSize: 13, display: "flex", gap: 6, alignItems: "center" }}><Package size={14} color="var(--mata-med)" /> Meus pacotes</p>
        <div className="u-card u-linha">
          <span className="u-ic" style={{ width: 44, height: 44, background: "var(--acento-bg)", color: "var(--acento)" }}><Ticket size={21} /></span>
          <div className="u-grow">
            <div className="u-entre"><b>{plano.nome}</b><span key={String(ativo)} className={`u-chip troca ${ativo ? "ver" : "amb"}`}>{ativo ? "Ativo" : "Para conferir"}</span></div>
            <p className="u-sub">{ativo ? `${plano.q} disponíveis, 0 usados` : `${plano.q} ${plano.q === 1 ? "crédito" : "créditos"}`}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

/* =====================================================================
   6. Ceder créditos
   ===================================================================== */
const DEBITOS = [
  { id: 0, nome: "Ritual 118 · A Meditação", data: "08/11" },
  { id: 1, nome: "Ritual 121 · O Casamento Sagrado", data: "22/11" },
  { id: 2, nome: "Ritual 125 · O Poder da Oração", data: "06/12" },
];

/** Quitar, com o saldo do pacote, participações em que a pessoa foi sem crédito. */
export function DemoQuitar({ passo, ir }: DemoProps) {
  // 0: nada marcado · 1: uma marcada · 2: duas marcadas · 3: as duas já quitadas
  const marcadas = passo === 1 ? [0] : passo === 2 ? [0, 1] : [];
  const lista = passo === 3 ? DEBITOS.slice(2) : DEBITOS;
  const restantes = lista.length;
  const disponiveis = passo === 3 ? 2 : 4;
  const n = marcadas.length;

  const saldo = (
    <div className="u-card" style={{ padding: 12 }}>
      <p style={{ display: "flex", alignItems: "baseline", gap: 8 }}><span className="u-saldo" style={{ fontSize: 36 }} key={disponiveis}>{disponiveis}</span><span style={{ fontWeight: 500, fontSize: 13, color: "#57534e" }}>créditos no saldo</span></p>
      <p className="u-sub" style={{ marginTop: 4 }}>{disponiveis} disponíveis · {restantes} {restantes === 1 ? "participação sem crédito" : "participações sem crédito"}</p>
      <div className="u-tickets" style={{ marginTop: 8 }} key={disponiveis}>{Array.from({ length: disponiveis }, (_, i) => <span key={i} className="u-ticket" style={{ width: 20, height: 20, ["--i" as string]: i }}><Ticket size={10} /></span>)}</div>
    </div>
  );

  const linha = (x: (typeof DEBITOS)[number], i: number) => {
    const on = marcadas.includes(i);
    const conteudo = (
      <span className="u-deb-sel">
        <span className={`u-chk ${on ? "on" : ""}`} aria-hidden>{on && <Check size={11} strokeWidth={3.4} />}</span>
        <span>{x.nome} · {x.data}</span>
      </span>
    );
    // Passo 0 marca a 1ª participação; passo 1 marca a 2ª
    if ((passo === 0 && i === 0) || (passo === 1 && i === 1))
      return <Toque key={x.id} ativo rotulo={`Marcar ${x.nome}`} onClick={() => ir(passo + 1)}>{conteudo}</Toque>;
    return <div key={x.id}>{conteudo}</div>;
  };

  return (
    <div key={passo} className="u-tela">
      <div className="u-abas"><span className="u-aba">Participações</span><span className="u-aba on">Créditos</span></div>
      <div className="u-pilha" style={{ gap: 8 }}>
        {passo === 3 && <p className="u-ok" role="status">2 débitos quitados.</p>}
        {saldo}
        <div className="u-deb">
          <p style={{ fontWeight: 700, fontSize: 11.5 }}>Você participou sem crédito de:</p>
          <div className="u-pilha" style={{ gap: 4, marginTop: 6 }}>{lista.map((x, i) => linha(x, i))}</div>
          <div style={{ marginTop: 8, display: "flex", justifyContent: "flex-end" }}>
            {passo === 2 ? (
              <Toque ativo rotulo="Quitar selecionados" onClick={() => ir(3)}><span className="u-quitar-todos"><Ticket size={12} /> Quitar selecionados ({n})</span></Toque>
            ) : <span className={`u-quitar-todos ${n === 0 ? "off" : ""}`}><Ticket size={12} /> {n > 0 ? `Quitar selecionados (${n})` : "Quitar selecionados"}</span>}
          </div>
          <p style={{ marginTop: 6, fontSize: 10, color: "#8a3b0b" }}>Use os créditos do seu saldo para quitar.</p>
        </div>
      </div>
    </div>
  );
}

export function DemoCeder({ passo, ir }: DemoProps) {
  const SALDO = 4;
  const max = Math.floor(SALDO / 2);
  const [qtd, setQtd] = useState(1);
  const restante = SALDO - qtd;

  const topo = (
    <div className="u-card" style={{ padding: 14 }}>
      <p style={{ display: "flex", alignItems: "baseline", gap: 8 }}><span className="u-saldo" key={passo >= 3 ? "d" : "a"}>{passo >= 3 ? restante : SALDO}</span><span style={{ fontWeight: 500, fontSize: 13, color: "#57534e" }}>créditos no saldo</span></p>
      <div className="u-tickets">{Array.from({ length: passo >= 3 ? restante : SALDO }, (_, i) => <span key={i} className="u-ticket" style={{ width: 22, height: 22 }}><Ticket size={11} /></span>)}</div>
    </div>
  );

  if (passo === 0)
    return (
      <div key={passo} className="u-tela">
        <div className="u-abas"><span className="u-aba">Participações</span><span className="u-aba on">Créditos</span></div>
        <div className="u-pilha">
          {topo}
          <Toque ativo rotulo="Ceder créditos" onClick={() => ir(1)}><span className="u-btn grande sec"><Send size={14} /> Ceder créditos</span></Toque>
          <span className="u-btn grande primario" style={{ opacity: 0.6 }}><ShoppingBag size={14} /> Comprar pacote</span>
        </div>
      </div>
    );

  if (passo === 1)
    return (
      <div key={passo} className="u-tela">
        <div className="u-card" style={{ background: "#fafaf9" }}>
          <div className="u-entre"><p style={{ fontWeight: 700, fontSize: 13 }}>Ceder créditos</p><X size={15} color="#78716c" /></div>
          <p className="u-sub" style={{ margin: "6px 0 8px" }}>Você pode ceder até {max} crédito(s) deste pacote, respeitando o limite de metade do seu saldo atual.</p>
          <div className="u-pilha" style={{ gap: 8 }}>
            <div><p className="u-sub" style={{ fontWeight: 600, marginBottom: 3 }}>Pacote</p><div className="u-select"><span>Pack 4 · 4 disponíveis</span><ChevronDown size={14} /></div></div>
            <div>
              <p className="u-sub" style={{ fontWeight: 600, marginBottom: 3 }}>Quantidade</p>
              <div className="u-passo-qtd">
                <button type="button" aria-label="Diminuir" disabled={qtd <= 1} onClick={() => setQtd((q) => Math.max(1, q - 1))}><Minus size={14} /></button>
                <b style={{ fontVariantNumeric: "tabular-nums" }}>{qtd}</b>
                <button type="button" aria-label="Aumentar" disabled={qtd >= max} onClick={() => setQtd((q) => Math.min(max, q + 1))}><Plus size={14} /></button>
              </div>
            </div>
            <Campo rotulo="E-mail de quem vai receber" valor="ana@exemplo.com" Icone={Mail} />
            <Toque ativo rotulo="Continuar" onClick={() => ir(2)}><span className="u-btn primario">Continuar</span></Toque>
          </div>
        </div>
      </div>
    );

  if (passo === 2)
    return (
      <div key={passo} className="u-tela">
        <div className="u-card" style={{ background: "#fafaf9" }}>
          <p style={{ fontWeight: 700, fontSize: 13, marginBottom: 8 }}>Ceder créditos</p>
          <p style={{ fontSize: 13, lineHeight: 1.5 }}>Ceder <b>{qtd} {qtd === 1 ? "crédito" : "créditos"}</b> do pacote <b>Pack 4</b> para <b>Ana Exemplo</b>?</p>
          <p className="u-sub" style={{ margin: "8px 0 12px" }}>Depois da cessão, só essa pessoa poderá usar esses créditos.</p>
          <div className="u-pilha" style={{ gap: 8 }}>
            <Toque ativo rotulo="Confirmar cessão" onClick={() => ir(3)}><span className="u-btn primario grande">Confirmar cessão</span></Toque>
            <span className="u-btn sec grande" onClick={() => ir(1)} role="presentation">Voltar</span>
          </div>
        </div>
      </div>
    );

  return (
    <div key={passo} className="u-tela">
      <div className="u-abas"><span className="u-aba">Participações</span><span className="u-aba on">Créditos</span></div>
      <div className="u-pilha">
        <p className="u-ok" role="status">Pronto! {qtd} {qtd === 1 ? "crédito cedido" : "créditos cedidos"} para Ana Exemplo.</p>
        {topo}
        <p style={{ fontWeight: 700, fontSize: 13, display: "flex", gap: 6, alignItems: "center" }}><Package size={14} color="var(--mata-med)" /> Meus pacotes</p>
        <div className="u-card u-linha">
          <span className="u-ic" style={{ width: 44, height: 44, background: "#eef1ee", color: "#6b7a73" }}><Ticket size={21} /></span>
          <div className="u-grow">
            <div className="u-entre"><b>Pack 4</b><span className="u-chip ver">Ativo</span></div>
            <p className="u-sub">{restante} disponíveis, 0 usados, {qtd} {qtd === 1 ? "cedido" : "cedidos"}</p>
          </div>
        </div>
        <p style={{ fontWeight: 700, fontSize: 13 }}>Histórico</p>
        <div className="u-hist">
          <div className="u-hist-novo"><Ticket size={14} /><span>Crédito cedido · para <b>Ana Exemplo</b> · Pack 4<small>Agora há pouco</small></span></div>
          <div><Ticket size={14} /><span>Pagamento confirmado<small>Há 2 semanas</small></span></div>
        </div>
      </div>
    </div>
  );
}

/* =====================================================================
   7. Acompanhar e anexar depois
   ===================================================================== */
export function DemoAcompanhar({ passo, ir }: DemoProps) {
  const [anexado, setAnexado] = useState(false);
  const cartao = (
    <div className="u-card">
      <div className="u-linha">
        <span className="u-mini" />
        <div className="u-grow"><p style={{ fontWeight: 700, fontSize: 12.5 }}>Ritual da Gratidão</p><p className="u-sub">Quinta-feira, 31 de dezembro · 19:00</p></div>
      </div>
      <div className="u-pilha" style={{ marginTop: 8, gap: 4 }}>
        <span key={passo} className="u-chip troca amb" style={{ alignSelf: "flex-start" }}>{passo === 0 ? "Pagamento pendente" : "Pagamento informado"}</span>
        <span className="u-sub" style={{ textAlign: "right" }}>Contribuição: <b style={{ color: "#1c1917" }}>R$ 75,00</b></span>
      </div>
      {passo === 0 && (
        <div style={{ marginTop: 10 }}>
          <Toque ativo rotulo="Realizar contribuição" onClick={() => ir(1)}><span className="u-btn verde"><Receipt size={14} /> Realizar contribuição</span></Toque>
        </div>
      )}
      {passo === 2 && (
        <div className="u-linha" style={{ marginTop: 10 }}>
          <span className="u-btn sec u-grow" style={{ minHeight: 34 }}><Receipt size={13} /> Ver comprovante</span>
        </div>
      )}
    </div>
  );

  return (
    <div key={passo} className="u-tela">
      <div className="u-abas"><span className="u-aba on">Participações</span><span className="u-aba">Créditos</span></div>
      <p style={{ fontWeight: 700, fontSize: 14, marginBottom: 8 }}>Inscrições confirmadas</p>
      {cartao}
      {passo === 1 && (
        <>
          <div className="u-fundo" />
          <div className="u-modal">
            <p style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 8 }}>Enviar comprovante</p>
            <Toque ativo={!anexado} habilitado rotulo="Escolher imagem do comprovante" onClick={() => setAnexado(true)}>
              <span className={`u-envio ${anexado ? "feito" : ""}`} style={{ textAlign: "left" }}>
                {anexado ? <span className="u-recibo"><i /><i /><i /><i /></span> : <span className="u-ic ver"><ImagePlus size={18} /></span>}
                <span><b style={{ display: "block", fontSize: 12 }}>{anexado ? "Comprovante selecionado" : "Escolher imagem"}</b><small className="u-sub">{anexado ? "Toque para trocar o arquivo" : "Foto, captura de tela ou PDF legível"}</small></span>
              </span>
            </Toque>
            <div style={{ marginTop: 10 }}>
              <Toque ativo={anexado} rotulo="Enviar comprovante" onClick={() => { setAnexado(false); ir(2); }}>
                <span className={`u-btn primario ${anexado ? "" : "off"}`}><Check size={14} /> Enviar comprovante</span>
              </Toque>
            </div>
          </div>
        </>
      )}
      {passo === 2 && (
        <div className="u-pilha" style={{ marginTop: 10 }}>
          <p className="u-ok" role="status">Comprovante enviado. A coordenação vai conferir e o status muda para “Contribuiu”.</p>
        </div>
      )}
    </div>
  );
}

/* =====================================================================
   8. Instalar o app na tela inicial (iPhone e Android)
   ===================================================================== */
const ICONE_APP = "/icons/icon-192.png";

/** Página do app vista dentro do navegador, antes de instalar. */
function PaginaNoNavegador() {
  return (
    <div className="u-pilha u-pagina-capa">
      <div className="u-barra"><b>Rituais IVAS</b><span className="u-chip mata">Agenda</span></div>
      <Capa titulo="Ritual 546" data="Quinta-feira, 31/12/2026 às 19:00" />
      <div className="u-card"><p style={{ fontWeight: 700, fontSize: 12.5 }}>Ritual da Gratidão</p><p className="u-sub">📍 Sede do Instituto · 8 vagas</p></div>
      <div className="u-card"><p style={{ fontWeight: 700, fontSize: 12.5 }}>Encontro de Integração</p><p className="u-sub">Domingo, 04/01/2027 às 16:00</p></div>
    </div>
  );
}

const APPS_FALSOS = [
  { cor: "linear-gradient(160deg,#60a5fa,#2563eb)", nome: "Mapas" },
  { cor: "linear-gradient(160deg,#4ade80,#16a34a)", nome: "Mensagens" },
  { cor: "linear-gradient(160deg,#fbbf24,#f59e0b)", nome: "Notas" },
  { cor: "linear-gradient(160deg,#f472b6,#db2777)", nome: "Música" },
  { cor: "linear-gradient(160deg,#a78bfa,var(--acento-2))", nome: "Podcasts" },
  { cor: "linear-gradient(160deg,#94a3b8,#475569)", nome: "Ajustes" },
  { cor: "linear-gradient(160deg,#fb923c,#ea580c)", nome: "Livros" },
];

/** Tela inicial do celular com o ícone do IVAS recém-chegado. */
function TelaInicial({ android, ir }: { android: boolean; ir: (n: number) => void }) {
  return (
    <div className={`u-tela u-home ${android ? "android" : ""}`}>
      <p className="u-home-hora">9:41</p>
      <div className="u-home-grade">
        {APPS_FALSOS.map((a) => (
          <span key={a.nome} className="u-home-app"><i style={{ background: a.cor }} /><small>{a.nome}</small></span>
        ))}
        <Toque ativo rotulo="Abrir o app IVAS" onClick={() => ir(4)}>
          <span className="u-home-app novo">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={ICONE_APP} alt="" width={52} height={52} />
            <small>IVAS</small>
          </span>
        </Toque>
      </div>
      <div className="u-home-dock">{APPS_FALSOS.slice(0, 4).map((a) => <i key={a.nome} style={{ background: a.cor }} />)}</div>
    </div>
  );
}

/** O app aberto pelo ícone: tela cheia, sem barra de endereço. */
function AppAberto({ ir }: { ir: (n: number) => void }) {
  return (
    <div className="u-tela">
      <div className="u-pilha">
        <PaginaNoNavegador />
        <p className="u-ok" role="status">Abriu em tela cheia, sem a barra do navegador. Daqui em diante, é só tocar no ícone.</p>
      </div>
    </div>
  );
}

export function DemoInstalarIphone({ passo, ir }: DemoProps) {
  if (passo === 3) return <TelaInicial android={false} ir={ir} key={passo} />;
  if (passo === 4) return <AppAberto ir={ir} key={passo} />;

  if (passo === 2)
    return (
      <div key={passo} className="u-tela" style={{ background: "#f2f2f7" }}>
        <div className="u-entre" style={{ fontSize: 12.5, margin: "2px 0 14px" }}>
          <span style={{ color: "#007aff" }}>Cancelar</span>
          <b style={{ fontSize: 12 }}>Adicionar à Tela de Início</b>
          <span style={{ width: 62 }}>
            <Toque ativo rotulo="Adicionar" onClick={() => ir(3)}><span style={{ display: "block", textAlign: "right", color: "#007aff", fontWeight: 700, padding: "2px 4px" }}>Adicionar</span></Toque>
          </span>
        </div>
        <div className="u-ios-grupo">
          <div className="u-linha" style={{ padding: 10 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={ICONE_APP} alt="" width={52} height={52} style={{ borderRadius: 12, boxShadow: "0 0 0 1px #e5e5ea" }} />
            <div className="u-grow">
              <p style={{ fontSize: 14, fontWeight: 500, borderBottom: "1px solid #e5e5ea", paddingBottom: 6 }}>IVAS</p>
              <p className="u-sub" style={{ marginTop: 6 }}>virtudes.net.br</p>
            </div>
          </div>
        </div>
        <div className="u-ios-grupo" style={{ marginTop: 12 }}>
          <div className="u-entre" style={{ padding: "10px 12px" }}><span style={{ fontSize: 12.5 }}>Abrir como app</span><span className="u-sw on" aria-hidden><i /></span></div>
        </div>
        <p className="u-sub" style={{ margin: "10px 4px 0" }}>Um ícone será adicionado à sua Tela de Início para você acessar este site rapidamente.</p>
      </div>
    );

  return (
    <div key={passo} className="u-tela" style={{ paddingBottom: 96 }}>
      <PaginaNoNavegador />
      <div className="u-safari">
        <div className="u-safari-url"><span aria-hidden>Aa</span> virtudes.net.br <RotateCw size={11} /></div>
        <div className="u-safari-icones">
          <ChevronLeft size={19} /><ChevronRight size={19} color="#c7c7cc" />
          <span style={{ width: 40 }}>
            <Toque ativo={passo === 0} rotulo="Compartilhar" onClick={() => ir(1)}><span className="u-safari-share"><Share size={19} /></span></Toque>
          </span>
          <BookOpen size={18} /><Copy size={17} />
        </div>
      </div>
      {passo === 1 && (
        <>
          <div className="u-fundo" style={{ background: "rgb(0 0 0 / 0.35)" }} />
          <div className="u-modal" style={{ background: "#f2f2f7", padding: 10 }}>
            <div className="u-linha" style={{ padding: "2px 4px 10px", borderBottom: "1px solid #e5e5ea" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={ICONE_APP} alt="" width={36} height={36} style={{ borderRadius: 9 }} />
              <div className="u-grow"><p style={{ fontWeight: 600, fontSize: 12 }}>Instituto IVAS</p><p className="u-sub">virtudes.net.br · Opções</p></div>
              <X size={16} color="#8e8e93" />
            </div>
            <div className="u-ios-grupo" style={{ marginTop: 10 }}>
              <div className="u-ios-item"><span>Copiar</span><Copy size={15} /></div>
              <div className="u-ios-item"><span>Adicionar à Lista de Leitura</span><Glasses size={15} /></div>
              <div className="u-ios-item"><span>Adicionar aos Favoritos</span><Star size={15} /></div>
              <Toque ativo rotulo="Adicionar à Tela de Início" onClick={() => ir(2)}>
                <span className="u-ios-item" style={{ fontWeight: 600 }}><span>Adicionar à Tela de Início</span><SquarePlus size={15} /></span>
              </Toque>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function DemoInstalarAndroid({ passo, ir }: DemoProps) {
  if (passo === 3) return <TelaInicial android ir={ir} key={passo} />;
  if (passo === 4) return <AppAberto ir={ir} key={passo} />;

  return (
    <div key={passo} className="u-tela" style={{ paddingTop: 92 }}>
      <div className="u-chrome">
        <House size={17} />
        <span className="u-chrome-url"><Info size={12} /> virtudes.net.br</span>
        <span className="u-chrome-abas">2</span>
        <span style={{ width: 30 }}>
          <Toque ativo={passo === 0} rotulo="Menu do Chrome" onClick={() => ir(1)}><span className="u-chrome-menu"><EllipsisVertical size={18} /></span></Toque>
        </span>
      </div>
      <PaginaNoNavegador />
      {passo === 1 && (
        <div className="u-chrome-lista">
          <div className="u-entre" style={{ padding: "4px 8px 8px", color: "#5f6368" }}><ArrowRight size={15} /><Star size={15} /><Download size={15} /><Info size={15} /><RotateCw size={15} /></div>
          {["Nova guia", "Nova guia anônima", "Histórico", "Downloads", "Compartilhar…"].map((t) => <span key={t} className="u-chrome-item">{t}</span>)}
          <Toque ativo rotulo="Instalar app" onClick={() => ir(2)}><span className="u-chrome-item" style={{ fontWeight: 700, display: "flex", gap: 8, alignItems: "center" }}><Smartphone size={14} /> Instalar app</span></Toque>
          <span className="u-chrome-item">Configurações</span>
        </div>
      )}
      {passo === 2 && (
        <>
          <div className="u-fundo" style={{ background: "rgb(0 0 0 / 0.4)" }} />
          <div className="u-android-dialogo">
            <p style={{ fontSize: 16, fontWeight: 500, marginBottom: 14 }}>Instalar app</p>
            <div className="u-linha">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={ICONE_APP} alt="" width={44} height={44} style={{ borderRadius: "50%" }} />
              <div><p style={{ fontWeight: 600, fontSize: 12.5 }}>Instituto IVAS — Rituais e Encontros</p><p className="u-sub">virtudes.net.br</p></div>
            </div>
            <div className="u-linha" style={{ justifyContent: "flex-end", gap: 6, marginTop: 18 }}>
              <span style={{ color: "#1a73e8", fontWeight: 600, fontSize: 12.5, padding: "8px 10px" }}>Cancelar</span>
              <span style={{ width: 82 }}>
                <Toque ativo rotulo="Instalar" onClick={() => ir(3)}><span className="u-android-btn">Instalar</span></Toque>
              </span>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
