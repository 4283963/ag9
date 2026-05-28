export class PoseDetector {
  constructor(canvasElement) {
    this.canvas = canvasElement;
    this.ctx = canvasElement.getContext('2d');
    this.pose = null;
    this.isInitialized = false;
    this.lastLandmarks = null;
    this.onLandmarksCallback = null;
  }

  async init() {
    try {
      const { Pose, POSE_CONNECTIONS } = await import('@mediapipe/pose');
      const { drawConnectors, drawLandmarks } = await import('@mediapipe/drawing_utils');
      
      this.POSE_CONNECTIONS = POSE_CONNECTIONS;
      this.drawConnectors = drawConnectors;
      this.drawLandmarks = drawLandmarks;

      this.pose = new Pose({
        locateFile: (file) => {
          return `https://cdn.jsdelivr.net/npm/@mediapipe/pose/${file}`;
        }
      });

      this.pose.setOptions({
        modelComplexity: 1,
        smoothLandmarks: true,
        enableSegmentation: false,
        smoothSegmentation: false,
        minDetectionConfidence: 0.5,
        minTrackingConfidence: 0.5
      });

      this.pose.onResults(this.onResults.bind(this));
      this.isInitialized = true;
      return true;
    } catch (error) {
      console.error('Pose detection init error:', error);
      throw new Error('姿态检测模块初始化失败');
    }
  }

  onResults(results) {
    this.ctx.save();
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    
    this.ctx.translate(this.canvas.width, 0);
    this.ctx.scale(-1, 1);

    if (results.poseLandmarks) {
      this.lastLandmarks = results.poseLandmarks;
      
      this.drawConnectors(this.ctx, results.poseLandmarks, this.POSE_CONNECTIONS, {
        color: '#00D4FF',
        lineWidth: 2
      });
      
      this.drawLandmarks(this.ctx, results.poseLandmarks, {
        color: '#8B5CF6',
        lineWidth: 1,
        radius: 3
      });

      if (this.onLandmarksCallback) {
        const measurements = this.calculateMeasurements(results.poseLandmarks);
        this.onLandmarksCallback(results.poseLandmarks, measurements);
      }
    }

    this.ctx.restore();
  }

  calculateMeasurements(landmarks) {
    const getDistance = (p1, p2) => {
      return Math.sqrt(
        Math.pow(p1.x - p2.x, 2) + 
        Math.pow(p1.y - p2.y, 2) + 
        Math.pow(p1.z - p2.z, 2)
      );
    };

    const leftShoulder = landmarks[11];
    const rightShoulder = landmarks[12];
    const leftHip = landmarks[23];
    const rightHip = landmarks[24];
    const leftElbow = landmarks[13];
    const rightElbow = landmarks[14];
    const leftWrist = landmarks[15];
    const rightWrist = landmarks[16];

    const shoulderWidth = getDistance(leftShoulder, rightShoulder);
    
    const leftArmLength = getDistance(leftShoulder, leftElbow) + getDistance(leftElbow, leftWrist);
    const rightArmLength = getDistance(rightShoulder, rightElbow) + getDistance(rightElbow, rightWrist);
    const armLength = (leftArmLength + rightArmLength) / 2;

    const hipWidth = getDistance(leftHip, rightHip);

    const chestPoint = {
      x: (leftShoulder.x + rightShoulder.x) / 2,
      y: (leftShoulder.y + rightShoulder.y) / 2 + shoulderWidth * 0.3,
      z: (leftShoulder.z + rightShoulder.z) / 2
    };
    
    const leftChest = { ...leftShoulder, y: leftShoulder.y + shoulderWidth * 0.3 };
    const rightChest = { ...rightShoulder, y: rightShoulder.y + shoulderWidth * 0.3 };
    const chestSize = getDistance(leftChest, rightChest) * 2;

    const waistPoint = {
      x: (leftHip.x + rightHip.x) / 2,
      y: (leftHip.y + rightHip.y) / 2,
      z: (leftHip.z + rightHip.z) / 2
    };
    const waistSize = hipWidth * 1.5;
    const hipSize = hipWidth * 2;

    return {
      shoulderWidth: shoulderWidth * 100,
      chestSize: chestSize * 100,
      waistSize: waistSize * 100,
      hipSize: hipSize * 100,
      armLength: armLength * 100
    };
  }

  async sendFrame(videoElement) {
    if (!this.pose || !this.isInitialized) return;
    await this.pose.send({ image: videoElement });
  }

  setOnLandmarksCallback(callback) {
    this.onLandmarksCallback = callback;
  }

  getLastLandmarks() {
    return this.lastLandmarks;
  }

  resizeCanvas(width, height) {
    this.canvas.width = width;
    this.canvas.height = height;
  }
}
