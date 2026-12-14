from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np

from app.cameras import (
    BASE_ALT_M,
    DEG_PER_METER,
    MILL_MESH_PRIMITIVES,
    ORIGIN_LAT,
    ORIGIN_LON,
    CalibratedCamera,
    MillMeshPrimitive,
)


@dataclass(frozen=True)
class RayHit:
    asset_id: str
    zone: str
    h3_index: str
    position_3d: tuple[float, float, float]
    distance: float


def project_3d_to_2d(
    camera: CalibratedCamera, point_3d: tuple[float, float, float]
) -> tuple[float, float] | None:
    """Projects a world 3D coordinate into camera pixel coordinates (u, v)."""
    r_mat = camera.rotation_matrix()
    k_mat = camera.intrinsic_matrix()
    cam_pos = np.array(camera.position_3d, dtype=np.float64)
    p_world = np.array(point_3d, dtype=np.float64)

    p_cam = r_mat @ (p_world - cam_pos)
    if p_cam[2] <= 1e-4:
        return None
    uvw = k_mat @ p_cam
    return float(uvw[0] / uvw[2]), float(uvw[1] / uvw[2])


def pixel_to_world_ray(
    camera: CalibratedCamera, u: float, v: float
) -> tuple[np.ndarray, np.ndarray]:
    """Implements technical spec formula: d_world = R^T * K^-1 * [u, v, 1]^T."""
    k_inv = np.linalg.inv(camera.intrinsic_matrix())
    r_mat = camera.rotation_matrix()
    p_homog = np.array([u, v, 1.0], dtype=np.float64)

    d_cam = k_inv @ p_homog
    d_world = r_mat.T @ d_cam
    d_world = d_world / np.linalg.norm(d_world)

    origin = np.array(camera.position_3d, dtype=np.float64)
    return origin, d_world


def _intersect_aabb(
    origin: np.ndarray,
    direction: np.ndarray,
    center: tuple[float, float, float],
    dims: tuple[float, float, float],
) -> float | None:
    c = np.array(center, dtype=np.float64)
    half = np.array(dims, dtype=np.float64)
    bmin = c - half
    bmax = c + half

    tmin = -math.inf
    tmax = math.inf
    for axis in range(3):
        d = float(direction[axis])
        o = float(origin[axis])
        if abs(d) < 1e-8:
            if o < bmin[axis] or o > bmax[axis]:
                return None
        else:
            t1 = (bmin[axis] - o) / d
            t2 = (bmax[axis] - o) / d
            if t1 > t2:
                t1, t2 = t2, t1
            tmin = max(tmin, t1)
            tmax = min(tmax, t2)
            if tmin > tmax:
                return None

    if tmax < 0:
        return None
    return float(tmin if tmin > 0 else tmax)


def _intersect_cylinder(
    origin: np.ndarray,
    direction: np.ndarray,
    center: tuple[float, float, float],
    radius: float,
    half_len: float,
    axis: int,
) -> float | None:
    """Exact ray intersection against a capped finite cylinder aligned with X (0) or Y (1)."""
    c = np.array(center, dtype=np.float64)
    rel = origin - c

    radial_axes = [i for i in range(3) if i != axis]
    a0, a1 = radial_axes[0], radial_axes[1]

    best_t: float | None = None

    # 1. Cylindrical side wall
    dx0, dx1 = float(direction[a0]), float(direction[a1])
    ox0, ox1 = float(rel[a0]), float(rel[a1])
    qa = dx0 * dx0 + dx1 * dx1
    qb = 2.0 * (ox0 * dx0 + ox1 * dx1)
    qc = ox0 * ox0 + ox1 * ox1 - radius * radius

    if qa > 1e-10:
        disc = qb * qb - 4.0 * qa * qc
        if disc >= 0.0:
            sqrt_d = math.sqrt(disc)
            for t in ((-qb - sqrt_d) / (2.0 * qa), (-qb + sqrt_d) / (2.0 * qa)):
                if t > 1e-4:
                    axial = float(rel[axis] + t * direction[axis])
                    if -half_len <= axial <= half_len:
                        if best_t is None or t < best_t:
                            best_t = t

    # 2. Flat end caps (top roof & bottom plinth)
    d_ax = float(direction[axis])
    if abs(d_ax) > 1e-8:
        for cap_val in (-half_len, half_len):
            t = (cap_val - float(rel[axis])) / d_ax
            if t > 1e-4:
                p0 = ox0 + t * dx0
                p1 = ox1 + t * dx1
                if p0 * p0 + p1 * p1 <= radius * radius + 1e-6:
                    if best_t is None or t < best_t:
                        best_t = t

    return best_t


def _intersect_primitive(
    origin: np.ndarray, direction: np.ndarray, prim: MillMeshPrimitive
) -> float | None:
    if prim.kind == "box":
        return _intersect_aabb(origin, direction, prim.center, prim.dims)
    if prim.kind == "cylinder_y":
        return _intersect_cylinder(
            origin, direction, prim.center, prim.dims[0], prim.dims[1], axis=1
        )
    return _intersect_cylinder(
        origin, direction, prim.center, prim.dims[0], prim.dims[1], axis=0
    )


def backproject_2d_to_3d(
    camera: CalibratedCamera,
    u: float,
    v: float,
    primitives: tuple[MillMeshPrimitive, ...] = MILL_MESH_PRIMITIVES,
) -> RayHit | None:
    """Casts ray from pixel (u, v) and returns closest intersection against the 3D mill meshes."""
    origin, direction = pixel_to_world_ray(camera, u, v)

    closest_hit: RayHit | None = None
    for prim in primitives:
        t = _intersect_primitive(origin, direction, prim)
        if t is None:
            continue
        if closest_hit is None or t < closest_hit.distance:
            hit_pt = origin + t * direction
            closest_hit = RayHit(
                asset_id=prim.asset_id,
                zone=prim.zone,
                h3_index=prim.h3_index,
                position_3d=(
                    round(float(hit_pt[0]), 2),
                    round(float(hit_pt[1]), 2),
                    round(float(hit_pt[2]), 2),
                ),
                distance=round(float(t), 3),
            )

    return closest_hit


def world_3d_to_geo(position_3d: tuple[float, float, float]) -> tuple[float, float, float]:
    """Converts local 3D mill coordinates (X east, Y up, Z south) to WGS84 (lat, lon, alt)."""
    x, y, z = position_3d
    lat = round(ORIGIN_LAT - z * DEG_PER_METER, 6)
    lon = round(ORIGIN_LON + x * DEG_PER_METER, 6)
    alt = round(BASE_ALT_M + y, 2)
    return lat, lon, alt
