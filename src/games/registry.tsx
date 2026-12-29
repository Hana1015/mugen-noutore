import type { ComponentType } from 'react';
import type { GameProps } from '../types/game';
import { RapidArithmetic } from './RapidArithmetic';
import { FlashAnzan } from './FlashAnzan';
import { MagicSquare } from './MagicSquare';
import { MakeTen } from './MakeTen';
import { MentalRotation } from './MentalRotation';
import { CubeRolling } from './CubeRolling';
import { OddOneOut } from './OddOneOut';
import { SpatialSuite } from './SpatialSuite';
import { SpatialExtras } from './SpatialExtras';
import { LightsOut } from './LightsOut';
import { MiniSudoku } from './MiniSudoku';
import { SequenceLogic } from './SequenceLogic';
import { TowerOfHanoi } from './TowerOfHanoi';
import { LogicClassics } from './LogicClassics';
import { LogicExtras } from './LogicExtras';

export const GAME_ENGINES: Record<string, ComponentType<GameProps>> = {
  arithmetic: RapidArithmetic,
  flash: FlashAnzan,
  magic: MagicSquare,
  maketen: MakeTen,
  rotation: MentalRotation,
  cube: CubeRolling,
  odd: OddOneOut,
  spatialsuite: SpatialSuite,
  spatial2: SpatialExtras,
  lights: LightsOut,
  sudoku: MiniSudoku,
  sequence: SequenceLogic,
  hanoi: TowerOfHanoi,
  logicclassics: LogicClassics,
  logic2: LogicExtras,
};
