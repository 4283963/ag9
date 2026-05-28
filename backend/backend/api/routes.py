from fastapi import APIRouter, WebSocket, WebSocketDisconnect, HTTPException
from pydantic import BaseModel, Field
from typing import List, Dict, Optional
import json
import numpy as np

from ..models.pose_estimator import PoseEstimator, BodyMeasurements
from ..models.clothing_deformer import ClothingDeformer, DeformationParams


router = APIRouter(prefix="/api", tags=["clothing"])

pose_estimator = PoseEstimator()
clothing_deformer = ClothingDeformer()

MIN_SCALE_FACTOR = 0.01
SAFE_BASE_SCALE = 1.0


def sanitize_scale_value(value):
    val = float(value)
    if val < MIN_SCALE_FACTOR or val <= 0 or not (np.isfinite(val)):
        return SAFE_BASE_SCALE
    return val


def sanitize_fit_params(fit_params):
    if not fit_params:
        return {
            'chestScale': SAFE_BASE_SCALE,
            'waistScale': SAFE_BASE_SCALE,
            'hipScale': SAFE_BASE_SCALE,
            'shoulderWidth': SAFE_BASE_SCALE,
            'armLength': SAFE_BASE_SCALE
        }
    return {
        'chestScale': sanitize_scale_value(fit_params.get('chestScale', SAFE_BASE_SCALE)),
        'waistScale': sanitize_scale_value(fit_params.get('waistScale', SAFE_BASE_SCALE)),
        'hipScale': sanitize_scale_value(fit_params.get('hipScale', SAFE_BASE_SCALE)),
        'shoulderWidth': sanitize_scale_value(fit_params.get('shoulderWidth', SAFE_BASE_SCALE)),
        'armLength': sanitize_scale_value(fit_params.get('armLength', SAFE_BASE_SCALE))
    }


def sanitize_blend_shapes(blend_shapes):
    if not blend_shapes:
        return {}
    sanitized = {}
    for name, value in blend_shapes.items():
        val = float(value)
        if not np.isfinite(val):
            val = 0.0
        sanitized[name] = float(np.clip(val, 0.0, 1.0))
    return sanitized


def sanitize_bone_transforms(bone_transforms):
    if not bone_transforms:
        return []
    sanitized = []
    for bt in bone_transforms:
        scale = bt.get('scale', [SAFE_BASE_SCALE, SAFE_BASE_SCALE, SAFE_BASE_SCALE])
        position = bt.get('position', [0, 0, 0])
        rotation = bt.get('rotation', [0, 0, 0, 1])

        safe_scale = [sanitize_scale_value(s) for s in scale]

        safe_position = []
        for p in position:
            val = float(p)
            if not np.isfinite(val):
                val = 0.0
            safe_position.append(val)

        safe_rotation = []
        rot_sum_sq = 0
        for r in rotation:
            val = float(r)
            if not np.isfinite(val):
                val = 0.0
            safe_rotation.append(val)
            rot_sum_sq += val * val

        if rot_sum_sq < 1e-6:
            safe_rotation = [0.0, 0.0, 0.0, 1.0]
        else:
            rot_norm = np.sqrt(rot_sum_sq)
            safe_rotation = [r / rot_norm for r in safe_rotation]

        sanitized.append(BoneTransform(
            boneName=bt.get('boneName', 'unknown'),
            position=safe_position,
            rotation=safe_rotation,
            scale=safe_scale
        ))
    return sanitized


class Landmark(BaseModel):
    x: float
    y: float
    z: float
    visibility: float = 1.0


class PoseData(BaseModel):
    landmarks: List[Landmark]
    imageWidth: int = Field(default=1280)
    imageHeight: int = Field(default=720)


class DeformationRequest(BaseModel):
    poseData: PoseData
    clothingId: str
    size: str = Field(default="M")


class BoneTransform(BaseModel):
    boneName: str
    position: List[float]
    rotation: List[float]
    scale: List[float]


class FitWarning(BaseModel):
    hasWarning: bool = False
    regions: List[str] = []
    severity: float = 0.0
    message: str = ""


class DeformationResponse(BaseModel):
    success: bool
    clothingId: str
    blendShapes: Dict[str, float]
    boneTransforms: List[BoneTransform]
    fitParams: Dict[str, float]
    fitWarning: FitWarning


class ClothingItemResponse(BaseModel):
    id: str
    name: str
    category: str
    emoji: str
    price: float
    sizes: List[str]


@router.get("/clothing", response_model=List[ClothingItemResponse])
async def get_clothing_list():
    try:
        clothing_list = clothing_deformer.get_clothing_list()
        return clothing_list
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/calculate-deformation", response_model=DeformationResponse)
async def calculate_deformation(request: DeformationRequest):
    try:
        landmarks_dict = [lm.model_dump() for lm in request.poseData.landmarks]
        
        body_measurements = pose_estimator.estimate_body_measurements(
            landmarks_dict,
            request.poseData.imageWidth,
            request.poseData.imageHeight
        )
        
        pose_features = pose_estimator.extract_pose_features(landmarks_dict)
        
        deformation = clothing_deformer.calculate_deformation(
            body_measurements,
            request.clothingId,
            request.size,
            pose_features
        )

        safe_fit_params = sanitize_fit_params(deformation.fit_params)
        safe_blend_shapes = sanitize_blend_shapes(deformation.blend_shapes)
        safe_bone_transforms = sanitize_bone_transforms(deformation.bone_transforms)

        fw = deformation.fit_warning
        fit_warning = FitWarning(
            hasWarning=fw.has_warning,
            regions=fw.regions,
            severity=float(fw.severity),
            message=fw.message
        )

        return DeformationResponse(
            success=True,
            clothingId=request.clothingId,
            blendShapes=safe_blend_shapes,
            boneTransforms=safe_bone_transforms,
            fitParams=safe_fit_params,
            fitWarning=fit_warning
        )
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/health")
async def health_check():
    return {"status": "healthy", "service": "smart-mirror-backend"}


@router.websocket("/ws/pose-stream")
async def websocket_pose_stream(websocket: WebSocket):
    await websocket.accept()
    try:
        while True:
            data = await websocket.receive_text()
            try:
                pose_data = json.loads(data)
                
                if 'landmarks' in pose_data:
                    landmarks = pose_data['landmarks']
                    image_width = pose_data.get('imageWidth', 1280)
                    image_height = pose_data.get('imageHeight', 720)
                    clothing_id = pose_data.get('clothingId', 'tshirt-001')
                    size = pose_data.get('size', 'M')
                    
                    body_measurements = pose_estimator.estimate_body_measurements(
                        landmarks, image_width, image_height
                    )
                    
                    pose_features = pose_estimator.extract_pose_features(landmarks)
                    
                    deformation = clothing_deformer.calculate_deformation(
                        body_measurements, clothing_id, size, pose_features
                    )

                    safe_fit_params = sanitize_fit_params(deformation.fit_params)
                    safe_blend_shapes = sanitize_blend_shapes(deformation.blend_shapes)
                    safe_bone_transforms_dicts = []
                    for bt in sanitize_bone_transforms(deformation.bone_transforms):
                        safe_bone_transforms_dicts.append({
                            'boneName': bt.boneName,
                            'position': bt.position,
                            'rotation': bt.rotation,
                            'scale': bt.scale
                        })

                    fw = deformation.fit_warning
                    fit_warning = {
                        'hasWarning': fw.has_warning,
                        'regions': fw.regions,
                        'severity': float(fw.severity),
                        'message': fw.message
                    }

                    response = {
                        "success": True,
                        "deformation": {
                            "blendShapes": safe_blend_shapes,
                            "boneTransforms": safe_bone_transforms_dicts,
                            "fitParams": safe_fit_params,
                            "fitWarning": fit_warning
                        },
                        "measurements": {
                            "height": body_measurements.height,
                            "shoulderWidth": body_measurements.shoulder_width,
                            "chestCircumference": body_measurements.chest_circumference,
                            "waistCircumference": body_measurements.waist_circumference,
                            "hipCircumference": body_measurements.hip_circumference,
                            "armLength": body_measurements.arm_length
                        }
                    }
                    
                    await websocket.send_text(json.dumps(response))
                else:
                    await websocket.send_text(json.dumps({
                        "success": False,
                        "error": "Invalid pose data format"
                    }))
            except json.JSONDecodeError:
                await websocket.send_text(json.dumps({
                    "success": False,
                    "error": "Invalid JSON"
                }))
            except Exception as e:
                await websocket.send_text(json.dumps({
                    "success": False,
                    "error": str(e)
                }))
    except WebSocketDisconnect:
        print("Client disconnected from pose stream")
    except Exception as e:
        print(f"WebSocket error: {e}")
