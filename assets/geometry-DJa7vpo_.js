var e=`/* Procedural geometry library. No imports: the same source is inlined into
   exported standalone HTML viewers. Every builder takes THREE as an argument. */

export function createMaterials(THREE, colorHex) {
  const color = new THREE.Color(colorHex || '#6d8cff');
  return {
    color,
    metal: new THREE.MeshStandardMaterial({
      color: 0x1c2434,
      roughness: 0.42,
      metalness: 0.72,
    }),
    dark: new THREE.MeshStandardMaterial({
      color: 0x0f1521,
      roughness: 0.6,
      metalness: 0.45,
    }),
    accent: new THREE.MeshStandardMaterial({
      color,
      roughness: 0.34,
      metalness: 0.4,
      emissive: color.clone().multiplyScalar(0.35),
      emissiveIntensity: 0.55,
    }),
    glow: new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 1.4,
      roughness: 0.3,
      metalness: 0.1,
    }),
    glass: new THREE.MeshStandardMaterial({
      color,
      transparent: true,
      opacity: 0.32,
      roughness: 0.15,
      metalness: 0.2,
      emissive: color.clone().multiplyScalar(0.15),
    }),
    wire: new THREE.MeshBasicMaterial({
      color,
      wireframe: true,
      transparent: true,
      opacity: 0.4,
    }),
  };
}

function addBase(THREE, group, mats) {
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.72, 0.07, 40), mats.dark);
  plinth.position.y = 0.035;
  group.add(plinth);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.61, 0.012, 8, 48), mats.glow);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.075;
  group.add(ring);
}

function gearShape(THREE, teeth, outer, inner) {
  const shape = new THREE.Shape();
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i += 1) {
    const a = i * step;
    const pts = [
      [a, inner],
      [a + step * 0.22, outer],
      [a + step * 0.55, outer],
      [a + step * 0.78, inner],
    ];
    pts.forEach(([angle, radius], j) => {
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      if (i === 0 && j === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    });
  }
  shape.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, 0, 0.13, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  return shape;
}

export function createNodeObject(THREE, node) {
  const group = new THREE.Group();
  const mats = createMaterials(THREE, node.color);
  group.userData.spinners = [];
  group.userData.nodeId = node.id;
  group.userData.kind = node.type;

  addBase(THREE, group, mats);

  switch (node.type) {
    case 'server': {
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.5, 0.72), mats.metal);
      body.position.y = 0.84;
      group.add(body);
      for (let i = 0; i < 4; i += 1) {
        const slot = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.11, 0.03), mats.dark);
        slot.position.set(-0.03, 0.36 + i * 0.26, 0.375);
        group.add(slot);
        const led = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), mats.glow);
        led.position.set(0.38, 0.36 + i * 0.26, 0.38);
        group.add(led);
      }
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.06, 0.76), mats.accent);
      cap.position.y = 1.61;
      group.add(cap);
      break;
    }
    case 'database': {
      for (let i = 0; i < 3; i += 1) {
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.27, 32), mats.metal);
        drum.position.y = 0.25 + i * 0.31;
        group.add(drum);
        const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.025, 32), mats.accent);
        lid.position.y = 0.39 + i * 0.31;
        group.add(lid);
      }
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.92, 12), mats.glow);
      core.position.y = 0.56;
      group.add(core);
      break;
    }
    case 'api': {
      const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.56, 0.34, 6), mats.metal);
      lower.position.y = 0.24;
      group.add(lower);
      const mid = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.2, 6), mats.accent);
      mid.position.y = 0.5;
      mid.rotation.y = Math.PI / 6;
      group.add(mid);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 0.36, 6), mats.metal);
      top.position.y = 0.78;
      top.rotation.y = Math.PI / 6;
      group.add(top);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.018, 8, 48), mats.glow);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.44;
      group.add(ring);
      break;
    }
    case 'gear': {
      const shape = gearShape(THREE, 12, 0.58, 0.45);
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.2,
        bevelEnabled: true,
        bevelSize: 0.018,
        bevelThickness: 0.018,
        bevelSegments: 2,
      });
      geo.center();
      const gear = new THREE.Mesh(geo, mats.accent);
      gear.position.y = 0.72;
      group.add(gear);
      group.userData.spinners.push({ mesh: gear, axis: 'z', speed: 0.5 });
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.28, 16), mats.glow);
      hub.rotation.x = Math.PI / 2;
      hub.position.set(0, 0.72, 0);
      group.add(hub);
      const small = new THREE.Mesh(
        new THREE.ExtrudeGeometry(gearShape(THREE, 8, 0.24, 0.18), {
          depth: 0.12,
          bevelEnabled: true,
          bevelSize: 0.012,
          bevelThickness: 0.012,
          bevelSegments: 1,
        }),
        mats.metal,
      );
      small.geometry.center();
      small.position.set(0.62, 0.5, 0.16);
      group.add(small);
      group.userData.spinners.push({ mesh: small, axis: 'z', speed: -0.8 });
      break;
    }
    case 'cloud': {
      const puffs = [
        [0, 0.15, 0.78, 0.36],
        [-0.34, 0.1, 0.62, 0.3],
        [0.34, 0.08, 0.64, 0.32],
        [0.12, 0.16, 1.0, 0.27],
        [-0.16, 0.02, 0.5, 0.24],
      ];
      puffs.forEach(([x, y, z, r]) => {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 22, 16), mats.accent);
        puff.position.set(x, y, z);
        puff.scale.y = 0.78;
        group.add(puff);
      });
      const shell = new THREE.Mesh(new THREE.SphereGeometry(0.56, 18, 12), mats.wire);
      shell.position.set(0, 0.1, 0.78);
      group.add(shell);
      group.userData.float = true;
      break;
    }
    case 'user': {
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 18), mats.accent);
      head.position.y = 1.16;
      group.add(head);
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.27, 0.38, 8, 18), mats.metal);
      body.position.y = 0.58;
      group.add(body);
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.014, 8, 40), mats.glow);
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 1.24;
      group.add(halo);
      break;
    }
    case 'queue': {
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.06, 0.34), mats.dark);
      base.position.y = 0.2;
      group.add(base);
      for (let i = 0; i < 5; i += 1) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.46 + (i % 2) * 0.16, 0.26), i % 2 ? mats.metal : mats.accent);
        bar.position.set(-0.48 + i * 0.24, 0.48 + (i % 2) * 0.08, 0);
        group.add(bar);
      }
      const rail = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.02, 0.03), mats.glow);
      rail.position.set(0, 0.8, 0.14);
      group.add(rail);
      break;
    }
    case 'decision': {
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.52, 0), mats.accent);
      core.position.y = 0.72;
      group.add(core);
      const frame = new THREE.Mesh(new THREE.OctahedronGeometry(0.61, 0), mats.wire);
      frame.position.y = 0.72;
      group.add(frame);
      group.userData.spinners.push({ mesh: core, axis: 'y', speed: 0.35 });
      group.userData.spinners.push({ mesh: frame, axis: 'y', speed: -0.2 });
      break;
    }
    case 'node':
    default: {
      const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 0), mats.accent);
      core.position.y = 0.72;
      group.add(core);
      const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 0), mats.wire);
      shell.position.y = 0.72;
      group.add(shell);
      group.userData.spinners.push({ mesh: core, axis: 'y', speed: 0.4 });
      group.userData.spinners.push({ mesh: shell, axis: 'y', speed: -0.25 });
      break;
    }
  }

  group.userData.baseY = 0;
  return group;
}

export function createLinkCurve(THREE, from, to, lift) {
  const start = new THREE.Vector3(from.x, 0.1, from.z);
  const end = new THREE.Vector3(to.x, 0.1, to.z);
  const dist = start.distanceTo(end);
  const mid = start.clone().lerp(end, 0.5);
  mid.y = (lift || 0.55) + dist * 0.09;
  return new THREE.QuadraticBezierCurve3(start, mid, end);
}

export function createLinkObject(THREE, from, to, colorHex) {
  const color = new THREE.Color(colorHex || '#7c9cff');
  const curve = createLinkCurve(THREE, from, to);
  const group = new THREE.Group();
  const tube = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 48, 0.022, 6, false),
    new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.9,
      roughness: 0.35,
      metalness: 0.2,
      toneMapped: false,
    }),
  );
  group.add(tube);

  const arrow = new THREE.Mesh(
    new THREE.ConeGeometry(0.085, 0.22, 10),
    new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 1.2,
      toneMapped: false,
    }),
  );
  const t = 0.94;
  arrow.position.copy(curve.getPointAt(t));
  arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), curve.getTangentAt(t).normalize());
  group.add(arrow);
  group.userData.curve = curve;
  group.userData.color = color;
  return group;
}

export function disposeObject(root) {
  root.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => m.dispose());
    }
  });
}

export function createParticle(THREE, colorHex, size) {
  const color = new THREE.Color(colorHex || '#ffffff');
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(size || 0.06, 10, 8),
    new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 2.2,
      toneMapped: false,
    }),
  );
  return mesh;
}
`;export{e as default};