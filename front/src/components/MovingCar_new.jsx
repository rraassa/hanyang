import { useLayoutEffect, useRef } from "react";

/** 휠 위치: car_hero.png(717x408) 기준 */
const WHEELS = [
  { name: "front", x: 395.1, y: 264, rx: 24.4, ry: 45.4 },
  { name: "rear", x: 606.7, y: 241.8, rx: 13.5, ry: 33.8 },
];

/**
 * 원본 차량 이미지를 실제로 달리게 합니다.
 * 화면 밖에서 들어와 제자리에 서고, 계속 바퀴를 굴리며 주행합니다.
 * 스크롤하면 앞으로 달려 나가고, 마우스를 올리면 속도를 냅니다.
 */
export default function MovingCar({ src, alt }) {
  const carRef = useRef(null);
  const bodyRef = useRef(null);
  const spinRefs = useRef([]);
  const blurRefs = useRef([]);

  // 화면에서 사라지는 즉시 애니메이션을 멈추도록 useLayoutEffect 사용
  useLayoutEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined;
    const car = carRef.current;
    const body = bodyRef.current;
    let raf = 0;
    let last = performance.now();
    let angle = 0;
    let clock = 0;
    let hover = 0;
    let hoverGoal = 0;
    let scroll = window.scrollY;
    let x = scroll > 40 ? 0 : window.innerWidth * 0.62;
    let speed = 0;

    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      clock += dt;
      hover += (hoverGoal - hover) * (1 - Math.exp(-dt * 4));
      scroll += (window.scrollY - scroll) * (1 - Math.exp(-dt * 7));

      const width = car.offsetWidth || 1;
      // 제자리(0)로 감속하며 들어오고, 스크롤하면 왼쪽 앞으로 전진
      const goal = -scroll * 0.55 - hover * width * 0.05 + Math.sin(clock * 0.5) * width * 0.012;
      const before = x;
      x += (goal - x) * (1 - Math.exp(-dt * 2.1));
      const moved = (before - x) / Math.max(dt, 0.001) / width;
      speed += (1.1 + hover * 1.6 + moved * 3.2 - speed) * (1 - Math.exp(-dt * 8));
      angle -= speed * 230 * dt;

      const depth = Math.max(-0.12, Math.min(0.3, (-x / width) * 0.2));
      car.style.transform = `translate3d(${x}px, ${-x * 0.09}px, 0) scale(${1 + depth})`;
      // 노면 진동과 가속할 때 차체가 들리는 느낌
      const shake = Math.sin(clock * 11) * 0.35 + Math.sin(clock * 17.3) * 0.25;
      const pitch = Math.max(-0.7, Math.min(0.7, moved * 0.35 + hover * 0.25));
      body.style.transform = `translateY(${shake}px) rotate(${pitch}deg)`;
      const blur = Math.min(1, Math.max(0, (Math.abs(speed) - 1.3) / 1.6));
      WHEELS.forEach((_, i) => {
        spinRefs.current[i]?.setAttribute("transform", `rotate(${angle % 360})`);
        blurRefs.current[i]?.setAttribute("opacity", blur);
      });
    };

    const enter = () => {
      hoverGoal = 1;
    };
    const leave = () => {
      hoverGoal = 0;
    };
    raf = requestAnimationFrame(frame);
    car.addEventListener("pointerenter", enter);
    car.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(raf);
      car.removeEventListener("pointerenter", enter);
      car.removeEventListener("pointerleave", leave);
    };
  }, []);

  return (
    <div ref={carRef} className="relative mx-auto w-[80%] will-change-transform">
      <div ref={bodyRef} className="relative" style={{ transformOrigin: "60% 75%" }}>
        <img src={src} alt={alt} className="block w-full object-contain" />
        <svg viewBox="0 0 717 408" className="absolute inset-0 h-full w-full" aria-hidden="true">
          {WHEELS.map(({ name, x, y, rx, ry }, i) => (
            <g key={name} transform={`translate(${x} ${y}) scale(${rx} ${ry})`}>
              <g ref={(el) => { spinRefs.current[i] = el; }}>
                <image href={`/img/wheel_${name}_new.webp`} x="-1" y="-1" width="2" height="2" />
                <image
                  ref={(el) => { blurRefs.current[i] = el; }}
                  href={`/img/wheel_${name}_blur_new.webp`}
                  x="-1" y="-1" width="2" height="2" opacity="0"
                />
              </g>
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}
