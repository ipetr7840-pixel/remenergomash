(function (global) {
  'use strict';
  const REM = (global.REM = global.REM || {});

  function SceneEngine(containerEl, options) {
    this.container = containerEl;
    this.options = options || {};
    this.currentAssemblyId = 'shaft-gear';
    this.currentMode = 'pbr'; // pbr | wireframe | explode | thermal
    this.autoRotate = true;
    this.explodeTarget = 0;
    this.explodeValue = 0;
    this.thermalTarget = 0;
    this.thermalValue = 0;

    // Orbit spherical state (custom damped controller, zero external dependency)
    this.target = new THREE.Vector3(0, 0.05, 0);
    this.spherical = { radius: 8.4, theta: 0.72, phi: 1.16 };
    this.targetSpherical = { radius: 8.4, theta: 0.72, phi: 1.16 };

    this.isDragging = false;
    this.pointerDownPos = { x: 0, y: 0 };
    this.lastPointer = { x: 0, y: 0 };
    this.hoveredPart = null;
    this.selectedPart = null;
    this.assembliesCache = {};
    this.clock = new THREE.Clock();

    this.init();
  }

  SceneEngine.prototype.buildStudioEnvMap = function () {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x0f141c);

    // Overhead cool industrial softbox
    const topLight = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 16),
      new THREE.MeshBasicMaterial({ color: 0xe6f0ff, side: THREE.DoubleSide })
    );
    topLight.position.set(0, 8, 0);
    topLight.rotation.x = Math.PI / 2;
    envScene.add(topLight);

    // Warm side accent strip (amber reflection edge)
    const warmStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 4),
      new THREE.MeshBasicMaterial({ color: 0xffc87a, side: THREE.DoubleSide })
    );
    warmStrip.position.set(8, 2, 4);
    warmStrip.lookAt(0, 0, 0);
    envScene.add(warmStrip);

    // Cool steel-blue rim panel
    const blueStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 5),
      new THREE.MeshBasicMaterial({ color: 0x6ecbff, side: THREE.DoubleSide })
    );
    blueStrip.position.set(-8, 3, -5);
    blueStrip.lookAt(0, 0, 0);
    envScene.add(blueStrip);

    const rt = pmrem.fromScene(envScene, 0.04);
    pmrem.dispose();
    return rt.texture;
  };

  SceneEngine.prototype.init = function () {
    const w = this.container.clientWidth || 640;
    const h = this.container.clientHeight || 480;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(38, w / h, 0.1, 100);

    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch (err) {
      this.renderFallback('WebGL недоступен в текущем браузере. Используйте современный браузер с аппаратным ускорением.');
      return;
    }

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.outputEncoding = THREE.sRGBEncoding;

    this.container.appendChild(this.renderer.domElement);

    // Environment & Lighting
    const envMap = this.buildStudioEnvMap();
    this.scene.environment = envMap;
    this.materials = REM.SceneModels.createMaterialLibrary(envMap);

    // Wireframe blueprint material
    this.wireMat = new THREE.MeshBasicMaterial({
      color: 0x101722,
      transparent: true,
      opacity: 0.72,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1
    });

    // Studio light rig
    this.scene.add(new THREE.AmbientLight(0xbccae0, 0.45));

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
    keyLight.position.set(6, 9, 7);
    this.scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x7cc4fa, 0.65);
    fillLight.position.set(-7, 4, -5);
    this.scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xf59e0b, 0.42);
    rimLight.position.set(4, -3, -7);
    this.scene.add(rimLight);

    // Thermal induction internal glow light
    this.thermalLight = new THREE.PointLight(0xff7b00, 0, 8, 1.6);
    this.thermalLight.position.set(0, 0.2, 0.6);
    this.scene.add(this.thermalLight);

    // Technical Reference Grid Floor + Axis Crosshair
    const grid = new THREE.GridHelper(11, 22, 0x2a3a4d, 0x1c2531);
    grid.position.y = -2.25;
    this.scene.add(grid);

    // Blueprint Axis Lines (X amber, Y blue, Z subtle)
    this.axisGroup = new THREE.Group();
    const xMat = new THREE.LineBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.45 });
    const yMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 });
    const xGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-4, -2.24, 0), new THREE.Vector3(4, -2.24, 0)]);
    const zGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, -2.24, -4), new THREE.Vector3(0, -2.24, 4)]);
    this.axisGroup.add(new THREE.Line(xGeo, xMat), new THREE.Line(zGeo, yMat));
    this.scene.add(this.axisGroup);

    // Assembly Pivot
    this.assemblyPivot = new THREE.Group();
    this.scene.add(this.assemblyPivot);

    // Raycaster
    this.raycaster = new THREE.Raycaster();
    this.mouseNDC = new THREE.Vector2(-99, -99);

    this.loadAssembly('shaft-gear');
    this.bindEvents();
    this.animate();
  };

  SceneEngine.prototype.renderFallback = function (msg) {
    const fb = document.createElement('div');
    fb.className = 'scene-fallback';
    fb.textContent = msg;
    this.container.appendChild(fb);
  };

  SceneEngine.prototype.loadAssembly = function (id) {
    if (!REM.ASSEMBLIES[id]) return;
    this.currentAssemblyId = id;
    this.clearSelection();

    while (this.assemblyPivot.children.length > 0) {
      this.assemblyPivot.remove(this.assemblyPivot.children[0]);
    }

    if (!this.assembliesCache[id]) {
      this.assembliesCache[id] = REM.SceneModels.buildAssembly(id, this.materials);
    }
    this.activeAssembly = this.assembliesCache[id];
    this.assemblyPivot.add(this.activeAssembly);

    this.resetCamera();
    this.applyModeState();

    if (typeof this.options.onAssemblyChange === 'function') {
      this.options.onAssemblyChange(REM.ASSEMBLIES[id]);
    }
  };

  SceneEngine.prototype.setMode = function (mode) {
    this.currentMode = mode;
    this.explodeTarget = mode === 'explode' ? 1 : 0;
    this.thermalTarget = mode === 'thermal' ? 1 : 0;
    this.applyModeState();
  };

  SceneEngine.prototype.applyModeState = function () {
    if (!this.activeAssembly) return;
    const isWire = this.currentMode === 'wireframe';

    this.activeAssembly.traverse((obj) => {
      if (obj.isMesh && obj.userData.origMaterial) {
        obj.material = isWire ? this.wireMat : obj.userData.origMaterial;
      }
      if (obj.isLineSegments && obj.userData.isBlueprintEdge) {
        obj.material.color.setHex(0x38bdf8);
        obj.material.opacity = isWire ? 0.85 : 0.0;
      }
      if (obj.name === 'thermalFieldRings') {
        obj.visible = this.currentMode === 'thermal';
      }
    });
    this.refreshHighlight();
  };

  SceneEngine.prototype.setAutoRotate = function (enabled) {
    this.autoRotate = !!enabled;
  };

  SceneEngine.prototype.resetCamera = function () {
    const meta = REM.ASSEMBLIES[this.currentAssemblyId] || REM.ASSEMBLIES['shaft-gear'];
    const pos = new THREE.Vector3(meta.cameraPos[0], meta.cameraPos[1], meta.cameraPos[2]);
    this.target.set(meta.target[0], meta.target[1], meta.target[2]);
    const offset = pos.clone().sub(this.target);
    const radius = offset.length();
    const theta = Math.atan2(offset.x, offset.z);
    const phi = Math.acos(Math.max(-1, Math.min(1, offset.y / radius)));
    this.targetSpherical = { radius: radius, theta: theta, phi: phi };
  };

  SceneEngine.prototype.clearSelection = function () {
    this.selectedPart = null;
    this.hoveredPart = null;
    this.refreshHighlight();
    if (typeof this.options.onPartSelect === 'function') {
      this.options.onPartSelect(null);
    }
  };

  SceneEngine.prototype.refreshHighlight = function () {
    if (!this.activeAssembly) return;
    const isWire = this.currentMode === 'wireframe';

    this.activeAssembly.children.forEach((partGroup) => {
      const isSelected = partGroup === this.selectedPart;
      const isHovered = partGroup === this.hoveredPart;
      const active = isSelected || isHovered;

      partGroup.traverse((obj) => {
        if (obj.isLineSegments && obj.userData.isBlueprintEdge) {
          if (active) {
            obj.material.color.setHex(0xf59e0b);
            obj.material.opacity = isSelected ? 0.95 : 0.72;
          } else {
            obj.material.color.setHex(0x38bdf8);
            obj.material.opacity = isWire ? 0.85 : 0.0;
          }
        }
      });
    });
  };

  SceneEngine.prototype.pickPart = function (clientX, clientY) {
    if (!this.activeAssembly || !this.renderer) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.mouseNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.mouseNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.mouseNDC, this.camera);
    const hits = this.raycaster.intersectObjects(this.activeAssembly.children, true);
    for (let i = 0; i < hits.length; i++) {
      if (hits[i].object && hits[i].object.userData.partRoot) {
        return hits[i].object.userData.partRoot;
      }
    }
    return null;
  };

  SceneEngine.prototype.bindEvents = function () {
    const dom = this.renderer.domElement;

    dom.addEventListener('pointerdown', (e) => {
      this.isDragging = true;
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
      this.lastPointer = { x: e.clientX, y: e.clientY };
      dom.setPointerCapture(e.pointerId);
    });

    dom.addEventListener('pointermove', (e) => {
      if (this.isDragging) {
        const dx = e.clientX - this.lastPointer.x;
        const dy = e.clientY - this.lastPointer.y;
        this.lastPointer = { x: e.clientX, y: e.clientY };
        this.targetSpherical.theta -= dx * 0.0085;
        this.targetSpherical.phi = Math.max(0.28, Math.min(Math.PI - 0.32, this.targetSpherical.phi - dy * 0.0085));
        if (typeof this.options.onPartHover === 'function') {
          this.options.onPartHover(null, e.clientX, e.clientY);
        }
        return;
      }

      const hitPart = this.pickPart(e.clientX, e.clientY);
      if (hitPart !== this.hoveredPart) {
        this.hoveredPart = hitPart;
        dom.style.cursor = hitPart ? 'pointer' : 'grab';
        this.refreshHighlight();
      }
      if (typeof this.options.onPartHover === 'function') {
        this.options.onPartHover(hitPart ? hitPart.userData.partInfo : null, e.clientX, e.clientY);
      }
    });

    dom.addEventListener('pointerup', (e) => {
      const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      this.isDragging = false;
      if (dist < 6) {
        const hitPart = this.pickPart(e.clientX, e.clientY);
        this.selectedPart = hitPart;
        this.refreshHighlight();
        if (typeof this.options.onPartSelect === 'function') {
          this.options.onPartSelect(hitPart ? hitPart.userData.partInfo : null);
        }
      }
    });

    dom.addEventListener('pointerleave', () => {
      this.isDragging = false;
      this.hoveredPart = null;
      this.refreshHighlight();
      if (typeof this.options.onPartHover === 'function') {
        this.options.onPartHover(null, 0, 0);
      }
    });

    dom.addEventListener('wheel', (e) => {
      e.preventDefault();
      const delta = Math.sign(e.deltaY) * 0.55;
      this.targetSpherical.radius = Math.max(4.0, Math.min(13.5, this.targetSpherical.radius + delta));
    }, { passive: false });

    const onResize = () => {
      if (!this.container || !this.renderer) return;
      const w = this.container.clientWidth;
      const h = this.container.clientHeight;
      if (w < 10 || h < 10) return;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };

    if (typeof ResizeObserver !== 'undefined') {
      this.ro = new ResizeObserver(onResize);
      this.ro.observe(this.container);
    } else {
      window.addEventListener('resize', onResize);
    }
  };

  SceneEngine.prototype.animate = function () {
    requestAnimationFrame(() => this.animate());
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const t = this.clock.elapsedTime;

    if (this.autoRotate && !this.isDragging) {
      this.targetSpherical.theta += dt * 0.28;
    }

    // Smooth camera damping
    const damp = 1 - Math.exp(-8.5 * dt);
    this.spherical.radius += (this.targetSpherical.radius - this.spherical.radius) * damp;
    this.spherical.theta += (this.targetSpherical.theta - this.spherical.theta) * damp;
    this.spherical.phi += (this.targetSpherical.phi - this.spherical.phi) * damp;

    const sinPhi = Math.sin(this.spherical.phi);
    this.camera.position.set(
      this.target.x + this.spherical.radius * sinPhi * Math.sin(this.spherical.theta),
      this.target.y + this.spherical.radius * Math.cos(this.spherical.phi),
      this.target.z + this.spherical.radius * sinPhi * Math.cos(this.spherical.theta)
    );
    this.camera.lookAt(this.target);

    // Smooth Exploded-View interpolation
    this.explodeValue += (this.explodeTarget - this.explodeValue) * Math.min(1, dt * 6.5);
    // Smooth Thermal ТВЧ Glow interpolation
    this.thermalValue += (this.thermalTarget - this.thermalValue) * Math.min(1, dt * 4.5);

    if (this.activeAssembly) {
      this.activeAssembly.children.forEach((partGroup) => {
        if (partGroup.userData.basePos && partGroup.userData.explodeOffset) {
          partGroup.position.copy(partGroup.userData.basePos)
            .addScaledVector(partGroup.userData.explodeOffset, this.explodeValue);
        }

        if (partGroup.userData.isThermalTarget) {
          const pulse = 0.88 + 0.12 * Math.sin(t * 4.2);
          const intensity = this.thermalValue * 1.45 * pulse;
          partGroup.traverse((obj) => {
            if (obj.isMesh && obj.userData.origMaterial && obj.userData.origMaterial.emissive) {
              obj.userData.origMaterial.emissive.setHex(0xf56a00);
              obj.userData.origMaterial.emissiveIntensity = intensity;
            }
            if (obj.name === 'thermalFieldRings' && obj.visible) {
              obj.rotation.y = t * 0.8;
              obj.children.forEach((ring, idx) => {
                ring.scale.setScalar(0.96 + 0.05 * Math.sin(t * 5 + idx));
              });
            }
          });
        }
      });
    }

    this.thermalLight.intensity = this.thermalValue * (2.6 + 0.4 * Math.sin(t * 5));

    if (typeof this.options.onTelemetry === 'function') {
      this.options.onTelemetry(this.spherical);
    }

    this.renderer.render(this.scene, this.camera);
  };

  REM.SceneEngine = SceneEngine;
})(window);