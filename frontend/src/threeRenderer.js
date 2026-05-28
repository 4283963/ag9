import * as THREE from 'three';

const MIN_SCALE_FACTOR = 0.01;
const SAFE_BASE_SCALE = 1.0;

function sanitizeScaleValue(value) {
  const val = parseFloat(value);
  if (val < MIN_SCALE_FACTOR || val <= 0 || !isFinite(val) || isNaN(val)) {
    return SAFE_BASE_SCALE;
  }
  return val;
}

function sanitizeFitParams(fitParams) {
  if (!fitParams) {
    return {
      chestScale: SAFE_BASE_SCALE,
      waistScale: SAFE_BASE_SCALE,
      hipScale: SAFE_BASE_SCALE,
      shoulderWidth: SAFE_BASE_SCALE,
      armLength: SAFE_BASE_SCALE
    };
  }
  return {
    chestScale: sanitizeScaleValue(fitParams.chestScale ?? SAFE_BASE_SCALE),
    waistScale: sanitizeScaleValue(fitParams.waistScale ?? SAFE_BASE_SCALE),
    hipScale: sanitizeScaleValue(fitParams.hipScale ?? SAFE_BASE_SCALE),
    shoulderWidth: sanitizeScaleValue(fitParams.shoulderWidth ?? SAFE_BASE_SCALE),
    armLength: sanitizeScaleValue(fitParams.armLength ?? SAFE_BASE_SCALE)
  };
}

export class ThreeRenderer {
  constructor(container) {
    this.container = container;
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.clothing = null;
    this.targetTransforms = null;
    this.currentTransforms = null;
    this.animationId = null;
    this.clock = new THREE.Clock();
    
    this.init();
  }

  init() {
    this.scene = new THREE.Scene();
    
    const width = window.innerWidth;
    const height = window.innerHeight;
    
    this.camera = new THREE.OrthographicCamera(
      width / -2, width / 2,
      height / 2, height / -2,
      0.1, 2000
    );
    this.camera.position.z = 1000;

    this.renderer = new THREE.WebGLRenderer({ 
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(window.devicePixelRatio);
    this.renderer.setClearColor(0x000000, 0);
    this.container.appendChild(this.renderer.domElement);

    this.setupLighting();
    this.createPlaceholderClothing();
    
    window.addEventListener('resize', this.onResize.bind(this));
  }

  setupLighting() {
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    this.scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(100, 100, 50);
    this.scene.add(directionalLight);

    const fillLight = new THREE.DirectionalLight(0x88ccff, 0.3);
    fillLight.position.set(-100, 50, 30);
    this.scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xff88cc, 0.2);
    rimLight.position.set(0, -50, -50);
    this.scene.add(rimLight);
  }

  createWarningMaterial() {
    return new THREE.MeshBasicMaterial({
      color: 0xFF3333,
      transparent: true,
      opacity: 0.5,
      wireframe: true,
      wireframeLinewidth: 2
    });
  }

  createWarningMeshes() {
    const group = new THREE.Group();
    group.visible = false;

    const warningMaterial = this.createWarningMaterial();

    const leftArmpitGeo = new THREE.SphereGeometry(18, 16, 16);
    const leftArmpit = new THREE.Mesh(leftArmpitGeo, warningMaterial.clone());
    leftArmpit.position.set(-60, 10, 55);
    leftArmpit.userData.region = 'armpit';
    group.add(leftArmpit);

    const rightArmpitGeo = new THREE.SphereGeometry(18, 16, 16);
    const rightArmpit = new THREE.Mesh(rightArmpitGeo, warningMaterial.clone());
    rightArmpit.position.set(60, 10, 55);
    rightArmpit.userData.region = 'armpit';
    group.add(rightArmpit);

    const waistGeo = new THREE.TorusGeometry(35, 8, 8, 32);
    const waist = new THREE.Mesh(waistGeo, warningMaterial.clone());
    waist.position.set(0, -40, 50);
    waist.rotation.x = Math.PI / 2;
    waist.userData.region = 'waist';
    group.add(waist);

    const chestGeo = new THREE.TorusGeometry(45, 6, 8, 32);
    const chest = new THREE.Mesh(chestGeo, warningMaterial.clone());
    chest.position.set(0, 30, 50);
    chest.rotation.x = Math.PI / 2;
    chest.userData.region = 'chest';
    group.add(chest);

    const hipGeo = new THREE.TorusGeometry(42, 7, 8, 32);
    const hip = new THREE.Mesh(hipGeo, warningMaterial.clone());
    hip.position.set(0, -60, 50);
    hip.rotation.x = Math.PI / 2;
    hip.userData.region = 'hip';
    group.add(hip);

    const shoulderGeo = new THREE.SphereGeometry(15, 16, 16);
    const leftShoulder = new THREE.Mesh(shoulderGeo, warningMaterial.clone());
    leftShoulder.position.set(-55, 65, 50);
    leftShoulder.userData.region = 'shoulder';
    group.add(leftShoulder);

    const rightShoulder = new THREE.Mesh(shoulderGeo, warningMaterial.clone());
    rightShoulder.position.set(55, 65, 50);
    rightShoulder.userData.region = 'shoulder';
    group.add(rightShoulder);

    return group;
  }

  updateFitWarning(fitWarning) {
    if (!fitWarning || !fitWarning.hasWarning) {
      this.fitWarningActive = false;
      this.fitWarningRegions = [];
      if (this.warningMeshes) {
        this.warningMeshes.visible = false;
      }
      return;
    }

    this.fitWarningActive = true;
    this.fitWarningRegions = fitWarning.regions || [];
    
    if (this.warningMeshes) {
      this.warningMeshes.visible = true;
      this.warningMeshes.traverse((child) => {
        if (child.isMesh && child.userData.region) {
          child.visible = this.fitWarningRegions.includes(child.userData.region);
        }
      });
    }
  }

  createPlaceholderClothing() {
    const group = new THREE.Group();
    
    const bodyMaterial = new THREE.MeshPhongMaterial({
      color: 0x00D4FF,
      transparent: true,
      opacity: 0.6,
      shininess: 100,
      side: THREE.DoubleSide,
      emissive: 0x003344,
      emissiveIntensity: 0.3
    });

    const torsoGeometry = new THREE.CylinderGeometry(60, 50, 120, 32);
    const torso = new THREE.Mesh(torsoGeometry, bodyMaterial);
    torso.position.y = 20;
    torso.position.z = 50;
    group.add(torso);

    const leftSleeveGeometry = new THREE.CylinderGeometry(15, 12, 80, 16);
    const leftSleeve = new THREE.Mesh(leftSleeveGeometry, bodyMaterial);
    leftSleeve.position.set(-75, 30, 50);
    leftSleeve.rotation.z = Math.PI / 6;
    group.add(leftSleeve);

    const rightSleeveGeometry = new THREE.CylinderGeometry(15, 12, 80, 16);
    const rightSleeve = new THREE.Mesh(rightSleeveGeometry, bodyMaterial);
    rightSleeve.position.set(75, 30, 50);
    rightSleeve.rotation.z = -Math.PI / 6;
    group.add(rightSleeve);

    const collarGeometry = new THREE.TorusGeometry(40, 8, 8, 32, Math.PI);
    const collar = new THREE.Mesh(collarGeometry, bodyMaterial);
    collar.position.set(0, 80, 50);
    collar.rotation.x = Math.PI / 2;
    group.add(collar);

    const wireframeMaterial = new THREE.MeshBasicMaterial({
      color: 0x8B5CF6,
      wireframe: true,
      transparent: true,
      opacity: 0.3
    });

    group.traverse((child) => {
      if (child.isMesh) {
        const wireframe = new THREE.Mesh(child.geometry, wireframeMaterial);
        wireframe.position.copy(child.position);
        wireframe.rotation.copy(child.rotation);
        wireframe.scale.copy(child.scale);
        group.add(wireframe);
      }
    });

    this.warningMeshes = this.createWarningMeshes();
    group.add(this.warningMeshes);

    this.clothing = group;
    this.scene.add(this.clothing);

    this.fitWarningActive = false;
    this.fitWarningRegions = [];
    this.blinkPhase = 0;
    
    this.currentTransforms = {
      position: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
      rotation: { x: 0, y: 0, z: 0 }
    };
    
    this.targetTransforms = { ...this.currentTransforms };
  }

  updateClothingFromPose(landmarks, deformationParams) {
    if (!landmarks || !this.clothing) return;

    this.updateFitWarning(deformationParams?.fitWarning);

    const safeFitParams = sanitizeFitParams(deformationParams?.fitParams);

    const leftShoulder = landmarks[11];
    const rightShoulder = landmarks[12];
    const leftHip = landmarks[23];
    const rightHip = landmarks[24];

    const width = window.innerWidth;
    const height = window.innerHeight;

    const centerX = (leftShoulder.x + rightShoulder.x) / 2;
    const centerY = (leftShoulder.y + rightShoulder.y) / 2;
    const centerZ = (leftShoulder.z + rightShoulder.z) / 2;

    const safePosition = (value) => {
      const val = parseFloat(value);
      return isFinite(val) && !isNaN(val) ? val : 0;
    };

    this.targetTransforms.position = {
      x: safePosition((0.5 - centerX) * width),
      y: safePosition((0.5 - centerY) * height),
      z: safePosition(50 + centerZ * 100)
    };

    const shoulderDistance = Math.sqrt(
      Math.pow(leftShoulder.x - rightShoulder.x, 2) +
      Math.pow(leftShoulder.y - rightShoulder.y, 2)
    );

    const safeBaseScale = sanitizeScaleValue(shoulderDistance * 3.5);
    const safeChestScale = sanitizeScaleValue(safeFitParams.chestScale);

    this.targetTransforms.scale = {
      x: sanitizeScaleValue(safeBaseScale * safeChestScale),
      y: sanitizeScaleValue(safeBaseScale * 1.2),
      z: sanitizeScaleValue(safeBaseScale)
    };

    const angle = Math.atan2(
      rightShoulder.y - leftShoulder.y,
      rightShoulder.x - leftShoulder.x
    );

    const safeAngle = isFinite(angle) && !isNaN(angle) ? angle : 0;
    this.targetTransforms.rotation = {
      x: 0,
      y: 0,
      z: -safeAngle
    };
  }

  animate() {
    this.animationId = requestAnimationFrame(this.animate.bind(this));
    
    const delta = this.clock.getDelta();
    const lerpFactor = 0.1;
    const time = this.clock.getElapsedTime();

    if (this.clothing && this.targetTransforms) {
      this.clothing.position.x += (this.targetTransforms.position.x - this.clothing.position.x) * lerpFactor;
      this.clothing.position.y += (this.targetTransforms.position.y - this.clothing.position.y) * lerpFactor;
      this.clothing.position.z += (this.targetTransforms.position.z - this.clothing.position.z) * lerpFactor;

      this.clothing.scale.x += (this.targetTransforms.scale.x - this.clothing.scale.x) * lerpFactor;
      this.clothing.scale.y += (this.targetTransforms.scale.y - this.clothing.scale.y) * lerpFactor;
      this.clothing.scale.z += (this.targetTransforms.scale.z - this.clothing.scale.z) * lerpFactor;

      this.clothing.scale.x = sanitizeScaleValue(this.clothing.scale.x);
      this.clothing.scale.y = sanitizeScaleValue(this.clothing.scale.y);
      this.clothing.scale.z = sanitizeScaleValue(this.clothing.scale.z);

      this.clothing.rotation.z += (this.targetTransforms.rotation.z - this.clothing.rotation.z) * lerpFactor;
    }

    if (this.fitWarningActive && this.warningMeshes) {
      const blinkFrequency = 3;
      const blinkValue = (Math.sin(time * blinkFrequency * Math.PI * 2) + 1) / 2;
      const minOpacity = 0.15;
      const maxOpacity = 0.65;
      const currentOpacity = minOpacity + (maxOpacity - minOpacity) * blinkValue;

      this.warningMeshes.traverse((child) => {
        if (child.isMesh && child.material) {
          child.material.opacity = currentOpacity;
          child.material.color.setHex(0xFF3333);
        }
      });
    }

    if (this.clothing) {
      const time = this.clock.getElapsedTime();
      this.clothing.traverse((child) => {
        if (child.isMesh && child.material.wireframe) {
          child.rotation.y = time * 0.1;
        }
      });
    }

    this.renderer.render(this.scene, this.camera);
  }

  start() {
    this.animate();
  }

  stop() {
    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
    }
  }

  onResize() {
    const width = window.innerWidth;
    const height = window.innerHeight;

    this.camera.left = width / -2;
    this.camera.right = width / 2;
    this.camera.top = height / 2;
    this.camera.bottom = height / -2;
    this.camera.updateProjectionMatrix();

    this.renderer.setSize(width, height);
  }

  capture() {
    return this.renderer.domElement;
  }

  destroy() {
    this.stop();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
  }
}
