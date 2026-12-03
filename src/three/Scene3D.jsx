import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  createLinkObject,
  createNodeObject,
  createParticle,
  disposeObject,
} from './geometry.js';
import { docWorldRadius, unmapPosition, worldNodes } from '../lib/sceneMap.js';

const BG = 0x0b0e14;

export default function Scene3D({
  doc,
  selectedId,
  onSelect,
  onMoveNode,
  playing,
  presentation,
  fitSignal,
  apiRef,
  tool = 'select',
}) {
  const hostRef = useRef(null);
  const labelRef = useRef(null);
  const playingRef = useRef(playing);
  const selectedRef = useRef(selectedId);
  const presentationRef = useRef(presentation);
  const dragRef = useRef(null);
  const focusRef = useRef(null);
  const nodeObjsRef = useRef(new Map());
  const baseRef = useRef(null);
  const toolRef = useRef(tool);
  const propsRef = useRef({ onSelect, onMoveNode });
  const docRef = useRef(doc);

  playingRef.current = playing;
  selectedRef.current = selectedId;
  presentationRef.current = presentation;
  toolRef.current = tool;
  propsRef.current = { onSelect, onMoveNode };
  docRef.current = doc;

  /* ------------------------------ setup ------------------------------ */
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.domElement.className = 'scene-canvas';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(BG);
    scene.fog = new THREE.Fog(BG, 30, 95);

    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 400);
    camera.position.set(16, 15, 20);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minDistance = 4;
    controls.maxDistance = 90;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.target.set(0, 0.8, 0);

    const hemi = new THREE.HemisphereLight(0xbfd4ff, 0x0a0f18, 1.05);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(10, 18, 12);
    key.castShadow = false;
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x7c9cff, 1.4);
    rim.position.set(-12, 9, -14);
    scene.add(rim);
    const warm = new THREE.PointLight(0xff8a5c, 30, 40, 2);
    warm.position.set(-8, 6, 8);
    scene.add(warm);

    const grid = new THREE.GridHelper(70, 70, 0x26344c, 0x151d29);
    grid.position.y = -0.02;
    grid.material.transparent = true;
    grid.material.opacity = 0.75;
    scene.add(grid);

    const base = new THREE.Group();
    scene.add(base);
    baseRef.current = base;

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.012, 8, 96),
      new THREE.MeshBasicMaterial({ color: 0x2b3850, transparent: true, opacity: 0.5 }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.005;
    scene.add(ring);

    const selRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.9, 0.03, 10, 64),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, toneMapped: false }),
    );
    selRing.rotation.x = -Math.PI / 2;
    selRing.position.y = 0.09;
    selRing.visible = false;
    scene.add(selRing);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hitPoint = new THREE.Vector3();

    const pick = (event) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects([...nodeObjsRef.current.values()], true);
      for (const hit of hits) {
        let obj = hit.object;
        while (obj && !obj.userData?.nodeId) obj = obj.parent;
        if (obj?.userData?.nodeId) return { id: obj.userData.nodeId, object: obj };
      }
      return null;
    };

    const onPointerDown = (event) => {
      if (event.button !== 0) return;
      const hit = pick(event);
      if (!hit) return;
      propsRef.current.onSelect(hit.id);
      if (toolRef.current === 'link') return;
      controls.enabled = false;
      const obj = nodeObjsRef.current.get(hit.id);
      dragRef.current = { id: hit.id, obj, moved: false, x: event.clientX, y: event.clientY };
      renderer.domElement.setPointerCapture?.(event.pointerId);
    };

    const onPointerMove = (event) => {
      const drag = dragRef.current;
      if (!drag) return;
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 2) drag.moved = true;
      if (!drag.moved) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      if (raycaster.ray.intersectPlane(plane, hitPoint)) {
        drag.obj.position.x = hitPoint.x;
        drag.obj.position.z = hitPoint.z;
      }
    };

    const onPointerUp = () => {
      const drag = dragRef.current;
      if (!drag) return;
      dragRef.current = null;
      controls.enabled = true;
      if (drag.moved) {
        const pos = unmapPosition(docRef.current, drag.obj.position.x, drag.obj.position.z);
        propsRef.current.onMoveNode(drag.id, pos.x, pos.y);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const resize = () => {
      const w = host.clientWidth || 1;
      const h = host.clientHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    const startedAt = performance.now();
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const t = (performance.now() - startedAt) / 1000;
      const nodeObjs = nodeObjsRef.current;
      nodeObjs.forEach((obj) => {
        const spinners = obj.userData.spinners;
        if (spinners) {
          spinners.forEach((s) => {
            if (s.axis === 'z') s.mesh.rotation.z = t * s.speed;
            else s.mesh.rotation.y = t * s.speed;
          });
        }
        if (obj.userData.float) {
          obj.position.y = Math.sin(t * 0.9 + obj.position.x) * 0.05;
        }
      });

      const sel = selectedRef.current;
      if (sel && nodeObjs.has(sel)) {
        const obj = nodeObjs.get(sel);
        selRing.visible = true;
        selRing.position.set(obj.position.x, 0.09, obj.position.z);
        const s = 1 + Math.sin(t * 3) * 0.035;
        selRing.scale.setScalar(s);
      } else {
        selRing.visible = false;
      }

      const focus = focusRef.current;
      if (focus) {
        const k = 0.075;
        controls.target.lerp(focus.target, k);
        camera.position.lerp(focus.camera, k);
        focus.weight -= 0.012;
        if (focus.weight <= 0) focusRef.current = null;
      }

      const pres = presentationRef.current;
      if (pres?.active && pres.nodeId && nodeObjs.has(pres.nodeId)) {
        const obj = nodeObjs.get(pres.nodeId);
        const pulse = 1.15 + Math.sin(t * 2.6) * 0.13;
        obj.scale.setScalar(pulse);
        nodeObjs.forEach((o, id) => {
          if (id !== pres.nodeId) o.scale.setScalar(0.94);
        });
      } else {
        nodeObjs.forEach((o) => {
          if (o.scale.x !== 1) o.scale.setScalar(1);
        });
      }

      controls.update();
      renderer.render(scene, camera);
    };
    loop();

    apiRef.current = {
      getCanvas: () => renderer.domElement,
      fit: () => {
        const r = docWorldRadius(docRef.current);
        controls.target.set(0, 0.8, 0);
        camera.position.set(r * 0.85, r * 0.95, r * 1.05);
        controls.update();
      },
      scene,
      camera,
      controls,
    };

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      disposeObject(scene);
      renderer.dispose();
      if (renderer.domElement.parentElement === host) host.removeChild(renderer.domElement);
      apiRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* --------------------------- build diagram --------------------------- */
  const structure =
    doc.nodes
      .map((n) => `${n.id}:${n.type}:${n.color}:${n.label}:${n.x}:${n.y}`)
      .join('|') + doc.links.map((l) => `${l.id}:${l.from}:${l.to}`).join('|');

  useEffect(() => {
    const base = baseRef.current;
    const labels = labelRef.current;
    if (!base || !labels) return;

    while (base.children.length) {
      const child = base.children[0];
      base.remove(child);
      disposeObject(child);
    }
    labels.innerHTML = '';
    nodeObjsRef.current.clear();

    const mapped = worldNodes(docRef.current);
    const byId = new Map(mapped.map((n) => [n.id, n]));

    mapped.forEach((n) => {
      const obj = createNodeObject(THREE, n);
      obj.position.set(n.wx, 0, n.wz);
      if (n.ghost) obj.scale.setScalar(0.72);
      base.add(obj);
      nodeObjsRef.current.set(n.id, obj);

      if (n.ghost) return;
      const el = document.createElement('div');
      el.className = 'scene-label';
      const dot = document.createElement('span');
      dot.className = 'scene-label-dot';
      dot.style.background = n.color;
      const text = document.createElement('span');
      text.textContent = n.label;
      el.append(dot, text);
      labels.appendChild(el);
      el.dataset.nodeId = n.id;
    });

    (docRef.current.links || []).forEach((l) => {
      const a = byId.get(l.from);
      const b = byId.get(l.to);
      if (!a || !b) return;
      const link = createLinkObject(THREE, { x: a.wx, z: a.wz }, { x: b.wx, z: b.wz }, a.color);
      base.add(link);
      const curve = link.userData.curve;
      link.userData.particles = [];
      for (let i = 0; i < 3; i += 1) {
        const dot = createParticle(THREE, i === 0 ? 0xffffff : a.color, i === 0 ? 0.065 : 0.05);
        dot.visible = false;
        base.add(dot);
        link.userData.particles.push({ mesh: dot, offset: i / 3, speed: 0.12 + (i % 3) * 0.015 });
      }
    });

    // label projection loop
    let raf = 0;
    const host = hostRef.current;
    const startedAt = performance.now();
    const tmp = new THREE.Vector3();
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const t = (performance.now() - startedAt) / 1000;
      const liveCamera = apiRef.current?.camera;
      if (liveCamera) {
        mapped.forEach((n) => {
          const el = labels.querySelector(`[data-node-id="${n.id}"]`);
          if (!el) return;
          tmp.set(n.wx, 2.05, n.wz).project(liveCamera);
          el.style.transform = `translate(-50%,-50%) translate(${(tmp.x * 0.5 + 0.5) * host.clientWidth}px,${
            (-tmp.y * 0.5 + 0.5) * host.clientHeight
          }px)`;
          el.style.opacity = tmp.z > 1 ? '0' : '1';
        });
      }

      base.children.forEach((child) => {
        const parts = child.userData?.particles;
        if (!parts) return;
        const playingNow = playingRef.current;
        parts.forEach((p) => {
          p.mesh.visible = playingNow;
          if (!playingNow) return;
          const u = (t * p.speed + p.offset) % 1;
          child.userData.curve.getPointAt(u, tmp);
          p.mesh.position.copy(tmp);
        });
      });
    };
    tick();

    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [structure]);

  /* ---------------------------- camera fit ---------------------------- */
  useEffect(() => {
    const api = apiRef.current;
    if (!api) return;
    const r = docWorldRadius(docRef.current);
    const camera = api.camera;
    const controls = api.controls;
    if (!camera || !controls) return;
    controls.target.set(0, 0.8, 0);
    camera.position.set(r * 0.82, r * 0.92, r * 1.0);
    controls.update();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitSignal, doc.id]);

  /* --------------------------- presentation --------------------------- */
  useEffect(() => {
    if (!presentation?.active || !presentation.nodeId) {
      focusRef.current = null;
      return;
    }
    const api = apiRef.current;
    if (!api?.camera || !api?.controls) return;
    const mapped = worldNodes(docRef.current);
    const node = mapped.find((n) => n.id === presentation.nodeId);
    if (!node) return;
    const camera = api.camera;
    const controls = api.controls;
    const dir = new THREE.Vector3()
      .subVectors(camera.position, controls.target)
      .normalize()
      .multiplyScalar(8.5);
    const camTarget = new THREE.Vector3(node.wx + dir.x, 4.2, node.wz + dir.z);
    focusRef.current = {
      target: new THREE.Vector3(node.wx, 0.9, node.wz),
      camera: camTarget,
      weight: 1,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presentation?.nodeId, presentation?.active]);

  return (
    <div className="scene-host" ref={hostRef}>
      <div className="scene-labels" ref={labelRef} />
      <div className="scene-hud">
        <span className="scene-hud-pill">Orbit: drag</span>
        <span className="scene-hud-pill">Zoom: scroll</span>
        <span className="scene-hud-pill">Move: drag node</span>
      </div>
    </div>
  );
}
