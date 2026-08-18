import { useEffect, useRef } from 'react';
import './MagicRings.css';

const vertexShader = `void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`;
const fragmentShader = `
precision highp float;
uniform float uTime,uAttenuation,uLineThickness,uBaseRadius,uRadiusStep,uScaleRate,uOpacity,uNoiseAmount,uRotation,uRingGap,uFadeIn,uFadeOut,uMouseInfluence,uHoverAmount,uHoverScale,uParallax,uBurst;
uniform vec2 uResolution,uMouse;uniform vec3 uColor,uColorTwo;uniform int uRingCount;
const float HP=1.5707963;const float CYCLE=3.45;
float fade(float t){return t<uFadeIn?smoothstep(0.0,uFadeIn,t):1.0-smoothstep(uFadeOut,CYCLE-0.2,t);}
float ring(vec2 p,float ri,float cut,float t0,float px){float t=mod(uTime+t0,CYCLE);float r=ri+t/CYCLE*uScaleRate;float d=abs(length(p)-r);float a=atan(abs(p.y),abs(p.x))/HP;float th=max(1.0-a,0.5)*px*uLineThickness;float h=(1.0-smoothstep(th,th*1.5,d))+1.0;d+=pow(cut*a,3.0)*r;return h*exp(-uAttenuation*d)*fade(t);}
void main(){float px=1.0/min(uResolution.x,uResolution.y);vec2 p=(gl_FragCoord.xy-0.5*uResolution.xy)*px;float cr=cos(uRotation),sr=sin(uRotation);p=mat2(cr,-sr,sr,cr)*p;p-=uMouse*uMouseInfluence;float sc=mix(1.0,uHoverScale,uHoverAmount)+uBurst*0.3;p/=sc;vec3 c=vec3(0.0);float rcf=max(float(uRingCount)-1.0,1.0);for(int i=0;i<10;i++){if(i>=uRingCount)break;float fi=float(i);vec2 pr=p-fi*uParallax*uMouse;vec3 rc=mix(uColor,uColorTwo,fi/rcf);c=mix(c,rc,vec3(ring(pr,uBaseRadius+fi*uRadiusStep,pow(uRingGap,fi),i==0?0.0:2.95*fi,px)));}c*=1.0+uBurst*2.0;float n=fract(sin(dot(gl_FragCoord.xy+uTime*100.0,vec2(12.9898,78.233)))*43758.5453);c+=(n-0.5)*uNoiseAmount;gl_FragColor=vec4(c,max(c.r,max(c.g,c.b))*uOpacity);}`;

export interface MagicRingsProps {
  color?: string; colorTwo?: string; ringCount?: number; speed?: number; attenuation?: number;
  lineThickness?: number; baseRadius?: number; radiusStep?: number; scaleRate?: number;
  opacity?: number; blur?: number; noiseAmount?: number; rotation?: number; ringGap?: number;
  fadeIn?: number; fadeOut?: number; followMouse?: boolean; mouseInfluence?: number;
  hoverScale?: number; parallax?: number; clickBurst?: boolean;
}

export function MagicRings({
  color = '#F45378', colorTwo = '#7D3659', ringCount = 5, speed = 0.45,
  attenuation = 13, lineThickness = 1.5, baseRadius = 0.29, radiusStep = 0.105,
  scaleRate = 0.06, opacity = 0.6, blur = 0, noiseAmount = 0.03, rotation = -18,
  ringGap = 1.45, fadeIn = 0.75, fadeOut = 0.55, followMouse = false,
  mouseInfluence = 0.2, hoverScale = 1.08, parallax = 0.03, clickBurst = false,
}: MagicRingsProps) {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    let cancelled = false;
    let dispose = () => {};

    void import('three').then((THREE) => {
      if (cancelled) return;
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try { renderer = new THREE.WebGLRenderer({ alpha: true, powerPreference: 'high-performance' }); } catch { return; }
      if (!renderer.capabilities.isWebGL2) { renderer.dispose(); return; }
      renderer.setClearColor(0x000000, 0);
      mount.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0.1, 10);
      camera.position.z = 1;
      const uniforms = {
        uTime: { value: reducedMotion ? 1.15 : 0 }, uAttenuation: { value: attenuation },
        uResolution: { value: new THREE.Vector2() }, uColor: { value: new THREE.Color(color) },
        uColorTwo: { value: new THREE.Color(colorTwo) }, uLineThickness: { value: lineThickness },
        uBaseRadius: { value: baseRadius }, uRadiusStep: { value: radiusStep }, uScaleRate: { value: scaleRate },
        uRingCount: { value: ringCount }, uOpacity: { value: opacity }, uNoiseAmount: { value: reducedMotion ? 0 : noiseAmount },
        uRotation: { value: rotation * Math.PI / 180 }, uRingGap: { value: ringGap }, uFadeIn: { value: fadeIn },
        uFadeOut: { value: fadeOut }, uMouse: { value: new THREE.Vector2() }, uMouseInfluence: { value: 0 },
        uHoverAmount: { value: 0 }, uHoverScale: { value: hoverScale }, uParallax: { value: parallax }, uBurst: { value: 0 },
      };
      const material = new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, transparent: true });
      const geometry = new THREE.PlaneGeometry(1, 1);
      const quad = new THREE.Mesh(geometry, material);
      scene.add(quad);

      const mouse = new THREE.Vector2();
      const smoothMouse = new THREE.Vector2();
      let hovered = false;
      let hoverAmount = 0;
      let burst = 0;
      let frameId = 0;
      let visible = true;
      let pageVisible = !document.hidden;
      let elapsed = 0;
      let lastTime = performance.now();

      const resize = () => {
        const width = Math.max(1, mount.clientWidth);
        const height = Math.max(1, mount.clientHeight);
        const dpr = Math.min(window.devicePixelRatio, 2);
        renderer.setPixelRatio(dpr);
        renderer.setSize(width, height, false);
        uniforms.uResolution.value.set(width * dpr, height * dpr);
        renderer.render(scene, camera);
      };
      const render = (time: number) => {
        frameId = 0;
        const dt = Math.min(time - lastTime, 100);
        lastTime = time;
        elapsed += dt * 0.001 * speed;
        smoothMouse.lerp(mouse, 0.08);
        hoverAmount += ((hovered ? 1 : 0) - hoverAmount) * 0.08;
        burst *= 0.95;
        uniforms.uTime.value = reducedMotion ? 1.15 : elapsed;
        uniforms.uMouse.value.copy(smoothMouse);
        uniforms.uMouseInfluence.value = followMouse && !reducedMotion ? mouseInfluence : 0;
        uniforms.uHoverAmount.value = reducedMotion ? 0 : hoverAmount;
        uniforms.uBurst.value = clickBurst && !reducedMotion ? burst : 0;
        renderer.render(scene, camera);
        if (!reducedMotion && visible && pageVisible) frameId = requestAnimationFrame(render);
      };
      const start = () => { if (!frameId && visible && pageVisible) frameId = requestAnimationFrame(render); };
      const stop = () => { if (frameId) cancelAnimationFrame(frameId); frameId = 0; };
      const onMove = (event: PointerEvent) => {
        const rect = mount.getBoundingClientRect();
        mouse.set((event.clientX - rect.left) / rect.width - 0.5, -((event.clientY - rect.top) / rect.height - 0.5));
      };
      const onEnter = () => { hovered = true; };
      const onLeave = () => { hovered = false; mouse.set(0, 0); };
      const onClick = () => { burst = 1; };
      const onVisibility = () => { pageVisible = !document.hidden; pageVisible ? start() : stop(); };
      const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; visible ? start() : stop(); });
      const resizeObserver = new ResizeObserver(resize);
      const interactive = followMouse || clickBurst;
      observer.observe(mount); resizeObserver.observe(mount);
      if (interactive) {
        mount.addEventListener('pointermove', onMove);
        mount.addEventListener('pointerenter', onEnter);
        mount.addEventListener('pointerleave', onLeave);
        mount.addEventListener('click', onClick);
      }
      document.addEventListener('visibilitychange', onVisibility);
      resize(); start();

      dispose = () => {
        stop(); observer.disconnect(); resizeObserver.disconnect();
        document.removeEventListener('visibilitychange', onVisibility);
        if (interactive) {
          mount.removeEventListener('pointermove', onMove);
          mount.removeEventListener('pointerenter', onEnter);
          mount.removeEventListener('pointerleave', onLeave);
          mount.removeEventListener('click', onClick);
        }
        geometry.dispose(); material.dispose(); renderer.dispose();
        if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement);
      };
    }).catch(() => {});

    return () => { cancelled = true; dispose(); };
  }, [attenuation, baseRadius, clickBurst, color, colorTwo, fadeIn, fadeOut, followMouse, hoverScale, lineThickness, mouseInfluence, noiseAmount, opacity, parallax, radiusStep, ringCount, ringGap, rotation, scaleRate, speed]);

  return <div ref={mountRef} className="magic-rings" style={blur > 0 ? { filter: `blur(${blur}px)` } : undefined} aria-hidden="true" />;
}
