"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";

const CRTContext = createContext({
  enabled: false,
  toggle: () => {},
});

export function useCRT() {
  return useContext(CRTContext);
}

function createCRTTexture(size, pixel) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d");
  const image = context.createImageData(size, size);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      image.data.set(
        pixel(2 * x / (size - 1) - 1, 2 * y / (size - 1) - 1),
        4 * (y * size + x),
      );
    }
  }

  context.putImageData(image, 0, 0);
  return canvas.toDataURL();
}

export default function CRTProvider({ children }) {
  const [enabled, setEnabled] = useState(false);
  const mapRef = useRef(null);
  const warpRef = useRef(null);
  const glassRef = useRef(null);

  useEffect(() => {
    document.documentElement.classList.toggle("crt", enabled);

    if (enabled && mapRef.current && !mapRef.current.getAttribute("href")) {
      mapRef.current.setAttribute(
        "href",
        createCRTTexture(128, (x, y) => [
          127.5 + 127 * x * y * y,
          127.5 + 127 * y * x * x,
          0,
          255,
        ]),
      );
      for (let frame = 1; frame <= 3; frame += 1) {
        const grain = createCRTTexture(160, () => {
          const value = Math.random() * 255;
          return [value, value, value, 255];
        });
        glassRef.current?.style.setProperty(`--grain-${frame}`, `url(${grain})`);
      }
    }

    const resize = () => {
      warpRef.current?.setAttribute("scale", String(Math.min(32, window.innerHeight * 0.04)));
    };
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [enabled]);

  useEffect(() => {
    const onKeyDown = (event) => {
      const target = event.target;
      const isEditing =
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT");

      if (
        event.key.toLowerCase() === "c" &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !isEditing
      ) {
        event.preventDefault();
        setEnabled((current) => !current);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const toggle = () => setEnabled((current) => !current);

  return (
    <CRTContext.Provider value={{ enabled, toggle }}>
      <svg className="crt-svg" aria-hidden="true">
        <filter id="crt-warp" x="-5%" y="-5%" width="110%" height="110%" colorInterpolationFilters="sRGB">
          <feImage ref={mapRef} preserveAspectRatio="none" result="crt-map" />
          <feDisplacementMap
            ref={warpRef}
            in="SourceGraphic"
            in2="crt-map"
            scale="0"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </svg>
      <div className={enabled ? "crt-content crt-enabled" : "crt-content"}>{children}</div>
      <div ref={glassRef} className={enabled ? "crt-glass crt-glass-enabled" : "crt-glass"} aria-hidden="true" />
    </CRTContext.Provider>
  );
}
