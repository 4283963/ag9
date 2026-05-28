export class UIManager {
  constructor() {
    this.elements = {};
    this.selectedClothing = null;
    this.selectedSize = 'M';
    this.currentCategory = 'tops';
    this.clothingData = [];
    this.callbacks = {};
  }

  init() {
    this.cacheElements();
    this.bindEvents();
  }

  cacheElements() {
    this.elements = {
      btnStart: document.getElementById('btn-start'),
      btnCapture: document.getElementById('btn-capture'),
      btnReset: document.getElementById('btn-reset'),
      btnFullscreen: document.getElementById('btn-fullscreen'),
      cameraStatus: document.getElementById('camera-status'),
      poseStatus: document.getElementById('pose-status'),
      backendStatus: document.getElementById('backend-status'),
      fpsValue: document.getElementById('fps-value'),
      clothingGrid: document.getElementById('clothing-grid'),
      categoryTabs: document.querySelectorAll('.category-tab'),
      sizeButtons: document.querySelectorAll('.size-btn'),
      loadingOverlay: document.getElementById('loading-overlay'),
      rightPanel: document.querySelector('.right-panel'),
      togglePanel: document.getElementById('toggle-panel'),
      photoModal: document.getElementById('photo-modal'),
      photoCanvas: document.getElementById('photo-canvas'),
      btnDownload: document.getElementById('btn-download'),
      btnShare: document.getElementById('btn-share'),
      btnCloseModal: document.getElementById('btn-close-modal'),
      qrModal: document.getElementById('qr-modal'),
      btnCloseQR: document.getElementById('btn-close-qr'),
      shoulderWidth: document.getElementById('shoulder-width'),
      chestSize: document.getElementById('chest-size'),
      waistSize: document.getElementById('waist-size'),
      hipSize: document.getElementById('hip-size'),
      armLength: document.getElementById('arm-length'),
      fitWarning: document.getElementById('fit-warning'),
      fitWarningMessage: document.getElementById('fit-warning-message')
    };
  }

  bindEvents() {
    this.elements.btnStart.addEventListener('click', () => this.handleStartClick());
    this.elements.btnCapture.addEventListener('click', () => this.handleCaptureClick());
    this.elements.btnReset.addEventListener('click', () => this.handleResetClick());
    this.elements.btnFullscreen.addEventListener('click', () => this.handleFullscreenClick());
    
    this.elements.categoryTabs.forEach(tab => {
      tab.addEventListener('click', (e) => this.handleCategoryChange(e.target.dataset.category));
    });

    this.elements.sizeButtons.forEach(btn => {
      btn.addEventListener('click', (e) => this.handleSizeChange(e.target.dataset.size));
    });

    this.elements.togglePanel.addEventListener('click', () => this.toggleRightPanel());

    this.elements.btnDownload.addEventListener('click', () => this.handleDownload());
    this.elements.btnShare.addEventListener('click', () => this.handleShare());
    this.elements.btnCloseModal.addEventListener('click', () => this.closeModal('photoModal'));
    this.elements.btnCloseQR.addEventListener('click', () => this.closeModal('qrModal'));

    document.addEventListener('keydown', (e) => this.handleKeyboard(e));
  }

  setClothingData(data) {
    this.clothingData = data;
    this.renderClothingGrid();
  }

  renderClothingGrid() {
    const filtered = this.clothingData.filter(item => item.category === this.currentCategory);
    this.elements.clothingGrid.innerHTML = filtered.map(item => `
      <div class="clothing-card ${this.selectedClothing === item.id ? 'active' : ''}" data-id="${item.id}">
        <div class="clothing-preview">${item.emoji}</div>
        <div class="clothing-info">
          <div class="clothing-name">${item.name}</div>
          <div class="clothing-price">¥${item.price}</div>
        </div>
      </div>
    `).join('');

    this.elements.clothingGrid.querySelectorAll('.clothing-card').forEach(card => {
      card.addEventListener('click', () => {
        this.selectClothing(card.dataset.id);
      });
    });
  }

  selectClothing(id) {
    this.selectedClothing = id;
    this.renderClothingGrid();
    if (this.callbacks.onClothingChange) {
      const clothing = this.clothingData.find(item => item.id === id);
      this.callbacks.onClothingChange(clothing, this.selectedSize);
    }
  }

  handleCategoryChange(category) {
    this.currentCategory = category;
    this.elements.categoryTabs.forEach(tab => {
      tab.classList.toggle('active', tab.dataset.category === category);
    });
    this.renderClothingGrid();
  }

  handleSizeChange(size) {
    this.selectedSize = size;
    this.elements.sizeButtons.forEach(btn => {
      btn.classList.toggle('active', btn.dataset.size === size);
    });
    if (this.callbacks.onSizeChange) {
      this.callbacks.onSizeChange(size);
    }
  }

  handleStartClick() {
    if (this.callbacks.onToggleCamera) {
      this.callbacks.onToggleCamera();
    }
  }

  handleCaptureClick() {
    if (this.callbacks.onCapture) {
      this.callbacks.onCapture();
    }
  }

  handleResetClick() {
    if (this.callbacks.onReset) {
      this.callbacks.onReset();
    }
  }

  handleFullscreenClick() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen();
    } else {
      document.exitFullscreen();
    }
  }

  updateFitWarning(fitWarning) {
    if (!this.elements.fitWarning || !this.elements.fitWarningMessage) {
      return;
    }

    if (fitWarning && fitWarning.hasWarning) {
      this.elements.fitWarning.classList.remove('hidden');
      this.elements.fitWarningMessage.textContent = fitWarning.message || '当前尺码可能偏小';
    } else {
      this.elements.fitWarning.classList.add('hidden');
    }
  }

  toggleRightPanel() {
    this.elements.rightPanel.classList.toggle('collapsed');
  }

  handleKeyboard(e) {
    switch(e.key) {
      case ' ':
        e.preventDefault();
        this.handleStartClick();
        break;
      case 'f':
        this.handleFullscreenClick();
        break;
      case 'Escape':
        this.closeModal('photoModal');
        this.closeModal('qrModal');
        break;
      case 'ArrowLeft':
      case 'ArrowRight':
        this.navigateClothing(e.key === 'ArrowLeft' ? -1 : 1);
        break;
    }
  }

  navigateClothing(direction) {
    const filtered = this.clothingData.filter(item => item.category === this.currentCategory);
    const currentIndex = filtered.findIndex(item => item.id === this.selectedClothing);
    let newIndex = currentIndex + direction;
    if (newIndex < 0) newIndex = filtered.length - 1;
    if (newIndex >= filtered.length) newIndex = 0;
    if (filtered[newIndex]) {
      this.selectClothing(filtered[newIndex].id);
    }
  }

  setCameraStatus(active) {
    this.elements.cameraStatus.classList.toggle('active', active);
    this.elements.btnStart.classList.toggle('active', active);
  }

  setPoseStatus(active) {
    this.elements.poseStatus.classList.toggle('active', active);
  }

  setBackendStatus(active) {
    this.elements.backendStatus.classList.toggle('active', active);
  }

  updateFPS(fps) {
    this.elements.fpsValue.textContent = Math.round(fps);
  }

  updateMeasurements(measurements) {
    if (!measurements) return;
    this.elements.shoulderWidth.textContent = measurements.shoulderWidth?.toFixed(1) + ' cm' || '--';
    this.elements.chestSize.textContent = measurements.chestSize?.toFixed(1) + ' cm' || '--';
    this.elements.waistSize.textContent = measurements.waistSize?.toFixed(1) + ' cm' || '--';
    this.elements.hipSize.textContent = measurements.hipSize?.toFixed(1) + ' cm' || '--';
    this.elements.armLength.textContent = measurements.armLength?.toFixed(1) + ' cm' || '--';
  }

  showPhotoModal(canvas) {
    const photoCtx = this.elements.photoCanvas.getContext('2d');
    this.elements.photoCanvas.width = canvas.width;
    this.elements.photoCanvas.height = canvas.height;
    photoCtx.drawImage(canvas, 0, 0);
    this.elements.photoModal.classList.remove('hidden');
  }

  closeModal(modalName) {
    this.elements[modalName].classList.add('hidden');
  }

  handleDownload() {
    const link = document.createElement('a');
    link.download = `smart-mirror-${Date.now()}.png`;
    link.href = this.elements.photoCanvas.toDataURL('image/png');
    link.click();
  }

  handleShare() {
    this.closeModal('photoModal');
    this.elements.qrModal.classList.remove('hidden');
  }

  hideLoading() {
    this.elements.loadingOverlay.classList.add('hidden');
  }

  on(event, callback) {
    this.callbacks[event] = callback;
  }
}
