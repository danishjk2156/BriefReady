'use client';

import React from 'react';
import { NodeCard3D, type NodeCardProps } from './NodeCard3D';

export function ProjectHub3D(props: NodeCardProps) {
  return <NodeCard3D {...props} kicker="Project" width="wide" showDetail />;
}
