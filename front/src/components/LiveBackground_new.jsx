import { useEffect, useRef } from "react";

/**
 * 원본 색감(라벤더·남색·보라)을 그대로 쓰는 전체 화면 WebGL 배경.
 * 비단처럼 흐르는 면 위로, 차가 지나온 길을 따라 빛의 궤적이 흐릅니다.
 * - 마우스: 면과 궤적이 부드럽게 휘어짐
 * - 스크롤·페이지 이동: 궤적이 빨라짐
 * - 클릭: 물결이 퍼짐
 */
const VERTEX = "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";

const FRAGMENT = `precision highp float;
uniform vec2 r,ptr;uniform float t,trav,boost;uniform vec3 shock;
float h1(float n){return fract(sin(n*127.1+3.7)*43758.5453);}
float silk(vec2 p){
 float k=1.;
 for(int i=0;i<5;i++){p+=vec2(sin(p.y*1.35+t*.11*k+float(i)),cos(p.x*1.15-t*.09*k+float(i)*1.7))*.62/k;p=mat2(.8,.6,-.6,.8)*p*1.18;k*=1.22;}
 return sin(p.x*1.1)*.5+sin(p.y*.9+p.x*.4)*.5;
}
void main(){
 vec2 p=(gl_FragCoord.xy*2.-r)/r.y;float asp=r.x/r.y;
 vec2 sd=p-shock.xy;float sl=length(sd),ring=sl-shock.z*1.5;
 float wave=exp(-ring*ring*26.)*exp(-shock.z*1.5);p-=sd/(sl+.001)*wave*.09;
 vec2 m=p-ptr;p+=vec2(-m.y,m.x)*.16*exp(-dot(m,m)*1.6);

 // 비단 결: 높이의 기울기로 빛과 그늘을 만듦
 vec2 q=p*.72+vec2(trav*.012,0.);float e=.012;
 float f=silk(q),fx=(silk(q+vec2(e,0.))-f)/e,fy=(silk(q+vec2(0.,e))-f)/e;
 vec3 n=normalize(vec3(-fx,-fy,2.6));
 float dif=dot(n,normalize(vec3(-.45,.7,.75)));
 float spec=pow(max(0.,dot(n,normalize(vec3(-.3,.55,1.)))),26.);
 vec3 c=vec3(.922,.918,.953);
 c=mix(c,vec3(.80,.79,.92),smoothstep(.75,.15,dif)*.85);
 c=mix(c,vec3(.74,.70,.90),smoothstep(.25,.95,f)*.28);
 c=mix(c,vec3(.985,.93,.86),smoothstep(.2,.95,-f)*.42);
 c+=spec*.085;

 // 빛의 궤적: 오른쪽 위 소실점에서 왼쪽 아래로 부채꼴로 펼쳐짐
 float xr=asp+.35,u=(xr-p.x)/(xr+asp);
 if(u>0.){
  float yc=.62-.55*pow(u,1.25)+.05*sin(u*4.+t*.35)+ptr.y*.05*u;
  float w=.05+.95*pow(u,1.35);
  float v=(p.y-yc)/w;
  if(abs(v)<1.){
   const float N=17.;float g=(v*.5+.5)*N,id=floor(g),fr=fract(g)-.5;
   float k=h1(id),off=(h1(id+40.)-.5)*.6;
   float d=abs(fr-off)*2.*w/N;
   float px=2./r.y,th=(.0012+.0035*k)*(.35+u*1.3);
   float line=smoothstep(th+px,th*.2,d),halo=exp(-d*d/(th*th*60.));
   float z=log(u+.06)*.55;
   float ph=fract(z-trav*(.045+.05*k)+k*7.);
   float head=smoothstep(1.,.985,ph)*pow(ph,mix(7.,3.,boost));
   float edge=smoothstep(1.,.6,abs(v))*smoothstep(0.,.1,u)*mix(1.,.38,smoothstep(.42,.68,u)); // 왼쪽 제목 글자를 가리지 않게 옅게
   vec3 col=k<.45?vec3(1.,.66,.08):(k<.75?vec3(.055,.165,.482):vec3(.298,.18,.569));
   float base=.10*line;
   c=mix(c,col,edge*clamp(base+head*(line*.95+halo*.3),0.,1.)*(.7+.3*boost));
  }}
 c+=wave*.06;
 c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/200.;
 gl_FragColor=vec4(c,1.);}`;

export default function LiveBackground() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const gl = canvas.getContext("webgl", { alpha: false, antialias: false });
    if (!gl) return undefined; // 원본 배경색이 그대로 보임

    const program = gl.createProgram();
    [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]].forEach(([type, source]) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.error("[LiveBackground]", gl.getShaderInfoLog(shader));
      }
      gl.attachShader(program, shader);
    });
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      canvas.style.display = "none";
      return undefined;
    }
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, "a");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    const loc = {};
    ["r", "ptr", "t", "trav", "boost", "shock"].forEach((name) => {
      loc[name] = gl.getUniformLocation(program, name);
    });

    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let quality = 1;
    let raf = 0;
    let last = performance.now();
    let slowFrames = 0;
    let lastScroll = window.scrollY;
    const s = { t: 6, trav: 3, boost: 0, px: 3, py: 0, ax: 3, ay: 0, shock: [0, 0, 9] };

    const draw = () => {
      gl.uniform2f(loc.r, canvas.width, canvas.height);
      gl.uniform2f(loc.ptr, s.px, s.py);
      gl.uniform1f(loc.t, s.t);
      gl.uniform1f(loc.trav, s.trav);
      gl.uniform1f(loc.boost, s.boost);
      gl.uniform3f(loc.shock, ...s.shock);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const resize = () => {
      const scale = Math.min(window.devicePixelRatio || 1, 1.5) * quality;
      canvas.width = Math.max(2, Math.round(window.innerWidth * scale));
      canvas.height = Math.max(2, Math.round(window.innerHeight * scale));
      gl.viewport(0, 0, canvas.width, canvas.height);
      draw();
    };
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      const ms = now - last;
      const dt = Math.min(0.05, ms / 1000);
      last = now;
      // 느린 기기에서는 해상도를 자동으로 낮춤
      slowFrames = ms > 26 && ms < 400 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
      if (slowFrames > 40 && quality > 0.4) {
        quality *= 0.75;
        slowFrames = 0;
        resize();
      }
      s.t += dt * (1 + s.boost);
      s.trav += dt * (4 + s.boost * 12);
      s.boost *= Math.exp(-dt * 1.6);
      s.shock[2] += dt;
      const ease = 1 - Math.exp(-dt * 3.5);
      s.px += (s.ax - s.px) * ease;
      s.py += (s.ay - s.py) * ease;
      draw();
    };

    const toScene = (e) => [
      ((e.clientX / window.innerWidth) * 2 - 1) * (window.innerWidth / window.innerHeight),
      1 - (e.clientY / window.innerHeight) * 2,
    ];
    const onMove = (e) => {
      [s.ax, s.ay] = toScene(e);
    };
    const onScroll = () => {
      s.boost = Math.min(1, s.boost + Math.abs(window.scrollY - lastScroll) * 0.0012);
      lastScroll = window.scrollY;
    };
    const onNavigate = () => {
      s.boost = 1;
    };
    const onClick = (e) => {
      if (e.detail) s.shock = [...toScene(e), 0];
    };

    resize();
    window.addEventListener("resize", resize);
    if (!still) {
      raf = requestAnimationFrame(frame);
      window.addEventListener("pointermove", onMove, { passive: true });
      window.addEventListener("scroll", onScroll, { passive: true });
      window.addEventListener("app:navigate", onNavigate);
      window.addEventListener("click", onClick);
    }
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("app:navigate", onNavigate);
      window.removeEventListener("click", onClick);
      gl.deleteProgram(program);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 h-full w-full"
    />
  );
}
