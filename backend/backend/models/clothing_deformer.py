import numpy as np
from typing import Dict, List, Tuple, Optional
from dataclasses import dataclass, field
from .pose_estimator import BodyMeasurements


@dataclass
class FitWarning:
    has_warning: bool = False
    regions: List[str] = field(default_factory=list)
    severity: float = 0.0
    message: str = ""


@dataclass
class DeformationParams:
    blend_shapes: Dict[str, float] = field(default_factory=dict)
    bone_transforms: List[Dict] = field(default_factory=list)
    fit_params: Dict[str, float] = field(default_factory=dict)
    fit_warning: FitWarning = field(default_factory=FitWarning)


@dataclass
class ClothingModel:
    id: str
    name: str
    category: str
    base_mesh_path: str
    skeleton_rig: Dict[str, List[float]] = field(default_factory=dict)
    blend_shape_targets: List[str] = field(default_factory=list)
    size_chart: Dict[str, Dict[str, float]] = field(default_factory=dict)


class ClothingDeformer:
    MIN_SCALE_FACTOR = 0.01
    SAFE_BASE_SCALE = 1.0
    FABRIC_STRETCH_LIMIT = 1.15
    FIT_WARNING_THRESHOLD = 1.10

    def __init__(self):
        self.size_multipliers = {
            'S': 0.9,
            'M': 1.0,
            'L': 1.1,
            'XL': 1.2,
            'XXL': 1.3
        }
        
        self.standard_measurements = {
            'M': {
                'height': 170,
                'shoulder_width': 38,
                'chest_circumference': 96,
                'waist_circumference': 80,
                'hip_circumference': 94,
                'arm_length': 58,
                'inseam': 78
            }
        }
        
        self.clothing_library = self._init_clothing_library()

    def _init_clothing_library(self) -> Dict[str, ClothingModel]:
        return {
            'tshirt-001': ClothingModel(
                id='tshirt-001',
                name='经典白色T恤',
                category='tops',
                base_mesh_path='data/clothing_models/tshirt.glb',
                skeleton_rig={
                    'spine': [0, 0, 0],
                    'left_arm': [-0.5, 0.2, 0],
                    'right_arm': [0.5, 0.2, 0]
                },
                blend_shape_targets=['chest_expand', 'waist_tighten', 'shoulder_widen', 'arm_length'],
                size_chart={
                    'S': {'chest': 90, 'waist': 76, 'length': 65},
                    'M': {'chest': 96, 'waist': 82, 'length': 68},
                    'L': {'chest': 102, 'waist': 88, 'length': 71},
                    'XL': {'chest': 108, 'waist': 94, 'length': 74}
                }
            ),
            'shirt-001': ClothingModel(
                id='shirt-001',
                name='商务衬衫',
                category='tops',
                base_mesh_path='data/clothing_models/shirt.glb',
                skeleton_rig={
                    'spine': [0, 0, 0],
                    'left_arm': [-0.5, 0.2, 0],
                    'right_arm': [0.5, 0.2, 0],
                    'collar': [0, 0.5, 0]
                },
                blend_shape_targets=['chest_expand', 'waist_tighten', 'shoulder_widen', 'arm_length', 'sleeve_tighten'],
                size_chart={
                    'S': {'chest': 92, 'waist': 78, 'length': 70},
                    'M': {'chest': 98, 'waist': 84, 'length': 73},
                    'L': {'chest': 104, 'waist': 90, 'length': 76},
                    'XL': {'chest': 110, 'waist': 96, 'length': 79}
                }
            ),
            'jeans-001': ClothingModel(
                id='jeans-001',
                name='修身牛仔裤',
                category='bottoms',
                base_mesh_path='data/clothing_models/jeans.glb',
                skeleton_rig={
                    'hip': [0, -0.3, 0],
                    'left_leg': [-0.2, -0.6, 0],
                    'right_leg': [0.2, -0.6, 0]
                },
                blend_shape_targets=['hip_expand', 'thigh_expand', 'waist_tighten', 'length_adjust'],
                size_chart={
                    'S': {'waist': 72, 'hip': 92, 'length': 100},
                    'M': {'waist': 78, 'hip': 98, 'length': 102},
                    'L': {'waist': 84, 'hip': 104, 'length': 104},
                    'XL': {'waist': 90, 'hip': 110, 'length': 106}
                }
            ),
            'dress-001': ClothingModel(
                id='dress-001',
                name='优雅连衣裙',
                category='dresses',
                base_mesh_path='data/clothing_models/dress.glb',
                skeleton_rig={
                    'spine': [0, 0, 0],
                    'hip': [0, -0.3, 0],
                    'left_arm': [-0.5, 0.2, 0],
                    'right_arm': [0.5, 0.2, 0]
                },
                blend_shape_targets=['chest_expand', 'waist_tighten', 'hip_expand', 'length_adjust', 'shoulder_widen'],
                size_chart={
                    'S': {'chest': 86, 'waist': 66, 'hip': 90, 'length': 95},
                    'M': {'chest': 92, 'waist': 72, 'hip': 96, 'length': 98},
                    'L': {'chest': 98, 'waist': 78, 'hip': 102, 'length': 101}
                }
            ),
            'jacket-001': ClothingModel(
                id='jacket-001',
                name='牛仔外套',
                category='outerwear',
                base_mesh_path='data/clothing_models/jacket.glb',
                skeleton_rig={
                    'spine': [0, 0, 0],
                    'left_arm': [-0.55, 0.2, 0],
                    'right_arm': [0.55, 0.2, 0],
                    'collar': [0, 0.5, 0]
                },
                blend_shape_targets=['chest_expand', 'shoulder_widen', 'arm_length', 'waist_tighten'],
                size_chart={
                    'S': {'chest': 94, 'shoulder': 40, 'length': 62},
                    'M': {'chest': 100, 'shoulder': 42, 'length': 65},
                    'L': {'chest': 106, 'shoulder': 44, 'length': 68},
                    'XL': {'chest': 112, 'shoulder': 46, 'length': 71}
                }
            )
        }

    def get_clothing_list(self) -> List[Dict]:
        result = []
        clothing_emojis = {
            'tops': '👕',
            'bottoms': '👖',
            'dresses': '👗',
            'outerwear': '🧥'
        }
        clothing_prices = {
            'tshirt-001': 199,
            'shirt-001': 399,
            'sweater-001': 499,
            'tank-001': 129,
            'jeans-001': 359,
            'shorts-001': 159,
            'skirt-001': 259,
            'pants-001': 399,
            'dress-001': 599,
            'dress-002': 1299,
            'jacket-001': 699,
            'coat-001': 1299,
            'blazer-001': 899,
            'hoodie-001': 349
        }
        
        for cid, model in self.clothing_library.items():
            result.append({
                'id': cid,
                'name': model.name,
                'category': model.category,
                'emoji': clothing_emojis.get(model.category, '👕'),
                'price': clothing_prices.get(cid, 299),
                'sizes': list(model.size_chart.keys())
            })
        
        additional_items = [
            {'id': 'sweater-001', 'name': '针织毛衣', 'category': 'tops', 'emoji': '🧥', 'price': 499, 'sizes': ['M', 'L', 'XL']},
            {'id': 'tank-001', 'name': '运动背心', 'category': 'tops', 'emoji': '🎽', 'price': 129, 'sizes': ['S', 'M', 'L']},
            {'id': 'shorts-001', 'name': '休闲短裤', 'category': 'bottoms', 'emoji': '🩳', 'price': 159, 'sizes': ['S', 'M', 'L']},
            {'id': 'skirt-001', 'name': 'A字短裙', 'category': 'bottoms', 'emoji': '🩱', 'price': 259, 'sizes': ['S', 'M', 'L']},
            {'id': 'pants-001', 'name': '西裤', 'category': 'bottoms', 'emoji': '👖', 'price': 399, 'sizes': ['M', 'L', 'XL']},
            {'id': 'dress-002', 'name': '晚宴礼服', 'category': 'dresses', 'emoji': '👗', 'price': 1299, 'sizes': ['S', 'M']},
            {'id': 'coat-001', 'name': '毛呢大衣', 'category': 'outerwear', 'emoji': '🧥', 'price': 1299, 'sizes': ['M', 'L', 'XL']},
            {'id': 'blazer-001', 'name': '西装外套', 'category': 'outerwear', 'emoji': '🧥', 'price': 899, 'sizes': ['S', 'M', 'L']},
            {'id': 'hoodie-001', 'name': '连帽卫衣', 'category': 'outerwear', 'emoji': '🧥', 'price': 349, 'sizes': ['S', 'M', 'L', 'XL']},
        ]
        result.extend(additional_items)
        
        return result

    def calculate_deformation(
        self,
        body_measurements: BodyMeasurements,
        clothing_id: str,
        target_size: str = 'M',
        pose_features: Optional[Dict] = None
    ) -> DeformationParams:
        base_size = 'M'
        standard = self.standard_measurements[base_size]
        
        size_multiplier = self.size_multipliers.get(target_size, 1.0)
        
        fit_params = self._calculate_fit_params(
            body_measurements,
            standard,
            size_multiplier
        )
        
        blend_shapes = self._calculate_blend_shapes(
            body_measurements,
            standard,
            size_multiplier,
            clothing_id
        )
        
        bone_transforms = self._calculate_bone_transforms(
            body_measurements,
            standard,
            size_multiplier,
            pose_features
        )

        def safe_blend_shape(value):
            val = float(value)
            if np.isnan(val) or np.isinf(val):
                return 0.0
            return float(np.clip(val, 0.0, 1.0))

        safe_blend_shapes = {
            name: safe_blend_shape(val)
            for name, val in blend_shapes.items()
        }

        fit_warning = self._check_fit_warning(fit_params)

        return DeformationParams(
            blend_shapes=safe_blend_shapes,
            bone_transforms=bone_transforms,
            fit_params=fit_params,
            fit_warning=fit_warning
        )

    def _check_fit_warning(self, fit_params: Dict[str, float]) -> FitWarning:
        warning = FitWarning()
        warning_regions = []
        max_excess = 0.0

        chest_scale = fit_params.get('chestScale', 1.0)
        if chest_scale > self.FIT_WARNING_THRESHOLD:
            warning_regions.append('armpit')
            warning_regions.append('chest')
            excess = (chest_scale - 1.0) * 100
            max_excess = max(max_excess, excess)

        waist_scale = fit_params.get('waistScale', 1.0)
        if waist_scale > self.FIT_WARNING_THRESHOLD:
            warning_regions.append('waist')
            excess = (waist_scale - 1.0) * 100
            max_excess = max(max_excess, excess)

        hip_scale = fit_params.get('hipScale', 1.0)
        if hip_scale > self.FIT_WARNING_THRESHOLD:
            warning_regions.append('hip')
            excess = (hip_scale - 1.0) * 100
            max_excess = max(max_excess, excess)

        shoulder_scale = fit_params.get('shoulderWidth', 1.0)
        if shoulder_scale > self.FIT_WARNING_THRESHOLD:
            warning_regions.append('shoulder')
            excess = (shoulder_scale - 1.0) * 100
            max_excess = max(max_excess, excess)

        warning.has_warning = len(warning_regions) > 0
        warning.regions = list(set(warning_regions))
        warning.severity = max_excess

        if warning.has_warning:
            regions_cn = []
            if 'armpit' in warning.regions:
                regions_cn.append('腋下')
            if 'chest' in warning.regions:
                regions_cn.append('胸部')
            if 'waist' in warning.regions:
                regions_cn.append('腰部')
            if 'hip' in warning.regions:
                regions_cn.append('臀部')
            if 'shoulder' in warning.regions:
                regions_cn.append('肩部')
            warning.message = f"建议更换大号，{'、'.join(regions_cn)}区域版型偏小"

        return warning

    def _calculate_fit_params(
        self,
        measurements: BodyMeasurements,
        standard: Dict[str, float],
        size_multiplier: float
    ) -> Dict[str, float]:
        chest_scale = (measurements.chest_circumference / standard['chest_circumference']) * size_multiplier
        waist_scale = (measurements.waist_circumference / standard['waist_circumference']) * size_multiplier
        hip_scale = (measurements.hip_circumference / standard['hip_circumference']) * size_multiplier
        shoulder_width = (measurements.shoulder_width / standard['shoulder_width']) * size_multiplier
        arm_length = (measurements.arm_length / standard['arm_length']) * size_multiplier
        
        chest_scale = np.clip(chest_scale, 0.7, 1.5)
        waist_scale = np.clip(waist_scale, 0.7, 1.5)
        hip_scale = np.clip(hip_scale, 0.7, 1.5)
        shoulder_width = np.clip(shoulder_width, 0.8, 1.3)
        arm_length = np.clip(arm_length, 0.8, 1.3)

        def safe_scale(value):
            return max(float(value), self.MIN_SCALE_FACTOR) if value >= 0 else self.SAFE_BASE_SCALE

        return {
            'chestScale': safe_scale(chest_scale),
            'waistScale': safe_scale(waist_scale),
            'hipScale': safe_scale(hip_scale),
            'shoulderWidth': safe_scale(shoulder_width),
            'armLength': safe_scale(arm_length)
        }

    def _calculate_blend_shapes(
        self,
        measurements: BodyMeasurements,
        standard: Dict[str, float],
        size_multiplier: float,
        clothing_id: str
    ) -> Dict[str, float]:
        blend_shapes = {}
        
        clothing_model = self.clothing_library.get(clothing_id)
        targets = clothing_model.blend_shape_targets if clothing_model else [
            'chest_expand', 'waist_tighten', 'hip_expand', 
            'shoulder_widen', 'arm_length'
        ]
        
        chest_ratio = (measurements.chest_circumference / standard['chest_circumference']) * size_multiplier
        if 'chest_expand' in targets:
            blend_shapes['chest_expand'] = float(np.clip((chest_ratio - 1.0) * 2, 0, 1))
        
        waist_ratio = (measurements.waist_circumference / standard['waist_circumference']) * size_multiplier
        if 'waist_tighten' in targets:
            blend_shapes['waist_tighten'] = float(np.clip((1.0 - waist_ratio) * 2, 0, 1))
        
        hip_ratio = (measurements.hip_circumference / standard['hip_circumference']) * size_multiplier
        if 'hip_expand' in targets:
            blend_shapes['hip_expand'] = float(np.clip((hip_ratio - 1.0) * 2, 0, 1))
        
        shoulder_ratio = (measurements.shoulder_width / standard['shoulder_width']) * size_multiplier
        if 'shoulder_widen' in targets:
            blend_shapes['shoulder_widen'] = float(np.clip((shoulder_ratio - 1.0) * 3, 0, 1))
        
        arm_ratio = (measurements.arm_length / standard['arm_length']) * size_multiplier
        if 'arm_length' in targets:
            blend_shapes['arm_length'] = float(np.clip((arm_ratio - 1.0) * 2.5, 0, 1))
        
        if 'sleeve_tighten' in targets:
            blend_shapes['sleeve_tighten'] = float(size_multiplier * 0.5)
        
        if 'thigh_expand' in targets:
            thigh_ratio = hip_ratio * 0.9
            blend_shapes['thigh_expand'] = float(np.clip((thigh_ratio - 1.0) * 2, 0, 1))
        
        if 'length_adjust' in targets:
            height_ratio = (measurements.height / standard['height']) * size_multiplier
            blend_shapes['length_adjust'] = float(np.clip((height_ratio - 1.0) * 1.5, -0.3, 0.5))
        
        return blend_shapes

    def _calculate_bone_transforms(
        self,
        measurements: BodyMeasurements,
        standard: Dict[str, float],
        size_multiplier: float,
        pose_features: Optional[Dict]
    ) -> List[Dict]:
        transforms = []

        def safe_scale_value(value):
            val = float(value)
            if val < self.MIN_SCALE_FACTOR or val <= 0:
                return self.SAFE_BASE_SCALE
            return val

        def safe_scale_3d(scale_list):
            return [safe_scale_value(s) for s in scale_list]

        def safe_position(value):
            val = float(value)
            if abs(val) < 1e-6:
                return 0.0
            return val

        def safe_position_3d(pos_list):
            return [safe_position(p) for p in pos_list]

        def safe_rotation(rot_list):
            rot = [float(r) for r in rot_list]
            norm = np.sqrt(sum(r*r for r in rot))
            if norm < 1e-6:
                return [0.0, 0.0, 0.0, 1.0]
            return [r / norm for r in rot]

        spine_rotation = [0, 0, 0, 1]
        if pose_features and 'torso_rotation' in pose_features:
            angle = pose_features['torso_rotation']
            spine_rotation = [0, 0, np.sin(angle / 2), np.cos(angle / 2)]

        safe_size_mult = safe_scale_value(size_multiplier)

        transforms.append({
            'boneName': 'spine',
            'position': safe_position_3d([0, 0, 0]),
            'rotation': safe_rotation(spine_rotation),
            'scale': safe_scale_3d([safe_size_mult, safe_size_mult, safe_size_mult])
        })

        arm_scale_raw = (measurements.arm_length / standard['arm_length']) * size_multiplier
        arm_scale = safe_scale_value(arm_scale_raw)

        transforms.append({
            'boneName': 'left_arm',
            'position': safe_position_3d([-0.5 * safe_size_mult, 0.2 * safe_size_mult, 0]),
            'rotation': safe_rotation([0, 0, 0, 1]),
            'scale': safe_scale_3d([arm_scale, arm_scale, arm_scale])
        })

        transforms.append({
            'boneName': 'right_arm',
            'position': safe_position_3d([0.5 * safe_size_mult, 0.2 * safe_size_mult, 0]),
            'rotation': safe_rotation([0, 0, 0, 1]),
            'scale': safe_scale_3d([arm_scale, arm_scale, arm_scale])
        })

        transforms.append({
            'boneName': 'hip',
            'position': safe_position_3d([0, -0.3 * safe_size_mult, 0]),
            'rotation': safe_rotation([0, 0, 0, 1]),
            'scale': safe_scale_3d([safe_size_mult, safe_size_mult, safe_size_mult])
        })

        return transforms
