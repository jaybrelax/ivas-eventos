// Esqueleto da ficha do participante: aparece na hora ao clicar, enquanto os dados carregam.
export default function CarregandoFicha() {
  return (
    <div role="status" aria-busy="true" aria-label="Carregando ficha">
      <span className="sr-only">Carregando ficha do participante…</span>
      <div className="mb-6 flex items-center gap-3 sm:mb-8">
        <div className="esqueleto h-10 w-10 shrink-0 rounded-full" />
        <div className="space-y-2">
          <div className="esqueleto h-3 w-24" />
          <div className="esqueleto h-8 w-64 max-w-full" />
        </div>
      </div>
      <div className="cartao mb-4 flex items-center gap-4 p-5">
        <div className="esqueleto h-16 w-16 shrink-0 rounded-full" />
        <div className="flex-1 space-y-2">
          <div className="esqueleto h-5 w-48 max-w-full" />
          <div className="esqueleto h-3 w-64 max-w-full" />
          <div className="esqueleto h-3 w-40" />
        </div>
      </div>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="cartao flex items-center justify-between gap-3 p-4">
            <div className="space-y-2">
              <div className="esqueleto h-6 w-14" />
              <div className="esqueleto h-3 w-20" />
            </div>
            <div className="esqueleto h-9 w-9 rounded-xl" />
          </div>
        ))}
      </div>
      <div className="cartao mb-4 space-y-3 p-5">
        <div className="esqueleto h-4 w-32" />
        <div className="esqueleto h-3 w-full" />
        <div className="esqueleto h-3 w-5/6" />
        <div className="esqueleto h-3 w-2/3" />
      </div>
      <div className="space-y-3">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="cartao flex items-center gap-4 p-4">
            <div className="esqueleto h-12 w-12 shrink-0 rounded-xl" />
            <div className="flex-1 space-y-2">
              <div className="esqueleto h-4 w-1/3" />
              <div className="esqueleto h-3 w-1/4" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
