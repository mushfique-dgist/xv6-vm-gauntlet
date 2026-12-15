import React from 'react';
import { SimulatorId } from '../engine/types';
import { BasicsLab } from './lab/BasicsLab';
import { CowLab } from './lab/CowLab';
import { FaultLab } from './lab/FaultLab';
import { CopyoutLab } from './lab/CopyoutLab';
import { Sv39Lab } from './lab/Sv39Lab';
import { LifecycleLab } from './lab/LifecycleLab';

interface VisualStageProps {
  simulatorId: SimulatorId;
  onInteract: () => void;
  onFinished: () => void;
}

/** Routes each sector to its hands-on lab. Every lab: narration rail + interactive stage. */
export function VisualStage({ simulatorId, onInteract, onFinished }: VisualStageProps) {
  const props = { onInteract, onFinished };
  switch (simulatorId) {
    case 'vm-basics':
      return <BasicsLab key="basics" {...props} />;
    case 'cow-memory':
      return <CowLab key="cow" {...props} />;
    case 'fault-pipeline':
      return <FaultLab key="fault" {...props} />;
    case 'copyout-exploit':
      return <CopyoutLab key="copyout" {...props} />;
    case 'sv39-superpage':
      return <Sv39Lab key="sv39" {...props} />;
    case 'superpage-lifecycle':
      return <LifecycleLab key="life" {...props} />;
    default:
      return null;
  }
}
