"use client";

import { useState } from "react";
import type { ArtStyle, Format, Specialty } from "@/lib/db/schema";

const STYLE_CLASS: Record<ArtStyle, string> = { lilas: "t1", noite: "t2", claro: "t3" };

/** Prévia do post no formato do protótipo (cabeçalho do perfil + arte + legenda). */
export function ArtPreview(props: {
  handle: string;
  initials: string;
  place: string;
  name: string;
  specialty: Specialty;
  format: Format;
  style: ArtStyle;
  slides: string[];
  title: string;
  caption: string;
}) {
  const [i, setI] = useState(0);
  const slides = props.slides.length ? props.slides : [props.title];
  const isCarousel = props.format === "carrossel" && slides.length > 1;
  const idx = isCarousel ? Math.min(i, slides.length - 1) : 0;
  const isCover = idx === 0;
  const isLast = isCarousel && idx === slides.length - 1;
  return (
    <div className="post">
      <div className="ph">
        <div className="av">{props.initials}</div>
        <div>
          <b style={{ fontSize: 13 }}>{props.handle || props.name}</b>
          <div style={{ fontSize: 11, color: "var(--mut)" }}>{props.place}</div>
        </div>
      </div>
      <div className={`art ${STYLE_CLASS[props.style]}`} style={props.format === "stories" ? { aspectRatio: "9/14" } : undefined}>
        <div className="deco" />
        <span className="k">{props.specialty} · Consórcio</span>
        {isCover ? (
          <h3>{props.title || slides[0]}</h3>
        ) : isLast ? (
          <div className="pt">{slides[idx]}</div>
        ) : (
          <div>
            <div className="num">{String(idx).padStart(2, "0")}</div>
            <div className="pt">{slides[idx]}</div>
          </div>
        )}
        <div className="ft">
          <span>
            {props.name}
            <br />
            Consultor de consórcio
          </span>
          <span>{isCarousel && !isLast ? "Arraste →" : "WhatsApp ↗"}</span>
        </div>
      </div>
      {isCarousel ? (
        <div className="slides-nav">
          <button type="button" aria-label="Lâmina anterior" onClick={() => setI(Math.max(0, idx - 1))}>
            ‹
          </button>
          {idx + 1} / {slides.length}
          <button type="button" aria-label="Próxima lâmina" onClick={() => setI(Math.min(slides.length - 1, idx + 1))}>
            ›
          </button>
        </div>
      ) : null}
      <div className="cap">{props.caption}</div>
    </div>
  );
}
