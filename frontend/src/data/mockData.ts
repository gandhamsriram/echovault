import type { Edge, Node } from '@xyflow/react';
import type { AppNotification, GraphEntityData } from '../types';

export const initialGraphNodes: Node<GraphEntityData>[] = [
  {
    id: 'cloud',
    type: 'entity',
    position: { x: 420, y: 40 },
    data: {
      label: 'Cloud Computing',
      entityType: 'concept',
      description:
        'Core paradigm underpinning scalable hosting, managed databases, and distributed AI pipelines.',
      memoryCount: 5,
      lastUpdated: 'Dec 21, 2026',
      connectedMemories: [
        { id: 'mem-1', title: 'Cloud Architecture Blueprint', type: 'pdf' },
        { id: 'mem-6', title: 'AWS Cost Optimization Notes', type: 'bookmark' },
      ],
      keyFacts: [
        'Multi-region fault tolerance is prioritized for production workloads.',
        'Cost governance tracks spend per service and environment tag.',
      ],
    },
  },
  {
    id: 'aws',
    type: 'entity',
    position: { x: 160, y: 180 },
    data: {
      label: 'AWS',
      entityType: 'cloud',
      description:
        'Primary cloud provider hosting EKS clusters, networking, S3 storage, and cost governance.',
      memoryCount: 4,
      lastUpdated: 'Dec 21, 2026',
      connectedMemories: [
        { id: 'mem-1', title: 'Cloud Architecture Blueprint', type: 'pdf' },
        { id: 'mem-4', title: 'Kubernetes Cluster Topology Diagram', type: 'image' },
      ],
      keyFacts: [
        'Uses SSM Session Manager for secure instance access.',
        'Graviton3 compute evaluation shows strong price/performance gains.',
      ],
    },
  },
  {
    id: 'kubernetes',
    type: 'entity',
    position: { x: 420, y: 210 },
    data: {
      label: 'Kubernetes',
      entityType: 'infrastructure',
      description:
        'Container orchestration platform managing scaling, ingress routing, and self-healing pods.',
      memoryCount: 3,
      lastUpdated: 'Dec 18, 2026',
      connectedMemories: [
        { id: 'mem-4', title: 'Kubernetes Cluster Topology Diagram', type: 'image' },
        { id: 'mem-1', title: 'Cloud Architecture Blueprint', type: 'pdf' },
      ],
      keyFacts: [
        'Horizontal Pod Autoscaling configured across 3 availability zones.',
        'Readiness probes rely on explicit /health endpoints.',
      ],
    },
  },
  {
    id: 'docker',
    type: 'entity',
    position: { x: 690, y: 190 },
    data: {
      label: 'Docker',
      entityType: 'infrastructure',
      description:
        'Container runtime and packaging format used across local dev and production deployments.',
      memoryCount: 3,
      lastUpdated: 'Dec 20, 2026',
      connectedMemories: [
        { id: 'mem-2', title: 'Docker Production Deployment Guide', type: 'doc' },
      ],
      keyFacts: [
        'Multi-stage builds with pinned SHA digests enforced in CI.',
        'Application containers execute as non-root user UID 1001.',
      ],
    },
  },
  {
    id: 'react',
    type: 'entity',
    position: { x: 160, y: 375 },
    data: {
      label: 'React',
      entityType: 'frontend',
      description:
        'UI library powering the EchoVault web application, interactive graph, and query workflows.',
      memoryCount: 3,
      lastUpdated: 'Dec 19, 2026',
      connectedMemories: [
        { id: 'mem-3', title: 'React 19 Patterns & Performance Notes', type: 'doc' },
        { id: 'mem-9', title: 'React Flow Interactive Graph Docs', type: 'bookmark' },
      ],
      keyFacts: [
        'TanStack Query manages cached server state with tuned staleTime.',
        'React 19 paired with TypeScript strict mode and Vite 6.',
      ],
    },
  },
  {
    id: 'nodejs',
    type: 'entity',
    position: { x: 430, y: 390 },
    data: {
      label: 'Node.js',
      entityType: 'backend',
      description:
        'JavaScript runtime for REST APIs, orchestration services, and async processing.',
      memoryCount: 4,
      lastUpdated: 'Dec 22, 2026',
      connectedMemories: [
        { id: 'mem-2', title: 'Docker Production Deployment Guide', type: 'doc' },
        { id: 'mem-8', title: 'System Design: Event-Driven Ingestion', type: 'image' },
      ],
      keyFacts: [
        'Runs Express 5 with TypeScript for API routing and JWT forwarding.',
        'Uses built-in fetch API for downstream AI service checks.',
      ],
    },
  },
  {
    id: 'mongodb',
    type: 'entity',
    position: { x: 700, y: 375 },
    data: {
      label: 'PostgreSQL',
      entityType: 'database',
      description:
        'Relational database paired with pgvector for structured metadata and semantic embeddings.',
      memoryCount: 2,
      lastUpdated: 'Dec 15, 2026',
      connectedMemories: [
        { id: 'mem-5', title: 'PostgreSQL pgvector Benchmark', type: 'pdf' },
      ],
      keyFacts: [
        'Uses HNSW cosine similarity indexes over 768-dimensional vectors.',
        'Row Level Security enforces strict per-user data isolation.',
      ],
    },
  },
];

export const initialGraphEdges: Edge[] = [
  {
    id: 'e-cloud-aws',
    source: 'cloud',
    target: 'aws',
    label: 'implemented by',
    animated: true,
    style: { stroke: '#879B83', strokeWidth: 1.8 },
  },
  {
    id: 'e-cloud-k8s',
    source: 'cloud',
    target: 'kubernetes',
    label: 'orchestrated via',
    style: { stroke: '#94A3B8', strokeWidth: 1.6 },
  },
  {
    id: 'e-cloud-docker',
    source: 'cloud',
    target: 'docker',
    label: 'packaged with',
    style: { stroke: '#94A3B8', strokeWidth: 1.6 },
  },
  {
    id: 'e-aws-k8s',
    source: 'aws',
    target: 'kubernetes',
    label: 'hosts EKS',
    animated: true,
    style: { stroke: '#647660', strokeWidth: 1.8 },
  },
  {
    id: 'e-k8s-docker',
    source: 'kubernetes',
    target: 'docker',
    label: 'runs containers',
    style: { stroke: '#879B83', strokeWidth: 1.8 },
  },
  {
    id: 'e-react-node',
    source: 'react',
    target: 'nodejs',
    label: 'calls REST API',
    animated: true,
    style: { stroke: '#647660', strokeWidth: 1.8 },
  },
  {
    id: 'e-node-docker',
    source: 'nodejs',
    target: 'docker',
    label: 'deployed as image',
    style: { stroke: '#879B83', strokeWidth: 1.6 },
  },
  {
    id: 'e-node-mongo',
    source: 'nodejs',
    target: 'mongodb',
    label: 'queries vectors',
    style: { stroke: '#94A3B8', strokeWidth: 1.6, strokeDasharray: '5 4' },
  },
  {
    id: 'e-k8s-node',
    source: 'kubernetes',
    target: 'nodejs',
    label: 'autoscales',
    style: { stroke: '#94A3B8', strokeWidth: 1.6 },
  },
];

export const initialNotifications: AppNotification[] = [
  {
    id: 'n-1',
    title: 'Memory Vault ready',
    description: 'Upload PDFs, documents, spreadsheets, or images to index them for search.',
    time: 'Today',
    read: false,
    to: '/vault',
  },
  {
    id: 'n-2',
    title: 'Knowledge Graph',
    description: 'Explore extracted entities and relationships across your uploaded documents.',
    time: 'Today',
    read: false,
    to: '/graph',
  },
  {
    id: 'n-3',
    title: 'Ask EchoVault',
    description: 'Ask questions grounded in your indexed documents with inline source citations.',
    time: 'Today',
    read: true,
    to: '/ask',
  },
];
