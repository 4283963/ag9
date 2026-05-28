import { CameraManager } from './camera.js';
import { PoseDetector } from './poseDetection.js';
import { ThreeRenderer } from './threeRenderer.js';
import { APIClient } from './api.js';
import { UIManager } from './ui.js';

class SmartMirrorApp {
  constructor() {
    this.camera = null;
    this.poseDetector = null;
    this.threeRenderer = null;
    this.api = new APIClient();
    this.ui = new UIManager();
    
    this.isRunning = false;
    this.currentClothing = null;
    this.currentSize = 'M';
    this.lastDeformationParams = null;
    this.lastPoseData = null;
    
    this.frameCount = 0;
    this.lastFpsUpdate = 0;
    this.currentFps = 0;
    
    this.animationFrameId = null;
  }

  async init() {
    try {
      this.ui.init();
      this.setupUICallbacks();

      this.poseDetector = new PoseDetector(document.getElementById('pose-canvas'));
      await this.poseDetector.init();
      this.ui.setPoseStatus(true);

      const container = document.getElementById('three-container');
      this.threeRenderer = new ThreeRenderer(container);
      this.threeRenderer.start();

      const clothingData = await this.api.getClothingList();
      this.ui.setClothingData(clothingData);

      await this.checkBackendConnection();

      this.poseDetector.setOnLandmarksCallback(this.onPoseDetected.bind(this));

      this.api.setOnMessageCallback(this.onWebSocketMessage.bind(this));
      await this.api.connectWebSocket();

      this.ui.hideLoading();
      
      this.startAnimationLoop();
      
      console.log('Smart Mirror initialized successfully');
    } catch (error) {
      console.error('Initialization error:', error);
      alert('系统初始化失败: ' + error.message);
    }
  }

  setupUICallbacks() {
    this.ui.on('onToggleCamera', () => this.toggleCamera());
    this.ui.on('onCapture', () => this.capturePhoto());
    this.ui.on('onReset', () => this.resetPose());
    this.ui.on('onClothingChange', (clothing, size) => this.onClothingChange(clothing, size));
    this.ui.on('onSizeChange', (size) => this.onSizeChange(size));
  }

  async checkBackendConnection() {
    try {
      const response = await fetch('/api/clothing');
      if (response.ok) {
        this.ui.setBackendStatus(true);
      }
    } catch (error) {
      console.warn('Backend not available, using mock data');
    }
  }

  async toggleCamera() {
    if (!this.camera) {
      const videoElement = document.getElementById('video');
      this.camera = new CameraManager(videoElement);
    }

    if (!this.isRunning) {
      try {
        await this.camera.start();
        const { width, height } = this.camera.getVideoDimensions();
        this.poseDetector.resizeCanvas(width, height);
        
        videoElement.classList.remove('hidden');
        this.isRunning = true;
        this.ui.setCameraStatus(true);
        
        this.processFrame();
      } catch (error) {
        alert(error.message);
      }
    } else {
      this.camera.stop();
      videoElement.classList.add('hidden');
      this.isRunning = false;
      this.ui.setCameraStatus(false);
    }
  }

  async processFrame() {
    if (!this.isRunning) return;

    try {
      await this.poseDetector.sendFrame(this.camera.video);
    } catch (error) {
      console.error('Frame processing error:', error);
    }

    requestAnimationFrame(() => this.processFrame());
  }

  async onPoseDetected(landmarks, measurements) {
    this.ui.updateMeasurements(measurements);
    
    const { width, height } = this.camera?.getVideoDimensions() || { width: 1280, height: 720 };
    
    const poseData = {
      landmarks: landmarks.map(lm => ({
        x: lm.x,
        y: lm.y,
        z: lm.z,
        visibility: lm.visibility
      })),
      imageWidth: width,
      imageHeight: height
    };

    this.lastPoseData = poseData;
    this.api.sendPoseData(poseData);

    if (this.currentClothing) {
      const deformation = await this.api.calculateDeformation(
        poseData,
        this.currentClothing.id,
        this.currentSize
      );
      this.lastDeformationParams = deformation;
      this.threeRenderer.updateClothingFromPose(landmarks, deformation);
      this.ui.updateFitWarning(deformation.fitWarning);
    }
  }

  onWebSocketMessage(data) {
    if (data.deformation && this.lastPoseData) {
      this.lastDeformationParams = data.deformation;
      const landmarks = this.poseDetector.getLastLandmarks();
      if (landmarks) {
        this.threeRenderer.updateClothingFromPose(landmarks, data.deformation);
        this.ui.updateFitWarning(data.deformation.fitWarning);
      }
    }
  }

  onClothingChange(clothing, size) {
    this.currentClothing = clothing;
    this.currentSize = size;
    
    if (this.lastPoseData && clothing) {
      this.api.calculateDeformation(
        this.lastPoseData,
        clothing.id,
        size
      ).then(deformation => {
        this.lastDeformationParams = deformation;
        const landmarks = this.poseDetector.getLastLandmarks();
        if (landmarks) {
          this.threeRenderer.updateClothingFromPose(landmarks, deformation);
        }
      });
    }
  }

  onSizeChange(size) {
    this.currentSize = size;
    if (this.currentClothing && this.lastPoseData) {
      this.onClothingChange(this.currentClothing, size);
    }
  }

  resetPose() {
    this.lastPoseData = null;
    this.lastDeformationParams = null;
    this.threeRenderer.targetTransforms = {
      position: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
      rotation: { x: 0, y: 0, z: 0 }
    };
  }

  capturePhoto() {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const { width, height } = this.camera?.getVideoDimensions() || { width: 1280, height: 720 };
    
    canvas.width = width;
    canvas.height = height;

    if (this.camera?.video) {
      ctx.save();
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(this.camera.video, 0, 0, width, height);
      ctx.restore();
    }

    const threeCanvas = this.threeRenderer.capture();
    ctx.globalAlpha = 0.8;
    ctx.drawImage(threeCanvas, 0, 0, width, height);
    ctx.globalAlpha = 1;

    const poseCanvas = document.getElementById('pose-canvas');
    if (poseCanvas) {
      ctx.globalAlpha = 0.5;
      ctx.drawImage(poseCanvas, 0, 0, width, height);
    }

    this.ui.showPhotoModal(canvas);
  }

  startAnimationLoop() {
    const loop = (timestamp) => {
      this.frameCount++;
      
      if (timestamp - this.lastFpsUpdate >= 1000) {
        this.currentFps = this.frameCount * 1000 / (timestamp - this.lastFpsUpdate);
        this.ui.updateFPS(this.currentFps);
        this.frameCount = 0;
        this.lastFpsUpdate = timestamp;
      }

      this.animationFrameId = requestAnimationFrame(loop);
    };
    
    this.animationFrameId = requestAnimationFrame(loop);
  }

  destroy() {
    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
    }
    if (this.camera) {
      this.camera.stop();
    }
    if (this.threeRenderer) {
      this.threeRenderer.destroy();
    }
    this.api.disconnect();
  }
}

const app = new SmartMirrorApp();
window.addEventListener('DOMContentLoaded', () => app.init());
window.addEventListener('beforeunload', () => app.destroy());
