'use client';

import React, { createContext, useContext, useEffect, useRef, useState } from 'react';

const MouseEnterContext = createContext<
  [boolean, React.Dispatch<React.SetStateAction<boolean>>] | undefined
>(undefined);

export interface CardContainerProps {
  children?: React.ReactNode;
  className?: string;
  containerClassName?: string;
  /** Lower divisor = stronger 3D perspective tilt. Default: 14 */
  tiltDivisor?: number;
}

/**
 * Authentic Aceternity 3D Card Effect:
 * - Perspective container (`1000px`) with `preserve-3d`
 * - Smooth pointer-driven `rotateX` / `rotateY` 3D tilt + subtle specular cursor sheen
 * - Layered `CardItem` children elevate along the Z-axis (`translateZ`) on hover
 */
export function CardContainer({
  children,
  className = '',
  containerClassName = '',
  tiltDivisor = 14,
}: CardContainerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const sheenRef = useRef<HTMLDivElement>(null);
  const [isMouseEntered, setIsMouseEntered] = useState(false);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = containerRef.current;
    if (!el) return;
    const { left, top, width, height } = el.getBoundingClientRect();
    const relX = e.clientX - left;
    const relY = e.clientY - top;
    const x = Math.max(-18, Math.min(18, (relX - width / 2) / tiltDivisor));
    const y = Math.max(-18, Math.min(18, (relY - height / 2) / tiltDivisor));
    el.style.transform = `rotateY(${x.toFixed(2)}deg) rotateX(${(-y).toFixed(2)}deg) scale3d(1.015, 1.015, 1.015)`;

    if (sheenRef.current) {
      const px = (relX / width) * 100;
      const py = (relY / height) * 100;
      sheenRef.current.style.background = `radial-gradient(circle at ${px.toFixed(1)}% ${py.toFixed(1)}%, rgba(214, 161, 91, 0.16), transparent 62%)`;
      sheenRef.current.style.opacity = '1';
    }
  };

  const handleMouseEnter = () => {
    setIsMouseEntered(true);
  };

  const handleMouseLeave = () => {
    setIsMouseEntered(false);
    if (containerRef.current) {
      containerRef.current.style.transform =
        'rotateY(0deg) rotateX(0deg) scale3d(1, 1, 1)';
    }
    if (sheenRef.current) {
      sheenRef.current.style.opacity = '0';
    }
  };

  return (
    <MouseEnterContext.Provider value={[isMouseEntered, setIsMouseEntered]}>
      <div
        className={`flex items-stretch justify-center ${containerClassName}`}
        style={{ perspective: '1000px' }}
      >
        <div
          ref={containerRef}
          onMouseEnter={handleMouseEnter}
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          className={`relative w-full transition-transform duration-200 ease-out will-change-transform ${className}`}
          style={{ transformStyle: 'preserve-3d' }}
        >
          <div
            ref={sheenRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 rounded-[inherit] opacity-0 transition-opacity duration-200"
          />
          {children}
        </div>
      </div>
    </MouseEnterContext.Provider>
  );
}

export interface CardBodyProps {
  children: React.ReactNode;
  className?: string;
}

export function CardBody({ children, className = '' }: CardBodyProps) {
  return (
    <div
      className={`h-full w-full [transform-style:preserve-3d] [&>*]:[transform-style:preserve-3d] ${className}`}
    >
      {children}
    </div>
  );
}

export interface CardItemProps extends React.HTMLAttributes<HTMLElement> {
  as?: 'div' | 'p' | 'span' | 'h3' | 'article' | 'a';
  children: React.ReactNode;
  className?: string;
  translateX?: number | string;
  translateY?: number | string;
  translateZ?: number | string;
  rotateX?: number | string;
  rotateY?: number | string;
  rotateZ?: number | string;
}

export function CardItem({
  as: Tag = 'div',
  children,
  className = '',
  translateX = 0,
  translateY = 0,
  translateZ = 0,
  rotateX = 0,
  rotateY = 0,
  rotateZ = 0,
  style,
  ...rest
}: CardItemProps) {
  const ref = useRef<HTMLElement>(null);
  const [isMouseEntered] = useMouseEnter();

  useEffect(() => {
    if (!ref.current) return;
    if (isMouseEntered) {
      const zVal = typeof translateZ === 'number' ? Math.round(translateZ * 1.45) : translateZ;
      ref.current.style.transform = `translateX(${translateX}px) translateY(${translateY}px) translateZ(${zVal}px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) rotateZ(${rotateZ}deg)`;
    } else {
      ref.current.style.transform =
        'translateX(0px) translateY(0px) translateZ(0px) rotateX(0deg) rotateY(0deg) rotateZ(0deg)';
    }
  }, [
    isMouseEntered,
    translateX,
    translateY,
    translateZ,
    rotateX,
    rotateY,
    rotateZ,
  ]);

  return (
    <Tag
      ref={ref as never}
      className={`transition-transform duration-200 ease-out will-change-transform ${className}`}
      style={style}
      {...rest}
    >
      {children}
    </Tag>
  );
}

export function useMouseEnter() {
  const context = useContext(MouseEnterContext);
  if (context === undefined) {
    throw new Error('useMouseEnter must be used within a CardContainer');
  }
  return context;
}
