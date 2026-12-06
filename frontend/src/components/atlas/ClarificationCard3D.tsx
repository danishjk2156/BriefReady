'use client';

import React from 'react';
import { NodeCard3D, type NodeCardProps } from './NodeCard3D';

export function ClarificationCard3D(props: NodeCardProps) {
  const { priority } = props.node;
  return <NodeCard3D {...props} kicker={priority ? `Question · ${priority.toLowerCase()}` : 'Question'} />;
}
