import numpy as np
from typing import List, Dict, Tuple, Optional
from dataclasses import dataclass


@dataclass
class BodyMeasurements:
    height: float
    shoulder_width: float
    chest_circumference: float
    waist_circumference: float
    hip_circumference: float
    arm_length: float
    inseam: float


class PoseEstimator:
    def __init__(self):
        self.landmark_indices = {
            'nose': 0,
            'left_eye_inner': 1,
            'left_eye': 2,
            'left_eye_outer': 3,
            'right_eye_inner': 4,
            'right_eye': 5,
            'right_eye_outer': 6,
            'left_ear': 7,
            'right_ear': 8,
            'mouth_left': 9,
            'mouth_right': 10,
            'left_shoulder': 11,
            'right_shoulder': 12,
            'left_elbow': 13,
            'right_elbow': 14,
            'left_wrist': 15,
            'right_wrist': 16,
            'left_pinky': 17,
            'right_pinky': 18,
            'left_index': 19,
            'right_index': 20,
            'left_thumb': 21,
            'right_thumb': 22,
            'left_hip': 23,
            'right_hip': 24,
            'left_knee': 25,
            'right_knee': 26,
            'left_ankle': 27,
            'right_ankle': 28,
            'left_heel': 29,
            'right_heel': 30,
            'left_foot_index': 31,
            'right_foot_index': 32,
        }

    def _get_distance(self, p1: Dict, p2: Dict) -> float:
        return np.sqrt(
            (p1['x'] - p2['x']) ** 2 +
            (p1['y'] - p2['y']) ** 2 +
            (p1['z'] - p2['z']) ** 2
        )

    def _get_midpoint(self, p1: Dict, p2: Dict) -> Dict:
        return {
            'x': (p1['x'] + p2['x']) / 2,
            'y': (p1['y'] + p2['y']) / 2,
            'z': (p1['z'] + p2['z']) / 2
        }

    def estimate_body_measurements(self, landmarks: List[Dict], image_width: int, image_height: int) -> BodyMeasurements:
        if len(landmarks) < 33:
            raise ValueError("Insufficient landmarks data")

        left_shoulder = landmarks[self.landmark_indices['left_shoulder']]
        right_shoulder = landmarks[self.landmark_indices['right_shoulder']]
        left_hip = landmarks[self.landmark_indices['left_hip']]
        right_hip = landmarks[self.landmark_indices['right_hip']]
        left_elbow = landmarks[self.landmark_indices['left_elbow']]
        right_elbow = landmarks[self.landmark_indices['right_elbow']]
        left_wrist = landmarks[self.landmark_indices['left_wrist']]
        right_wrist = landmarks[self.landmark_indices['right_wrist']]
        left_ankle = landmarks[self.landmark_indices['left_ankle']]
        right_ankle = landmarks[self.landmark_indices['right_ankle']]
        left_knee = landmarks[self.landmark_indices['left_knee']]
        right_knee = landmarks[self.landmark_indices['right_knee']]
        nose = landmarks[self.landmark_indices['nose']]

        pixel_to_cm_ratio = self._estimate_pixel_to_cm_ratio(
            landmarks, image_width, image_height
        )

        shoulder_width = self._get_distance(left_shoulder, right_shoulder) * pixel_to_cm_ratio

        left_arm_length = (
            self._get_distance(left_shoulder, left_elbow) +
            self._get_distance(left_elbow, left_wrist)
        ) * pixel_to_cm_ratio

        right_arm_length = (
            self._get_distance(right_shoulder, right_elbow) +
            self._get_distance(right_elbow, right_wrist)
        ) * pixel_to_cm_ratio
        arm_length = (left_arm_length + right_arm_length) / 2

        hip_width = self._get_distance(left_hip, right_hip) * pixel_to_cm_ratio

        left_inseam = (
            self._get_distance(left_hip, left_knee) +
            self._get_distance(left_knee, left_ankle)
        ) * pixel_to_cm_ratio

        right_inseam = (
            self._get_distance(right_hip, right_knee) +
            self._get_distance(right_knee, right_ankle)
        ) * pixel_to_cm_ratio
        inseam = (left_inseam + right_inseam) / 2

        hip_midpoint = self._get_midpoint(left_hip, right_hip)
        shoulder_midpoint = self._get_midpoint(left_shoulder, right_shoulder)
        torso_length = self._get_distance(shoulder_midpoint, hip_midpoint) * pixel_to_cm_ratio

        head_shoulder_length = self._get_distance(nose, shoulder_midpoint) * pixel_to_cm_ratio
        height = head_shoulder_length + torso_length + inseam * 0.85

        chest_circumference = shoulder_width * 2.8
        waist_circumference = hip_width * 2.2
        hip_circumference = hip_width * 2.8

        return BodyMeasurements(
            height=height,
            shoulder_width=shoulder_width,
            chest_circumference=chest_circumference,
            waist_circumference=waist_circumference,
            hip_circumference=hip_circumference,
            arm_length=arm_length,
            inseam=inseam
        )

    def _estimate_pixel_to_cm_ratio(self, landmarks: List[Dict], image_width: int, image_height: int) -> float:
        left_shoulder = landmarks[self.landmark_indices['left_shoulder']]
        right_shoulder = landmarks[self.landmark_indices['right_shoulder']]
        
        shoulder_pixel_distance = self._get_distance(left_shoulder, right_shoulder)
        
        average_shoulder_width_cm = 38.0
        
        if shoulder_pixel_distance > 0:
            return average_shoulder_width_cm / shoulder_pixel_distance
        return 1.0

    def extract_pose_features(self, landmarks: List[Dict]) -> Dict:
        features = {}
        
        for name, idx in self.landmark_indices.items():
            if idx < len(landmarks):
                lm = landmarks[idx]
                features[f'{name}_x'] = lm['x']
                features[f'{name}_y'] = lm['y']
                features[f'{name}_z'] = lm['z']
                features[f'{name}_v'] = lm.get('visibility', 0)
        
        left_shoulder = landmarks[self.landmark_indices['left_shoulder']]
        right_shoulder = landmarks[self.landmark_indices['right_shoulder']]
        
        torso_angle = np.arctan2(
            right_shoulder['y'] - left_shoulder['y'],
            right_shoulder['x'] - left_shoulder['x']
        )
        features['torso_rotation'] = torso_angle
        
        return features
