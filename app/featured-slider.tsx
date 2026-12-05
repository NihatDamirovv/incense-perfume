"use client";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Bottle from "./bottle";
import { type Product } from "./data";
import { productOptions } from "../lib/product-options";

/** Ana bannerin sağ hissəsində admin tərəfindən seçilmiş parfümlərin slayderi. */
export default function FeaturedSlider({
  products,
  label,
  title,
}: {
  products: Product[];
  label: string;
  title: string;
}) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchX = useRef<number | null>(null);
  const count = products.length;
  const current = products[Math.min(index, count - 1)];

  useEffect(() => {
    if (index >= count) setIndex(0);
  }, [count, index]);

  useEffect(() => {
    if (paused || count < 2) return;
    const timer = window.setInterval(
      () => setIndex((i) => (i + 1) % count),
      6000,
    );
    return () => window.clearInterval(timer);
  }, [paused, count]);

  if (!current) return null;
  const go = (step: number) => {
    setPaused(true);
    setIndex((i) => (i + step + count) % count);
  };
  const price = Math.min(...productOptions(current).map((v) => v.price));

  return (
    <div
      className="featured-slider"
      aria-roledescription="karusel"
      aria-label={title || "Seçilmişlər"}
      onMouseEnter={() => setPaused(true)}
      onTouchStart={(e) => {
        touchX.current = e.touches[0].clientX;
        setPaused(true);
      }}
      onTouchEnd={(e) => {
        if (touchX.current === null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        touchX.current = null;
        if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") go(-1);
        if (e.key === "ArrowRight") go(1);
      }}
    >
      <div className="art-caption featured-slider-caption">
        {label && <span>{label}</span>}
        {title && <strong>{title}</strong>}
      </div>
      <a
        key={current.id}
        className="featured-slide"
        href={`/parfum/${encodeURIComponent(current.id)}`}
        aria-label={`${current.brand} ${current.name} — ətraflı bax`}
      >
        <div className="art-orbit" />
        {current.image ? (
          <div className="featured-slide-photo">
            <img src={current.image} alt={current.brand + " " + current.name} />
          </div>
        ) : (
          <>
            <div className="hero-bottle">
              <Bottle
                brand={current.brand}
                name={current.name}
                type={current.concentration}
                variant={products.indexOf(current)}
              />
            </div>
            <div className="pedestal" />
          </>
        )}
        <div className="featured-slide-info">
          <span>{current.brand}</span>
          <strong>{current.name}</strong>
          <small>
            {price} ₼{current.variants?.length ? "-dən" : ""} · Ətraflı bax
          </small>
        </div>
      </a>
      {count > 1 && (
        <>
          <button
            type="button"
            className="featured-arrow prev"
            aria-label="Əvvəlki parfüm"
            onClick={() => go(-1)}
          >
            <ChevronLeft size={22} />
          </button>
          <button
            type="button"
            className="featured-arrow next"
            aria-label="Növbəti parfüm"
            onClick={() => go(1)}
          >
            <ChevronRight size={22} />
          </button>
          <div className="featured-dots">
            {products.map((p, i) => (
              <button
                type="button"
                key={p.id}
                className={i === index ? "active" : ""}
                aria-label={`${i + 1}. parfüm: ${p.name}`}
                aria-current={i === index ? "true" : undefined}
                onClick={() => {
                  setPaused(true);
                  setIndex(i);
                }}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
