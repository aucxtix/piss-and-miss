export const WORLD_WIDTH = 1280;
export const WORLD_HEIGHT = 720;
export const GROUND_Y = 635;

export const FIXED_DT = 1 / 120; // 120 Hz fixed physics step
export const MAX_SIM_TIME = 7.5; // Max seconds per shot simulation

export const MIN_ANGLE_DEG = -25;
export const MAX_ANGLE_DEG = 175;
export const DEFAULT_ANGLE_DEG = 42;

export const MIN_PRESSURE = 10;
export const MAX_PRESSURE = 100;
export const DEFAULT_PRESSURE = 50;

export const MIN_LAUNCH_SPEED = 240; // px/s at 0 pressure
export const MAX_LAUNCH_SPEED = 1380; // px/s at 100 pressure

export const DEFAULT_GRAVITY = 980; // px/s^2 downward
export const DEFAULT_DRAG = 0.05; // 1/s

export const GLOBAL_WIND_SCALE = 1.75;
export const AIRFLOW_ZONE_SCALE = 2.35;

export const NOZZLE_OFFSET_Y = -48;
export const NOZZLE_REACH = 38;

export const BOUNCE_RESTITUTION = 0.66;
export const MAX_BOUNCES = 3;

export const SUN_POS = { x: 1090, y: 120 };
export const SUN_RADIUS = 52;
