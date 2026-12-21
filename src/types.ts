export type GameMode = 'freestyle' | 'slalom' | 'tree_slalom' | 'yeti';
export type CameraMode = 'third' | 'first';
export type RunPhase = 'intro' | 'ready' | 'skiing' | 'crashed' | 'eaten' | 'finished';

export type ObstacleKind =
  | 'tree_small'
  | 'tree_tall'
  | 'tree_snow'
  | 'tree_dead'
  | 'rock'
  | 'stump'
  | 'ramp'
  | 'mogul';

export interface ObstacleInstance {
  id: number;
  kind: ObstacleKind;
  x: number;
  z: number; // local Z
  y: number; // local Y on terrain
  radius: number;
  height: number;
  scale: number;
  rotY: number;
  active: boolean;
  smashed: boolean; // knocked down by Yeti
  burning: boolean; // SkiFree easter egg: jumped over in Freestyle!
  burnTimer: number;
  instanceIndex: number;
}

export interface SlalomGate {
  id: number;
  index: number; // 1-based gate number
  x: number;
  z: number; // local Z
  y: number;
  width: number;
  side: 'left' | 'right'; // left = red, right = blue
  passed: boolean;
  missed: boolean;
  active: boolean;
}

export interface HudSnapshot {
  phase: RunPhase;
  introPlaying: boolean;
  introLetterbox: number; // 0..1 smooth letterbox retraction during intro handoff
  mode: GameMode;
  cameraMode: CameraMode;
  distance: number; // meters traveled downhill
  time: number; // seconds elapsed (or remaining in yeti hunt mode)
  speedKmh: number;
  speedEffect: number; // 0..1 edge speed-lines intensity during boost/high speed
  styleScore: number;
  skiersCaught: number;
  gatesPassed: number;
  gatesTotal: number;
  gatesMissed: number;
  penaltySeconds: number;
  airborne: boolean;
  boosting: boolean;
  gloating: boolean;
  feasting: boolean;
  feastMocked: boolean;
  timeBonusSeq: number;
  timeBonusLabel: string;
  yetiActive: boolean;
  yetiDistance: number; // meters behind/away from skier
  yetiThreat: number; // 0..1 proximity intensity
  yetiSoundPulse: number; // 0..1 live acoustic impulse (stomps, roars, evil laugh)
  yetiVocalizing: 'none' | 'roar' | 'laugh' | 'growl';
  yetiSurvivedCount: number;
  bestScoreLabel: string;
}

