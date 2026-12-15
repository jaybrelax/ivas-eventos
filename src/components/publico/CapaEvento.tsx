"use client";

import { useEffect, useRef, useState } from "react";
import { SimboloIvasAnimado } from "./SimboloIvasAnimado";

/** Capa do evento na página pública: fundo de vidro com o símbolo animado até a imagem carregar. */
export function CapaEvento({ src, srcSet, sizes, alt }: { src: string; srcSet?: string; sizes?: string; alt: string }) {
  const img = useRef<HTMLImageElement>(null);
  const [carregada, setCarregada] = useState(false);
  // Imagem já no cache pode terminar antes da hidratação, sem disparar onLoad
  useEffect(() => {
    if (img.current?.complete && img.current.naturalWidth > 0) setCarregada(true);
  }, []);

  return (
    <>
      {!carregada && (
        <div className="absolute inset-0 grid place-items-center" aria-hidden={false}>
          <SimboloIvasAnimado tamanho={104} />
        </div>
      )}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={img}
        src={src}
        srcSet={srcSet}
        sizes={sizes}
        fetchPriority="high"
        decoding="async"
        alt={alt}
        onLoad={() => setCarregada(true)}
        onError={() => setCarregada(true)}
        className={`relative h-full w-full object-cover transition-opacity duration-700 ease-out ${carregada ? "opacity-100" : "opacity-0"}`}
      />
    </>
  );
}
