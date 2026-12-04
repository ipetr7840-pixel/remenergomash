(function (global) {
  'use strict';
  const REM = (global.REM = global.REM || {});

  function parseSTL(arrayBuffer) {
    const view = new DataView(arrayBuffer);
    let isBinary = false;
    if (arrayBuffer.byteLength >= 84) {
      const triCount = view.getUint32(80, true);
      if (84 + triCount * 50 === arrayBuffer.byteLength) {
        isBinary = true;
      }
    }

    const positions = [];
    if (isBinary) {
      const triCount = view.getUint32(80, true);
      let offset = 84;
      for (let i = 0; i < triCount; i++) {
        offset += 12; // skip normal
        for (let v = 0; v < 3; v++) {
          positions.push(
            view.getFloat32(offset, true),
            view.getFloat32(offset + 4, true),
            view.getFloat32(offset + 8, true)
          );
          offset += 12;
        }
        offset += 2; // attribute byte count
      }
    } else {
      const text = new TextDecoder('utf-8').decode(arrayBuffer);
      const regex = /vertex\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)/g;
      let m;
      while ((m = regex.exec(text)) !== null) {
        positions.push(parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3]));
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    return { geometry: geo, triangles: Math.floor(positions.length / 9) };
  }

  function parseOBJ(text) {
    const verts = [];
    const positions = [];
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line || line.startsWith('#')) continue;
      const parts = line.split(/\s+/);
      if (parts[0] === 'v' && parts.length >= 4) {
        verts.push([parseFloat(parts[1]), parseFloat(parts[2]), parseFloat(parts[3])]);
      } else if (parts[0] === 'f' && parts.length >= 4) {
        const idx = [];
        for (let k = 1; k < parts.length; k++) {
          let vi = parseInt(parts[k].split('/')[0], 10);
          if (vi < 0) vi = verts.length + vi;
          else vi = vi - 1;
          if (verts[vi]) idx.push(vi);
        }
        for (let t = 1; t < idx.length - 1; t++) {
          const a = verts[idx[0]], b = verts[idx[t]], c = verts[idx[t + 1]];
          positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    return { geometry: geo, triangles: Math.floor(positions.length / 9) };
  }

  function parseDXF(text) {
    const raw = text.split(/\r?\n/).map((l) => l.trim());
    const entities = [];
    let inEntities = false;
    let cur = null;
    let polyPts = [];

    for (let i = 0; i < raw.length - 1; i += 2) {
      const code = raw[i];
      const val = raw[i + 1];
      if (code === '2' && val === 'ENTITIES') {
        inEntities = true;
        continue;
      }
      if (inEntities && code === '0' && val === 'ENDSEC') {
        if (cur) entities.push(cur);
        break;
      }
      if (!inEntities) continue;

      if (code === '0') {
        if (cur) {
          if (cur.type === 'LWPOLYLINE' && polyPts.length) cur.points = polyPts;
          entities.push(cur);
        }
        cur = { type: val };
        polyPts = [];
        continue;
      }
      if (!cur) continue;

      const num = parseFloat(val);
      if (cur.type === 'LINE') {
        if (code === '10') cur.x1 = num;
        else if (code === '20') cur.y1 = num;
        else if (code === '11') cur.x2 = num;
        else if (code === '21') cur.y2 = num;
      } else if (cur.type === 'CIRCLE' || cur.type === 'ARC') {
        if (code === '10') cur.cx = num;
        else if (code === '20') cur.cy = num;
        else if (code === '40') cur.r = num;
        else if (code === '50') cur.startAngle = num;
        else if (code === '51') cur.endAngle = num;
      } else if (cur.type === 'LWPOLYLINE') {
        if (code === '10') polyPts.push({ x: num, y: 0 });
        else if (code === '20' && polyPts.length) polyPts[polyPts.length - 1].y = num;
        else if (code === '70') cur.closed = (parseInt(val, 10) & 1) === 1;
      }
    }
    return entities;
  }

  function LocalFileViewer(stageEl, metaEl) {
    this.stageEl = stageEl;
    this.metaEl = metaEl;
    this.activeRaf = null;
    this.activeRenderer = null;
    this.activeBlobUrl = null;
    this._boundPointerUp = null;
  }

  LocalFileViewer.prototype.dispose = function () {
    if (this.activeRaf) {
      cancelAnimationFrame(this.activeRaf);
      this.activeRaf = null;
    }
    if (this.activeRenderer) {
      this.activeRenderer.dispose();
      this.activeRenderer = null;
    }
    if (this.activeBlobUrl) {
      URL.revokeObjectURL(this.activeBlobUrl);
      this.activeBlobUrl = null;
    }
    if (this._boundPointerUp) {
      window.removeEventListener('pointerup', this._boundPointerUp);
      this._boundPointerUp = null;
    }
    this.stageEl.innerHTML = '';
  };

  LocalFileViewer.prototype.setMeta = function (leftText, rightText) {
    if (!this.metaEl) return;
    this.metaEl.innerHTML = `<span>${leftText}</span><span class="text-blue">${rightText || ''}</span>`;
  };

  LocalFileViewer.prototype.render3DMesh = function (geo, fileName, triangles) {
    if (typeof THREE === 'undefined') {
      this.stageEl.innerHTML = '<div class="mono text-muted" style="padding:20px">Three.js не загружен для 3D-предпросмотра.</div>';
      return;
    }
    const w = this.stageEl.clientWidth || 480;
    const h = this.stageEl.clientHeight || 300;
    const box = geo.boundingBox;
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    geo.translate(-center.x, -center.y, -center.z);
    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const scale = 2.6 / maxDim;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, w / h, 0.05, 100);
    camera.position.set(3.2, 2.3, 3.6);
    camera.lookAt(0, 0, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    this.activeRenderer = renderer;
    this.stageEl.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight(0xcbd5e1, 0.6));
    const d1 = new THREE.DirectionalLight(0xffffff, 1.2);
    d1.position.set(5, 7, 5);
    scene.add(d1);
    const d2 = new THREE.DirectionalLight(0x38bdf8, 0.6);
    d2.position.set(-5, -3, -4);
    scene.add(d2);

    const pivot = new THREE.Group();
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ color: 0xa3b1c2, metalness: 0.78, roughness: 0.34 })
    );
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(geo, 24),
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.38 })
    );
    mesh.add(edges);
    mesh.scale.setScalar(scale);
    pivot.add(mesh);
    scene.add(pivot);

    const grid = new THREE.GridHelper(6, 12, 0x2a3a4d, 0x18202c);
    grid.position.y = -(size.y * scale) * 0.5 - 0.12;
    scene.add(grid);

    let dragging = false;
    let prev = { x: 0, y: 0 };
    renderer.domElement.addEventListener('pointerdown', (e) => {
      dragging = true;
      prev = { x: e.clientX, y: e.clientY };
    });
    renderer.domElement.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      pivot.rotation.y += (e.clientX - prev.x) * 0.01;
      pivot.rotation.x += (e.clientY - prev.y) * 0.01;
      prev = { x: e.clientX, y: e.clientY };
    });
    this._boundPointerUp = () => { dragging = false; };
    window.addEventListener('pointerup', this._boundPointerUp);

    this.setMeta(
      `3D // ${fileName} (${triangles} граней)`,
      `Габарит модели: ${size.x.toFixed(1)} × ${size.y.toFixed(1)} × ${size.z.toFixed(1)} ед.`
    );

    const loop = () => {
      this.activeRaf = requestAnimationFrame(loop);
      if (!dragging) pivot.rotation.y += 0.006;
      renderer.render(scene, camera);
    };
    loop();
  };

  LocalFileViewer.prototype.renderDXF = function (text, fileName) {
    const entities = parseDXF(text);
    const canvas = document.createElement('canvas');
    const w = this.stageEl.clientWidth || 480;
    const h = this.stageEl.clientHeight || 300;
    canvas.width = w * 2;
    canvas.height = h * 2;
    this.stageEl.appendChild(canvas);

    const ctx = canvas.getContext('2d');
    ctx.scale(2, 2);

    // Compute bounds
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    const grow = (x, y) => {
      if (!isFinite(x) || !isFinite(y)) return;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    };

    entities.forEach((e) => {
      if (e.type === 'LINE') { grow(e.x1, e.y1); grow(e.x2, e.y2); }
      else if (e.type === 'CIRCLE' || e.type === 'ARC') {
        grow(e.cx - e.r, e.cy - e.r);
        grow(e.cx + e.r, e.cy + e.r);
      } else if (e.type === 'LWPOLYLINE' && e.points) {
        e.points.forEach((p) => grow(p.x, p.y));
      }
    });

    if (!isFinite(minX)) {
      this.stageEl.innerHTML = '<div class="mono text-muted" style="padding:20px">DXF прочитан, но базовые примитивы (LINE/CIRCLE/ARC/LWPOLYLINE) не обнаружены.</div>';
      this.setMeta(`DXF // ${fileName}`, '0 примитивов');
      return;
    }

    const dx = Math.max(maxX - minX, 1);
    const dy = Math.max(maxY - minY, 1);
    const pad = 28;
    const scale = Math.min((w - pad * 2) / dx, (h - pad * 2) / dy);
    const ox = (w - dx * scale) * 0.5 - minX * scale;
    const oy = (h + dy * scale) * 0.5 + minY * scale;

    const tx = (x) => ox + x * scale;
    const ty = (y) => oy - y * scale;

    // Background technical grid
    ctx.fillStyle = '#0A0D12';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(42, 50, 61, 0.4)';
    ctx.lineWidth = 0.7;
    for (let gx = 0; gx < w; gx += 24) {
      ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke();
    }
    for (let gy = 0; gy < h; gy += 24) {
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
    }

    // Draw DXF entities
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 1.4;
    entities.forEach((e) => {
      ctx.beginPath();
      if (e.type === 'LINE') {
        ctx.moveTo(tx(e.x1), ty(e.y1));
        ctx.lineTo(tx(e.x2), ty(e.y2));
        ctx.stroke();
      } else if (e.type === 'CIRCLE') {
        ctx.arc(tx(e.cx), ty(e.cy), e.r * scale, 0, Math.PI * 2);
        ctx.stroke();
      } else if (e.type === 'ARC') {
        const s = -(e.startAngle || 0) * Math.PI / 180;
        const en = -(e.endAngle || 360) * Math.PI / 180;
        ctx.arc(tx(e.cx), ty(e.cy), e.r * scale, s, en, true);
        ctx.stroke();
      } else if (e.type === 'LWPOLYLINE' && e.points && e.points.length > 1) {
        ctx.moveTo(tx(e.points[0].x), ty(e.points[0].y));
        for (let k = 1; k < e.points.length; k++) {
          ctx.lineTo(tx(e.points[k].x), ty(e.points[k].y));
        }
        if (e.closed) ctx.closePath();
        ctx.stroke();
      }
    });

    // Bounding dimension frame
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(tx(minX), ty(maxY), dx * scale, dy * scale);
    ctx.setLineDash([]);

    this.setMeta(
      `2D DXF // ${fileName} (${entities.length} эл.)`,
      `Контур: ${dx.toFixed(1)} × ${dy.toFixed(1)} мм`
    );
  };

  LocalFileViewer.prototype.previewFile = function (file) {
    this.dispose();
    const ext = (file.name.split('.').pop() || '').toLowerCase();

    if (ext === 'stl') {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const res = parseSTL(e.target.result);
          this.render3DMesh(res.geometry, file.name, res.triangles);
        } catch (err) {
          this.stageEl.innerHTML = '<div class="mono text-muted" style="padding:20px">Ошибка чтения STL файла.</div>';
        }
      };
      reader.readAsArrayBuffer(file);
    } else if (ext === 'obj') {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const res = parseOBJ(e.target.result);
          this.render3DMesh(res.geometry, file.name, res.triangles);
        } catch (err) {
          this.stageEl.innerHTML = '<div class="mono text-muted" style="padding:20px">Ошибка чтения OBJ файла.</div>';
        }
      };
      reader.readAsText(file);
    } else if (ext === 'dxf') {
      const reader = new FileReader();
      reader.onload = (e) => this.renderDXF(e.target.result, file.name);
      reader.readAsText(file);
    } else if (ext === 'svg') {
      const url = URL.createObjectURL(file);
      this.activeBlobUrl = url;
      const img = document.createElement('img');
      img.src = url;
      img.alt = file.name;
      img.style.maxWidth = '92%';
      img.style.maxHeight = '92%';
      img.style.objectFit = 'contain';
      this.stageEl.appendChild(img);
      this.setMeta(`SVG // ${file.name}`, `${(file.size / 1024).toFixed(1)} КБ`);
    } else if (ext === 'pdf') {
      const url = URL.createObjectURL(file);
      this.activeBlobUrl = url;
      const iframe = document.createElement('iframe');
      iframe.src = url;
      iframe.title = file.name;
      this.stageEl.appendChild(iframe);
      this.setMeta(`PDF // ${file.name}`, `${(file.size / 1024).toFixed(1)} КБ`);
    } else {
      this.stageEl.innerHTML = `<div class="mono text-secondary" style="padding:20px;text-align:center">Файл <strong>${file.name}</strong> добавлен в перечень заявки.<br><span class="text-muted">Локальный визуальный предпросмотр поддерживается для .stl, .obj, .dxf, .svg, .pdf.</span></div>`;
      this.setMeta(`FILE // ${file.name}`, `${(file.size / 1024).toFixed(1)} КБ`);
    }
  };

  // Built-in Demo CAD generators so user can verify viewer instantly without local CAD files
  LocalFileViewer.prototype.createDemoSTLFile = function () {
    // Generate ASCII STL of a hexagonal flanged bushing
    const lines = ['solid demo_flange_rem'];
    const addTri = (a, b, c) => {
      lines.push('facet normal 0 0 1', 'outer loop');
      lines.push(`vertex ${a[0]} ${a[1]} ${a[2]}`);
      lines.push(`vertex ${b[0]} ${b[1]} ${b[2]}`);
      lines.push(`vertex ${c[0]} ${c[1]} ${c[2]}`);
      lines.push('endloop', 'endfacet');
    };
    const buildCyl = (r, z0, z1, segs) => {
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2;
        const a1 = ((i + 1) / segs) * Math.PI * 2;
        const x0 = +(Math.cos(a0) * r).toFixed(2), y0 = +(Math.sin(a0) * r).toFixed(2);
        const x1 = +(Math.cos(a1) * r).toFixed(2), y1 = +(Math.sin(a1) * r).toFixed(2);
        addTri([x0, y0, z0], [x1, y1, z0], [x1, y1, z1]);
        addTri([x0, y0, z0], [x1, y1, z1], [x0, y0, z1]);
        addTri([0, 0, z1], [x0, y0, z1], [x1, y1, z1]);
        addTri([0, 0, z0], [x1, y1, z0], [x0, y0, z0]);
      }
    };
    buildCyl(60, 0, 18, 24);
    buildCyl(34, 18, 64, 24);
    buildCyl(22, 64, 92, 6); // hex shoulder
    lines.push('endsolid demo_flange_rem');
    return new File([lines.join('\n')], 'demo-flange-rem.stl', { type: 'model/stl' });
  };

  LocalFileViewer.prototype.createDemoDXFFile = function () {
    const dxf = [
      '0', 'SECTION', '2', 'ENTITIES',
      // Outer flange circle R=75
      '0', 'CIRCLE', '10', '0', '20', '0', '40', '75',
      // Inner bore R=28
      '0', 'CIRCLE', '10', '0', '20', '0', '40', '28',
      // Pitch circle R=54 (represented via 6 bolt holes)
      '0', 'CIRCLE', '10', '54', '20', '0', '40', '7',
      '0', 'CIRCLE', '10', '27', '20', '46.76', '40', '7',
      '0', 'CIRCLE', '10', '-27', '20', '46.76', '40', '7',
      '0', 'CIRCLE', '10', '-54', '20', '0', '40', '7',
      '0', 'CIRCLE', '10', '-27', '20', '-46.76', '40', '7',
      '0', 'CIRCLE', '10', '27', '20', '-46.76', '40', '7',
      // Center crosshairs & keyway
      '0', 'LINE', '10', '-88', '20', '0', '11', '88', '21', '0',
      '0', 'LINE', '10', '0', '20', '-88', '11', '0', '21', '88',
      '0', 'LWPOLYLINE', '70', '1',
      '10', '-6', '20', '26',
      '10', '6', '20', '26',
      '10', '6', '20', '34',
      '10', '-6', '20', '34',
      '0', 'ENDSEC', '0', 'EOF'
    ].join('\n');
    return new File([dxf], 'demo-flange-2d.dxf', { type: 'application/dxf' });
  };

  REM.LocalFileViewer = LocalFileViewer;
})(window);