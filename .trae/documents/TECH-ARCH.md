
## 1. 架构设计

```mermaid
graph TB
    subgraph "前端层 (Browser)"
        A["HTML5 Canvas 摄像头画面"]
        B["Three.js 3D渲染引擎"]
        C["UI控制面板 (Vanilla JS)"]
        D["MediaPipe 姿态检测"]
    end
    
    subgraph "后端层 (FastAPI)"
        E["FastAPI Web 服务"]
        F["身形姿态回归模型"]
        G["服装形变计算引擎"]
        H["服装3D模型库"]
    end
    
    D -->|身形关键点数据| E
    E -->|传递至模型| F
    F -->|身形参数| G
    H -->|基础服装网格| G
    G -->|形变系数| B
    A -->|背景画面| B
    C -->|用户交互| E
```

## 2. 技术描述

- **前端技术栈**: 
  - HTML5 Canvas (摄像头画面渲染)
  - Three.js (3D服装渲染)
  - MediaPipe Pose (浏览器端姿态检测)
  - Vanilla JavaScript (原生JS，无框架)
  - TailwindCSS 3 (样式)
  - Vite (构建工具)

- **后端技术栈**:
  - Python 3.10+
  - FastAPI (Web API框架)
  - MediaPipe / OpenCV (计算机视觉)
  - NumPy / SciPy (数值计算)
  - Uvicorn (ASGI服务器)

- **3D资产**:
  - GLB/GLTF格式服装模型
  - PBR材质贴图
  - 预设身形模板

## 3. 目录结构

```
ag9/
├── frontend/
│   ├── index.html
│   ├── src/
│   │   ├── main.js
│   │   ├── camera.js       # 摄像头管理
│   │   ├── poseDetection.js # 姿态检测
│   │   ├── threeRenderer.js # Three.js渲染
│   │   ├── api.js          # API通信
│   │   └── ui.js           # UI交互
│   ├── styles/
│   │   └── main.css
│   ├── public/
│   │   └── models/         # 3D服装模型
│   └── package.json
├── backend/
│   ├── main.py
│   ├── models/
│   │   ├── pose_estimator.py
│   │   └── clothing_deformer.py
│   ├── api/
│   │   └── routes.py
│   ├── utils/
│   │   └── mesh_utils.py
│   ├── data/
│   │   └── clothing_models/
│   └── requirements.txt
└── .trae/
    └── documents/
```

## 4. API 定义

### 4.1 计算服装形变系数

**POST** `/api/calculate-deformation`

请求体:
```typescript
interface PoseData {
  landmarks: Array<{
    x: number;
    y: number;
    z: number;
    visibility: number;
  }>;
  imageWidth: number;
  imageHeight: number;
}

interface DeformationRequest {
  poseData: PoseData;
  clothingId: string;
  size: 'S' | 'M' | 'L' | 'XL';
}
```

响应体:
```typescript
interface DeformationResponse {
  success: boolean;
  clothingId: string;
  blendShapes: Record<string, number>;
  boneTransforms: Array<{
    boneName: string;
    position: [number, number, number];
    rotation: [number, number, number, number];
    scale: [number, number, number];
  }>;
  fitParams: {
    chestScale: number;
    waistScale: number;
    hipScale: number;
    shoulderWidth: number;
    armLength: number;
  };
}
```

### 4.2 获取服装列表

**GET** `/api/clothing`

响应体:
```typescript
interface ClothingItem {
  id: string;
  name: string;
  category: 'tops' | 'bottoms' | 'dresses' | 'outerwear';
  thumbnail: string;
  modelUrl: string;
  availableSizes: string[];
  price: number;
}
```

### 4.3 WebSocket 实时流

**WS** `/ws/pose-stream`

用于实时传输姿态数据和接收形变参数，实现低延迟的服装跟随效果。

## 5. 数据模型

### 5.1 身形参数模型

```mermaid
erDiagram
    BODY_MEASUREMENTS {
        float height
        float chest_circumference
        float waist_circumference
        float hip_circumference
        float shoulder_width
        float arm_length
        float inseam
    }
    
    POSE_LANDMARKS {
        array landmarks_3d
        float confidence
        timestamp captured_at
    }
    
    CLOTHING_MODEL {
        string id PK
        string name
        string category
        string model_path
        json blend_shape_targets
        json skeleton_rig
    }
    
    DEFORMATION_CACHE {
        string id PK
        string body_hash
        string clothing_id FK
        json deformation_params
        timestamp created_at
    }
```

## 6. 关键技术实现

### 6.1 姿态检测流程
1. 浏览器通过 getUserMedia 获取摄像头视频流
2. MediaPipe Pose 在浏览器端实时检测 33 个人体关键点
3. 关键点数据通过 WebSocket 发送至 FastAPI 后端
4. 后端模型根据关键点计算身形参数

### 6.2 服装形变算法
1. 使用 LBS (Linear Blend Skinning) 实现骨骼驱动形变
2. Blend Shape 实现肌肉/脂肪等细节形变
3. 基于身形测量值的比例缩放算法
4. 碰撞检测防止服装穿透身体

### 6.3 Three.js 渲染管线
1. OrthographicCamera 正交相机匹配摄像头视角
2. WebGLRenderTarget 实现摄像头画面与3D服装合成
3. ShaderMaterial 实现布料质感与光影匹配
4. PostProcessing 实现 bloom 和色彩校正

### 6.4 性能优化策略
- WebWorker 处理姿态检测数据
- 帧率自适应 (30-60fps)
- 模型 LOD (Level of Detail)
- 形变参数插值平滑
