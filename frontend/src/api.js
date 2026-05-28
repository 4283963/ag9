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

function sanitizeBlendShapes(blendShapes) {
  if (!blendShapes) return {};
  const sanitized = {};
  for (const [name, value] of Object.entries(blendShapes)) {
    let val = parseFloat(value);
    if (!isFinite(val) || isNaN(val)) {
      val = 0.0;
    }
    sanitized[name] = Math.max(0.0, Math.min(1.0, val));
  }
  return sanitized;
}

function sanitizeBoneTransforms(boneTransforms) {
  if (!boneTransforms || !Array.isArray(boneTransforms)) return [];
  return boneTransforms.map(bt => {
    const scale = bt.scale ?? [SAFE_BASE_SCALE, SAFE_BASE_SCALE, SAFE_BASE_SCALE];
    const position = bt.position ?? [0, 0, 0];
    const rotation = bt.rotation ?? [0, 0, 0, 1];

    const safeScale = scale.map(s => sanitizeScaleValue(s));

    const safePosition = position.map(p => {
      const val = parseFloat(p);
      return isFinite(val) && !isNaN(val) ? val : 0.0;
    });

    let safeRotation = rotation.map(r => {
      const val = parseFloat(r);
      return isFinite(val) && !isNaN(val) ? val : 0.0;
    });

    const rotSumSq = safeRotation.reduce((sum, r) => sum + r * r, 0);
    if (rotSumSq < 1e-6) {
      safeRotation = [0.0, 0.0, 0.0, 1.0];
    } else {
      const rotNorm = Math.sqrt(rotSumSq);
      safeRotation = safeRotation.map(r => r / rotNorm);
    }

    return {
      boneName: bt.boneName || 'unknown',
      position: safePosition,
      rotation: safeRotation,
      scale: safeScale
    };
  });
}

function sanitizeDeformationResponse(response) {
  if (!response || !response.success) {
    return response;
  }

  const deformation = response.deformation || response;

  return {
    ...response,
    blendShapes: sanitizeBlendShapes(deformation.blendShapes),
    boneTransforms: sanitizeBoneTransforms(deformation.boneTransforms),
    fitParams: sanitizeFitParams(deformation.fitParams)
  };
}

export class APIClient {
  constructor(baseUrl = '') {
    this.baseUrl = baseUrl;
    this.ws = null;
    this.onMessageCallback = null;
  }

  async getClothingList() {
    try {
      const response = await fetch(`${this.baseUrl}/api/clothing`);
      if (!response.ok) throw new Error('Failed to fetch clothing list');
      return await response.json();
    } catch (error) {
      console.warn('Using mock clothing data:', error);
      return this.getMockClothingList();
    }
  }

  getMockClothingList() {
    return [
      { id: 'tshirt-001', name: '经典白色T恤', category: 'tops', emoji: '👕', price: 199, sizes: ['S', 'M', 'L', 'XL'] },
      { id: 'shirt-001', name: '商务衬衫', category: 'tops', emoji: '👔', price: 399, sizes: ['S', 'M', 'L', 'XL'] },
      { id: 'sweater-001', name: '针织毛衣', category: 'tops', emoji: '🧥', price: 499, sizes: ['M', 'L', 'XL'] },
      { id: 'tank-001', name: '运动背心', category: 'tops', emoji: '🎽', price: 129, sizes: ['S', 'M', 'L'] },
      { id: 'jeans-001', name: '修身牛仔裤', category: 'bottoms', emoji: '👖', price: 359, sizes: ['S', 'M', 'L', 'XL'] },
      { id: 'shorts-001', name: '休闲短裤', category: 'bottoms', emoji: '🩳', price: 159, sizes: ['S', 'M', 'L'] },
      { id: 'skirt-001', name: 'A字短裙', category: 'bottoms', emoji: '🩱', price: 259, sizes: ['S', 'M', 'L'] },
      { id: 'pants-001', name: '西裤', category: 'bottoms', emoji: '👖', price: 399, sizes: ['M', 'L', 'XL'] },
      { id: 'dress-001', name: '优雅连衣裙', category: 'dresses', emoji: '👗', price: 599, sizes: ['S', 'M', 'L'] },
      { id: 'dress-002', name: '晚宴礼服', category: 'dresses', emoji: '👗', price: 1299, sizes: ['S', 'M'] },
      { id: 'jacket-001', name: '牛仔外套', category: 'outerwear', emoji: '🧥', price: 699, sizes: ['S', 'M', 'L', 'XL'] },
      { id: 'coat-001', name: '毛呢大衣', category: 'outerwear', emoji: '🧥', price: 1299, sizes: ['M', 'L', 'XL'] },
      { id: 'blazer-001', name: '西装外套', category: 'outerwear', emoji: '🧥', price: 899, sizes: ['S', 'M', 'L'] },
      { id: 'hoodie-001', name: '连帽卫衣', category: 'outerwear', emoji: '🧥', price: 349, sizes: ['S', 'M', 'L', 'XL'] },
    ];
  }

  async calculateDeformation(poseData, clothingId, size = 'M') {
    try {
      const response = await fetch(`${this.baseUrl}/api/calculate-deformation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ poseData, clothingId, size })
      });
      if (!response.ok) throw new Error('Failed to calculate deformation');
      const data = await response.json();
      return sanitizeDeformationResponse(data);
    } catch (error) {
      return this.getMockDeformation(poseData, size);
    }
  }

  getMockDeformation(poseData, size) {
    const sizeMultiplier = {
      'S': 0.9,
      'M': 1.0,
      'L': 1.1,
      'XL': 1.2
    };
    const multiplier = sanitizeScaleValue(sizeMultiplier[size] || 1.0);

    const mockData = {
      success: true,
      clothingId: 'default',
      blendShapes: {
        chest_expand: 0.3 * multiplier,
        waist_tighten: 0.2 * multiplier,
        hip_expand: 0.25 * multiplier,
        shoulder_widen: 0.4 * multiplier,
        arm_length: 0.5 * multiplier
      },
      boneTransforms: [
        { boneName: 'spine', position: [0, 0, 0], rotation: [0, 0, 0, 1], scale: [1, 1, 1] },
        { boneName: 'left_arm', position: [0, 0, 0], rotation: [0, 0, 0, 1], scale: [multiplier, multiplier, multiplier] },
        { boneName: 'right_arm', position: [0, 0, 0], rotation: [0, 0, 0, 1], scale: [multiplier, multiplier, multiplier] }
      ],
      fitParams: {
        chestScale: multiplier,
        waistScale: multiplier * 0.95,
        hipScale: multiplier * 1.05,
        shoulderWidth: multiplier,
        armLength: multiplier
      }
    };

    return sanitizeDeformationResponse(mockData);
  }

  connectWebSocket() {
    return new Promise((resolve, reject) => {
      try {
        const wsUrl = `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/ws/pose-stream`;
        this.ws = new WebSocket(wsUrl);
        
        this.ws.onopen = () => resolve();
        this.ws.onerror = (error) => {
          console.warn('WebSocket connection failed, using HTTP fallback');
          resolve();
        };
        this.ws.onmessage = (event) => {
          if (this.onMessageCallback) {
            try {
              const data = JSON.parse(event.data);
              const sanitizedData = sanitizeDeformationResponse(data);
              this.onMessageCallback(sanitizedData);
            } catch (e) {
              console.warn('WebSocket message parsing error:', e);
            }
          }
        };
      } catch (error) {
        console.warn('WebSocket not available');
        resolve();
      }
    });
  }

  sendPoseData(poseData) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(poseData));
    }
  }

  setOnMessageCallback(callback) {
    this.onMessageCallback = callback;
  }

  disconnect() {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}
