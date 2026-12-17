/** Ícone do Pix em vetor leve (três formas: topo, faixa central e base), pintado com a cor do texto. */
export function IconePix({ size = 24, className, ...resto }: { size?: number; className?: string } & Omit<React.SVGProps<SVGSVGElement>, "width" | "height">) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} {...resto}>
      <path d="M5.6 6H6Q7.2 6 8.1 6.9L11.4 10.2Q12 10.5 12.6 10.2L15.9 6.9Q16.8 6 18 6H18.4L14.36 1.96C13.1 .8 10.9 .8 9.64 1.96Z" />
      <path d="M5.96 7Q6.9 7 7.7 7.7L10.8 10.8Q12 12 13.2 10.8L16.3 7.7Q17.1 7 18.04 7H19.4L21.9 9.5A3.5 3.5 0 0 1 21.9 14.5L19.4 17H18.04Q17.1 17 16.3 16.3L13.2 13.2Q12 12 10.8 13.2L7.7 16.3Q6.9 17 5.96 17H4.6L2.1 14.5A3.5 3.5 0 0 1 2.1 9.5L4.6 7Z" />
      <path d="M5.6 18H6Q7.2 18 8.1 17.1L11.4 13.8Q12 13.5 12.6 13.8L15.9 17.1Q16.8 18 18 18H18.4L14.36 22.04C13.1 23.2 10.9 23.2 9.64 22.04Z" />
    </svg>
  );
}
