import numpy as np
from typing import List, Dict, Tuple, Optional
import json


def load_obj(file_path: str) -> Tuple[np.ndarray, np.ndarray]:
    vertices = []
    faces = []
    
    with open(file_path, 'r') as f:
        for line in f:
            if line.startswith('v '):
                parts = line.split()
                vertices.append([float(parts[1]), float(parts[2]), float(parts[3])])
            elif line.startswith('f '):
                parts = line.split()
                face = []
                for part in parts[1:]:
                    face.append(int(part.split('/')[0]) - 1)
                faces.append(face)
    
    return np.array(vertices, dtype=np.float32), np.array(faces, dtype=np.int32)


def apply_blend_shapes(
    base_vertices: np.ndarray,
    blend_shape_targets: Dict[str, np.ndarray],
    blend_shape_weights: Dict[str, float]
) -> np.ndarray:
    result = base_vertices.copy()
    
    for name, weight in blend_shape_weights.items():
        if name in blend_shape_targets and weight != 0:
            result += blend_shape_targets[name] * weight
    
    return result


def apply_lbs(
    vertices: np.ndarray,
    bone_matrices: List[np.ndarray],
    skin_weights: np.ndarray,
    skin_indices: np.ndarray
) -> np.ndarray:
    result = np.zeros_like(vertices)
    
    for i, (v, weights, indices) in enumerate(zip(vertices, skin_weights, skin_indices)):
        v_hom = np.append(v, 1.0)
        transformed = np.zeros(4)
        
        for w, idx in zip(weights, indices):
            if w > 0 and idx < len(bone_matrices):
                transformed += bone_matrices[idx] @ v_hom * w
        
        result[i] = transformed[:3]
    
    return result


def create_transformation_matrix(
    translation: List[float],
    rotation: List[float],
    scale: List[float]
) -> np.ndarray:
    qx, qy, qz, qw = rotation
    
    rotation_matrix = np.array([
        [1 - 2*(qy*qy + qz*qz), 2*(qx*qy - qz*qw), 2*(qx*qz + qy*qw), 0],
        [2*(qx*qy + qz*qw), 1 - 2*(qx*qx + qz*qz), 2*(qy*qz - qx*qw), 0],
        [2*(qx*qz - qy*qw), 2*(qy*qz + qx*qw), 1 - 2*(qx*qx + qy*qy), 0],
        [0, 0, 0, 1]
    ])
    
    scale_matrix = np.array([
        [scale[0], 0, 0, 0],
        [0, scale[1], 0, 0],
        [0, 0, scale[2], 0],
        [0, 0, 0, 1]
    ])
    
    translation_matrix = np.array([
        [1, 0, 0, translation[0]],
        [0, 1, 0, translation[1]],
        [0, 0, 1, translation[2]],
        [0, 0, 0, 1]
    ])
    
    return translation_matrix @ rotation_matrix @ scale_matrix


def calculate_vertex_normals(vertices: np.ndarray, faces: np.ndarray) -> np.ndarray:
    normals = np.zeros_like(vertices)
    
    for face in faces:
        v0, v1, v2 = vertices[face]
        normal = np.cross(v1 - v0, v2 - v0)
        normals[face] += normal
    
    normals /= np.linalg.norm(normals, axis=1, keepdims=True) + 1e-8
    
    return normals


def smooth_vertices(vertices: np.ndarray, faces: np.ndarray, iterations: int = 1) -> np.ndarray:
    smoothed = vertices.copy()
    
    adjacency = [[] for _ in range(len(vertices))]
    for face in faces:
        for i in range(3):
            adjacency[face[i]].extend([face[(i+1)%3], face[(i+2)%3]])
    
    for _ in range(iterations):
        new_vertices = smoothed.copy()
        for i, neighbors in enumerate(adjacency):
            if neighbors:
                unique_neighbors = list(set(neighbors))
                new_vertices[i] = np.mean(smoothed[unique_neighbors], axis=0)
        smoothed = new_vertices
    
    return smoothed


def compute_mesh_bounding_box(vertices: np.ndarray) -> Tuple[np.ndarray, np.ndarray]:
    return np.min(vertices, axis=0), np.max(vertices, axis=0)


def center_mesh(vertices: np.ndarray) -> np.ndarray:
    min_v, max_v = compute_mesh_bounding_box(vertices)
    center = (min_v + max_v) / 2
    return vertices - center


def scale_mesh(vertices: np.ndarray, target_size: float = 1.0) -> np.ndarray:
    min_v, max_v = compute_mesh_bounding_box(vertices)
    current_size = np.max(max_v - min_v)
    scale_factor = target_size / current_size if current_size > 0 else 1.0
    return vertices * scale_factor


def export_to_json(vertices: np.ndarray, faces: np.ndarray, file_path: str):
    data = {
        'vertices': vertices.tolist(),
        'faces': faces.tolist()
    }
    with open(file_path, 'w') as f:
        json.dump(data, f)


def import_from_json(file_path: str) -> Tuple[np.ndarray, np.ndarray]:
    with open(file_path, 'r') as f:
        data = json.load(f)
    return np.array(data['vertices'], dtype=np.float32), np.array(data['faces'], dtype=np.int32)
