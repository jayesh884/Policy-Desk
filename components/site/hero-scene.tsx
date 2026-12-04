"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

/**
 * Light-theme 3D backdrop for the portfolio hero:
 * an animated particle wave + slowly floating faceted shapes.
 * Mouse moves the camera (parallax); page scroll drifts the scene.
 * Pauses off-screen / in background tabs; static for reduced motion.
 */
export function HeroScene() {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const small = window.innerWidth < 768;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, small ? 1.5 : 1.75));
    renderer.setClearColor(0x000000, 0);
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xf5f6fb, 14, 34);
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
    camera.position.set(0, 2.2, 13);

    // ── Particle wave ──
    const cols = small ? 70 : 120;
    const rows = small ? 34 : 50;
    const spacing = 0.42;
    const count = cols * rows;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const indigo = new THREE.Color("#171717");
    const sky = new THREE.Color("#a3a3a3");
    const violet = new THREE.Color("#525252");
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const k = (i * rows + j) * 3;
        positions[k] = (i - cols / 2) * spacing;
        positions[k + 1] = 0;
        positions[k + 2] = (j - rows / 2) * spacing;
        const c = indigo.clone().lerp(sky, i / cols).lerp(violet, (j / rows) * 0.35);
        colors[k] = c.r;
        colors[k + 1] = c.g;
        colors[k + 2] = c.b;
      }
    }
    const waveGeo = new THREE.BufferGeometry();
    waveGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    waveGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const waveMat = new THREE.PointsMaterial({ size: small ? 0.07 : 0.06, vertexColors: true, transparent: true, opacity: 0.55, sizeAttenuation: true });
    const wave = new THREE.Points(waveGeo, waveMat);
    wave.position.set(0, -3.2, -4);
    wave.rotation.x = 0.12;
    scene.add(wave);

    // ── Floating faceted shapes ──
    scene.add(new THREE.AmbientLight(0xffffff, 0.9));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(4, 6, 6);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xffffff, 0.6);
    rim.position.set(-6, -2, 3);
    scene.add(rim);

    const shapes: { mesh: THREE.Object3D; base: THREE.Vector3; speed: number; phase: number }[] = [];
    const makeShape = (geo: THREE.BufferGeometry, color: string, pos: [number, number, number], scale: number, speed: number) => {
      const group = new THREE.Group();
      const solid = new THREE.Mesh(
        geo,
        new THREE.MeshStandardMaterial({ color, roughness: 0.25, metalness: 0.15, flatShading: true, transparent: true, opacity: 0.72 }),
      );
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: 0x171717, transparent: true, opacity: 0.35 }));
      group.add(solid, edges);
      group.position.set(...pos);
      group.scale.setScalar(scale);
      scene.add(group);
      shapes.push({ mesh: group, base: new THREE.Vector3(...pos), speed, phase: Math.random() * Math.PI * 2 });
    };
    // Shapes stay at the edges and around the portrait so the headline column stays readable.
    if (small) {
      makeShape(new THREE.IcosahedronGeometry(1, 0), "#d4d4d4", [3.3, 6.4, -4], 0.5, 0.5);
      makeShape(new THREE.OctahedronGeometry(1, 0), "#a3a3a3", [-3.6, -6.2, -4], 0.42, 0.65);
    } else {
      makeShape(new THREE.IcosahedronGeometry(1, 0), "#d4d4d4", [10.4, 4.6, -4], 0.8, 0.5);
      makeShape(new THREE.OctahedronGeometry(1, 0), "#a3a3a3", [-11.2, -2.6, -3], 0.65, 0.65);
      makeShape(new THREE.TorusGeometry(0.8, 0.28, 12, 36), "#737373", [10.6, -3.2, -2], 0.6, 0.4);
      makeShape(new THREE.DodecahedronGeometry(1, 0), "#e5e5e5", [-10.6, 6.2, -6], 0.5, 0.55);
    }

    // ── Interaction ──
    const pointer = { x: 0, y: 0 };
    const target = { x: 0, y: 0 };
    let scrollY = window.scrollY;
    const onPointer = (e: PointerEvent) => {
      target.x = (e.clientX / window.innerWidth) * 2 - 1;
      target.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    const onScroll = () => (scrollY = window.scrollY);
    window.addEventListener("pointermove", onPointer, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });

    const resize = () => {
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(h, 1);
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(mount);
    resize();

    let visible = true;
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting), { threshold: 0 });
    io.observe(mount);

    const clock = new THREE.Clock();
    let raf = 0;
    const pos = waveGeo.getAttribute("position") as THREE.BufferAttribute;

    const renderFrame = (t: number) => {
      // Wave
      for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
          const idx = i * rows + j;
          const x = (i - cols / 2) * spacing;
          const z = (j - rows / 2) * spacing;
          pos.setY(idx, Math.sin(x * 0.35 + t * 0.9) * 0.55 + Math.cos(z * 0.45 + t * 0.7) * 0.45);
        }
      }
      pos.needsUpdate = true;
      // Shapes
      for (const s of shapes) {
        s.mesh.position.y = s.base.y + Math.sin(t * s.speed + s.phase) * 0.45;
        s.mesh.rotation.x = t * 0.18 * s.speed + s.phase;
        s.mesh.rotation.y = t * 0.24 * s.speed;
      }
      // Parallax: camera eases toward the pointer; scroll drifts the whole scene up.
      pointer.x += (target.x - pointer.x) * 0.05;
      pointer.y += (target.y - pointer.y) * 0.05;
      camera.position.x = pointer.x * 1.4;
      camera.position.y = 2.2 - pointer.y * 0.8;
      camera.lookAt(0, 0.4, 0);
      scene.position.y = Math.min(scrollY, 900) * 0.004;
      scene.rotation.y = pointer.x * 0.06;
      renderer.render(scene, camera);
    };

    if (reduced) {
      renderFrame(1.2);
    } else {
      const loop = () => {
        raf = requestAnimationFrame(loop);
        if (!visible || document.hidden) return;
        renderFrame(clock.getElapsedTime());
      };
      loop();
    }

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("scroll", onScroll);
      ro.disconnect();
      io.disconnect();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose?.();
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div ref={mountRef} aria-hidden className="pointer-events-none absolute inset-0 [&>canvas]:h-full [&>canvas]:w-full" />;
}
