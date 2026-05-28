export class CameraManager {
  constructor(videoElement) {
    this.video = videoElement;
    this.stream = null;
    this.isRunning = false;
  }

  async start() {
    try {
      const constraints = {
        video: {
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          facingMode: 'user'
        }
      };

      this.stream = await navigator.mediaDevices.getUserMedia(constraints);
      this.video.srcObject = this.stream;
      
      await new Promise((resolve) => {
        this.video.onloadedmetadata = () => {
          resolve();
        };
      });

      this.video.play();
      this.isRunning = true;
      return true;
    } catch (error) {
      console.error('Camera access error:', error);
      throw new Error('无法访问摄像头，请检查权限设置');
    }
  }

  stop() {
    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
      this.stream = null;
      this.isRunning = false;
    }
  }

  getVideoDimensions() {
    return {
      width: this.video.videoWidth || 1280,
      height: this.video.videoHeight || 720
    };
  }

  captureFrame() {
    const canvas = document.createElement('canvas');
    const { width, height } = this.getVideoDimensions();
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(this.video, 0, 0);
    return canvas;
  }
}
