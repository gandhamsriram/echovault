import type { Edge, Node } from '@xyflow/react';
import type {
  ActivityPoint,
  AppNotification,
  ChatConversation,
  Citation,
  GraphEntityData,
  MemoryItem,
  TimelineItem,
} from '../types';

export const mockMemories: MemoryItem[] = [
  {
    id: 'mem-1',
    title: 'Cloud Architecture Migration Blueprint',
    type: 'pdf',
    fileName: 'cloud-architecture-v2.pdf',
    sizeLabel: '2.4 MB',
    createdAt: '2026-12-10T09:15:00Z',
    updatedAt: '2026-12-21T14:30:00Z',
    tags: ['AWS', 'Cloud Computing', 'Architecture'],
    summary:
      'Updated multi-region AWS architecture detailing EKS cluster topology, VPC peering, and zero-downtime deployment pipelines.',
    connectionsCount: 8,
    status: 'updated',
    contentPreview:
      'Section 3.2 — Compute Layer: Production workloads now run on Amazon EKS with managed node groups and Horizontal Pod Autoscaling. Legacy EC2 bastion hosts have been retired in favor of AWS Systems Manager Session Manager.',
  },
  {
    id: 'mem-2',
    title: 'Docker Production Deployment Guide',
    type: 'doc',
    fileName: 'docker-deployment-notes.md',
    sizeLabel: '48 KB',
    createdAt: '2026-12-08T16:40:00Z',
    updatedAt: '2026-12-20T11:20:00Z',
    tags: ['Docker', 'DevOps', 'Node.js'],
    summary:
      'Multi-stage Dockerfiles, distroless base images, healthchecks, and runtime hardening rules for containerized Node.js and FastAPI services.',
    connectionsCount: 6,
    status: 'indexed',
    contentPreview:
      'Always use multi-stage builds with node:22-alpine as the runtime base. Pin SHA digests for base images in CI pipelines and run application processes as a non-root user (UID 1001).',
  },
  {
    id: 'mem-3',
    title: 'React 19 Patterns & Performance Notes',
    type: 'doc',
    fileName: 'react-19-patterns.md',
    sizeLabel: '36 KB',
    createdAt: '2026-12-04T10:12:00Z',
    updatedAt: '2026-12-19T08:45:00Z',
    tags: ['React', 'Frontend', 'TypeScript'],
    summary:
      'Notes on React 19 concurrent rendering, TanStack Query caching strategies, optimistic updates, and component composition best practices.',
    connectionsCount: 5,
    status: 'indexed',
    contentPreview:
      'Prefer server-state management via TanStack Query with staleTime tuned per domain entity. Keep UI state local and colocate derived selectors next to feature modules.',
  },
  {
    id: 'mem-4',
    title: 'Kubernetes Cluster Topology Diagram',
    type: 'image',
    fileName: 'k8s-topology-2026.png',
    sizeLabel: '1.1 MB',
    createdAt: '2026-12-12T13:00:00Z',
    updatedAt: '2026-12-18T17:10:00Z',
    tags: ['Kubernetes', 'AWS', 'Infrastructure'],
    summary:
      'High-resolution diagram mapping ingress controllers, API gateways, worker pods, Redis queues, and observability sidecars.',
    connectionsCount: 7,
    status: 'indexed',
    contentPreview:
      'Visual diagram capturing 3 availability zones, NGINX Ingress routing /api traffic to Express pods, internal gRPC/HTTP calls to FastAPI workers, and Prometheus scraping.',
  },
  {
    id: 'mem-5',
    title: 'MongoDB vs PostgreSQL pgvector Benchmark',
    type: 'pdf',
    fileName: 'db-vector-benchmark.pdf',
    sizeLabel: '1.8 MB',
    createdAt: '2026-11-28T11:25:00Z',
    updatedAt: '2026-12-15T09:50:00Z',
    tags: ['MongoDB', 'Database', 'Cloud Computing'],
    summary:
      'Comparative latency and recall evaluation between MongoDB Atlas Vector Search and PostgreSQL with pgvector HNSW indexes.',
    connectionsCount: 4,
    status: 'needs-review',
    contentPreview:
      'At 500k 768-dim embeddings, HNSW indexing achieved 11.4 ms p95 query latency. Recommend keeping relational metadata and vector embeddings colocated to avoid dual-write drift.',
  },
  {
    id: 'mem-6',
    title: 'AWS Well-Architected Cost Optimization',
    type: 'bookmark',
    fileName: 'aws-well-architected-cost',
    sizeLabel: 'Web link',
    createdAt: '2026-12-01T15:05:00Z',
    updatedAt: '2026-12-14T15:05:00Z',
    tags: ['AWS', 'Cloud Computing'],
    summary:
      'Official checklist covering Savings Plans, Graviton3 compute migration, S3 Intelligent-Tiering, and idle NAT Gateway audits.',
    sourceUrl: 'https://docs.aws.amazon.com/wellarchitected/latest/cost-optimization-pillar/',
    connectionsCount: 4,
    status: 'indexed',
    contentPreview:
      'Saved bookmark highlighting right-sizing strategies for containerized workloads and tagging policies for per-team cost allocation.',
  },
  {
    id: 'mem-7',
    title: 'Node.js Runtime Upgrade RFC (v18 → v22)',
    type: 'doc',
    fileName: 'nodejs-22-upgrade-rfc.md',
    sizeLabel: '22 KB',
    createdAt: '2026-12-17T10:00:00Z',
    updatedAt: '2026-12-22T12:15:00Z',
    tags: ['Node.js', 'Backend', 'Docker'],
    summary:
      'Engineering RFC documenting the migration from Node.js 18 LTS to Node.js 22 LTS, native fetch improvements, and CI matrix changes.',
    connectionsCount: 6,
    status: 'updated',
    contentPreview:
      'Decision: Standardize all backend services on Node.js 22 LTS. Update Docker base images, GitHub Actions workflows, and onboarding docs referencing Node.js 18.',
  },
  {
    id: 'mem-8',
    title: 'System Design: Event-Driven Ingestion',
    type: 'image',
    fileName: 'event-driven-ingestion.png',
    sizeLabel: '890 KB',
    createdAt: '2026-12-06T12:30:00Z',
    updatedAt: '2026-12-13T16:40:00Z',
    tags: ['Architecture', 'Node.js', 'Cloud Computing'],
    summary:
      'Whiteboard sketch of async document chunking, embedding generation, deduplication, and graph entity extraction.',
    connectionsCount: 5,
    status: 'needs-review',
    contentPreview:
      'Sketch showing Express API enqueuing jobs to Redis/BullMQ, Python FastAPI worker generating embeddings, and post-processing updating evolution diffs.',
  },
  {
    id: 'mem-9',
    title: 'React Flow Interactive Graph Docs',
    type: 'bookmark',
    fileName: 'xyflow-react-docs',
    sizeLabel: 'Web link',
    createdAt: '2026-12-09T18:20:00Z',
    updatedAt: '2026-12-09T18:20:00Z',
    tags: ['React', 'Frontend'],
    summary:
      'Reference guide for custom node components, edge labeling, minimaps, and performant graph state updates with @xyflow/react.',
    sourceUrl: 'https://reactflow.dev/learn',
    connectionsCount: 3,
    status: 'indexed',
    contentPreview:
      'Bookmarked section on custom node handles, controlled viewport fitView calls, and memoizing nodeTypes to prevent needless re-renders.',
  },
];

export const dashboardActivityData: ActivityPoint[] = [
  { date: 'Nov 25', memories: 4, connections: 9, changes: 1 },
  { date: 'Nov 29', memories: 6, connections: 14, changes: 2 },
  { date: 'Dec 03', memories: 9, connections: 22, changes: 3 },
  { date: 'Dec 07', memories: 12, connections: 31, changes: 4 },
  { date: 'Dec 11', memories: 15, connections: 42, changes: 6 },
  { date: 'Dec 15', memories: 19, connections: 54, changes: 7 },
  { date: 'Dec 19', memories: 24, connections: 68, changes: 9 },
  { date: 'Dec 23', memories: 29, connections: 84, changes: 12 },
];

export const recentTimeline: TimelineItem[] = [
  {
    id: 'tl-1',
    action: 'Updated runtime note in',
    target: 'Node.js Runtime Upgrade RFC (v18 → v22)',
    time: '18m ago',
    type: 'evolution',
  },
  {
    id: 'tl-2',
    action: 'Flagged older version in',
    target: 'Docker Production Deployment Guide',
    time: '1h ago',
    type: 'review',
  },
  {
    id: 'tl-3',
    action: 'Added 6 connections in',
    target: 'Cloud Architecture Migration Blueprint',
    time: '3h ago',
    type: 'connection',
  },
  {
    id: 'tl-4',
    action: 'Uploaded',
    target: 'Kubernetes Cluster Topology Diagram',
    time: 'Yesterday',
    type: 'upload',
  },
  {
    id: 'tl-5',
    action: 'Revised benchmark notes in',
    target: 'MongoDB vs PostgreSQL pgvector Benchmark',
    time: '2d ago',
    type: 'evolution',
  },
];

export const suggestedQuestions = [
  'Search my saved notes',
  'What did I write about deployment?',
  'Find documents related to React',
  'Compare my older and newer notes',
  'Show notes mentioning Node.js 18',
];

export const initialConversations: ChatConversation[] = [
  {
    id: 'conv-1',
    title: 'Cloud architecture & Docker updates',
    updatedAt: 'Today, 11:42 AM',
    messages: [
      {
        id: 'm-1',
        role: 'user',
        content: 'What changed recently in my cloud architecture and runtime docs?',
        timestamp: '11:40 AM',
      },
      {
        id: 'm-2',
        role: 'assistant',
        content:
          'I found two significant updates across your saved engineering documents:\n\n1. **Node.js Runtime Upgrade (v18 → v22):** Your newest RFC (`nodejs-22-upgrade-rfc.md`) standardizes all backend services on **Node.js 22 LTS** and recommends updating Docker base images to `node:22-alpine`.\n\n2. **AWS Compute Topology:** In `cloud-architecture-v2.pdf`, legacy EC2 bastion hosts were retired in favor of **AWS Systems Manager Session Manager**, and production workloads now target **Amazon EKS** with Horizontal Pod Autoscaling.\n\nNote that 2 older deployment documents still mention Node.js 18—you can review them in **Impact Analysis**.',
        timestamp: '11:41 AM',
        feedback: null,
        citations: [
          {
            id: 'cit-1',
            memoryId: 'mem-7',
            title: 'Node.js Runtime Upgrade RFC (v18 → v22)',
            type: 'doc',
            excerpt: 'Decision: Standardize all backend services on Node.js 22 LTS.',
            updatedAt: 'Dec 22, 2026',
            relevance: 98,
          },
          {
            id: 'cit-2',
            memoryId: 'mem-1',
            title: 'Cloud Architecture Migration Blueprint',
            type: 'pdf',
            excerpt: 'Legacy EC2 bastion hosts have been retired in favor of SSM Session Manager.',
            updatedAt: 'Dec 21, 2026',
            relevance: 94,
          },
        ],
      },
    ],
  },
  {
    id: 'conv-2',
    title: 'React 19 patterns summary',
    updatedAt: 'Yesterday',
    messages: [
      {
        id: 'm-3',
        role: 'user',
        content: 'Show my previous notes about React.',
        timestamp: '4:15 PM',
      },
      {
        id: 'm-4',
        role: 'assistant',
        content:
          'You have 2 focused memories about React:\n\n- **React 19 Patterns & Performance Notes** highlights using TanStack Query for server state with tuned `staleTime` values and keeping UI state colocated inside feature modules.\n- **React Flow Interactive Graph Docs** captures best practices for custom node handles, memoizing `nodeTypes`, and controlled viewport fitting with `@xyflow/react`.',
        timestamp: '4:16 PM',
        feedback: 'up',
        citations: [
          {
            id: 'cit-3',
            memoryId: 'mem-3',
            title: 'React 19 Patterns & Performance Notes',
            type: 'doc',
            excerpt: 'Prefer server-state management via TanStack Query with staleTime tuned per entity.',
            updatedAt: 'Dec 19, 2026',
            relevance: 96,
          },
          {
            id: 'cit-4',
            memoryId: 'mem-9',
            title: 'React Flow Interactive Graph Docs',
            type: 'bookmark',
            excerpt: 'Memoize nodeTypes to prevent needless graph re-renders.',
            updatedAt: 'Dec 9, 2026',
            relevance: 89,
          },
        ],
      },
    ],
  },
];

export function generateMockAssistantReply(query: string): { content: string; citations: Citation[] } {
  const q = query.toLowerCase();

  if (q.includes('cloud') || q.includes('aws')) {
    return {
      content:
        'Based on your saved memories, your **Cloud Architecture** knowledge centers on:\n\n- **Multi-region AWS EKS** with managed node groups and Horizontal Pod Autoscaling.\n- **Cost optimization** via Savings Plans, Graviton3 instances, and S3 Intelligent-Tiering.\n- **Security hardening** by replacing EC2 bastion hosts with AWS Systems Manager Session Manager.',
      citations: [
        {
          id: `cit-${Date.now()}-1`,
          memoryId: 'mem-1',
          title: 'Cloud Architecture Migration Blueprint',
          type: 'pdf',
          excerpt: 'Production workloads now run on Amazon EKS with managed node groups.',
          updatedAt: 'Dec 21, 2026',
          relevance: 97,
        },
        {
          id: `cit-${Date.now()}-2`,
          memoryId: 'mem-6',
          title: 'AWS Well-Architected Cost Optimization',
          type: 'bookmark',
          excerpt: 'Checklist covering Savings Plans, Graviton3, and NAT Gateway audits.',
          updatedAt: 'Dec 14, 2026',
          relevance: 91,
        },
      ],
    };
  }

  if (q.includes('react')) {
    return {
      content:
        'Here is what I found in your **React** notes:\n\n- Use **TanStack Query** for async server state with per-entity `staleTime` tuning.\n- Keep UI state local and colocate derived selectors with feature modules.\n- When building graphs with **@xyflow/react**, memoize `nodeTypes` and use controlled `fitView` helpers for smooth transitions.',
      citations: [
        {
          id: `cit-${Date.now()}-1`,
          memoryId: 'mem-3',
          title: 'React 19 Patterns & Performance Notes',
          type: 'doc',
          excerpt: 'Keep UI state local and colocate derived selectors next to feature modules.',
          updatedAt: 'Dec 19, 2026',
          relevance: 96,
        },
        {
          id: `cit-${Date.now()}-2`,
          memoryId: 'mem-9',
          title: 'React Flow Interactive Graph Docs',
          type: 'bookmark',
          excerpt: 'Custom node handles and memoized nodeTypes prevent needless re-renders.',
          updatedAt: 'Dec 9, 2026',
          relevance: 90,
        },
      ],
    };
  }

  if (q.includes('docker') || q.includes('deploy')) {
    return {
      content:
        'Your **deployment** notes appear in two documents:\n\n- Use **multi-stage builds** with `node:22-alpine` as the runtime base image.\n- Pin **SHA digests** for base images in CI and run containers as a **non-root user (UID 1001)**.\n- Add HTTP healthchecks so Kubernetes readiness probes can roll traffic safely.',
      citations: [
        {
          id: `cit-${Date.now()}-1`,
          memoryId: 'mem-2',
          title: 'Docker Production Deployment Guide',
          type: 'doc',
          excerpt: 'Always use multi-stage builds with node:22-alpine as the runtime base.',
          updatedAt: 'Dec 20, 2026',
          relevance: 99,
        },
        {
          id: `cit-${Date.now()}-2`,
          memoryId: 'mem-7',
          title: 'Node.js Runtime Upgrade RFC (v18 → v22)',
          type: 'doc',
          excerpt: 'Update Docker base images, GitHub Actions workflows, and onboarding docs.',
          updatedAt: 'Dec 22, 2026',
          relevance: 93,
        },
      ],
    };
  }

  if (q.includes('contradict') || q.includes('outdated') || q.includes('changed') || q.includes('compare') || q.includes('older') || q.includes('node')) {
    return {
      content:
        'Two differences show up between your older and newer notes:\n\n1. **Node.js version:** `nodejs-22-upgrade-rfc.md` specifies **Node.js 22 LTS**, while earlier setup notes still reference **Node.js 18**.\n2. **Vector storage:** `db-vector-benchmark.pdf` recommends storing vectors in PostgreSQL instead of maintaining a separate **MongoDB** cluster.\n\nOpen **Impact Analysis** to review the affected files.',
      citations: [
        {
          id: `cit-${Date.now()}-1`,
          memoryId: 'mem-7',
          title: 'Node.js Runtime Upgrade RFC (v18 → v22)',
          type: 'doc',
          excerpt: 'Standardize all backend services on Node.js 22 LTS.',
          updatedAt: 'Dec 22, 2026',
          relevance: 97,
        },
        {
          id: `cit-${Date.now()}-2`,
          memoryId: 'mem-5',
          title: 'MongoDB vs PostgreSQL pgvector Benchmark',
          type: 'pdf',
          excerpt: 'Recommend keeping relational metadata and vector embeddings colocated.',
          updatedAt: 'Dec 15, 2026',
          relevance: 92,
        },
      ],
    };
  }

  return {
    content: `Matching notes for **"${query}"** cover **AWS**, **Docker and Kubernetes deployment**, **React 19**, and the **Node.js 22** upgrade.\n\nSelect a source on the right to read the original passage, or try asking about deployment or version differences.`,
    citations: [
      {
        id: `cit-${Date.now()}-1`,
        memoryId: 'mem-1',
        title: 'Cloud Architecture Migration Blueprint',
        type: 'pdf',
        excerpt: 'Updated multi-region AWS architecture detailing EKS cluster topology.',
        updatedAt: 'Dec 21, 2026',
        relevance: 88,
      },
      {
        id: `cit-${Date.now()}-2`,
        memoryId: 'mem-8',
        title: 'System Design: Event-Driven Ingestion',
        type: 'image',
        excerpt: 'Async document chunking, embedding generation, and entity extraction.',
        updatedAt: 'Dec 13, 2026',
        relevance: 84,
      },
    ],
  };
}

export const initialGraphNodes: Node<GraphEntityData>[] = [
  {
    id: 'cloud',
    type: 'entity',
    position: { x: 420, y: 40 },
    data: {
      label: 'Cloud Computing',
      entityType: 'concept',
      description: 'Core paradigm underpinning scalable hosting, managed databases, and distributed AI pipelines.',
      memoryCount: 5,
      lastUpdated: 'Dec 21, 2026',
      connectedMemories: [
        { id: 'mem-1', title: 'Cloud Architecture Migration Blueprint', type: 'pdf' },
        { id: 'mem-6', title: 'AWS Well-Architected Cost Optimization', type: 'bookmark' },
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
      description: 'Primary cloud provider hosting EKS clusters, networking, S3 storage, and cost governance.',
      memoryCount: 4,
      lastUpdated: 'Dec 21, 2026',
      connectedMemories: [
        { id: 'mem-1', title: 'Cloud Architecture Migration Blueprint', type: 'pdf' },
        { id: 'mem-4', title: 'Kubernetes Cluster Topology Diagram', type: 'image' },
        { id: 'mem-6', title: 'AWS Well-Architected Cost Optimization', type: 'bookmark' },
      ],
      keyFacts: [
        'Legacy EC2 bastion hosts retired in favor of SSM Session Manager.',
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
      description: 'Container orchestration platform managing scaling, ingress routing, and self-healing pods.',
      memoryCount: 3,
      lastUpdated: 'Dec 18, 2026',
      connectedMemories: [
        { id: 'mem-4', title: 'Kubernetes Cluster Topology Diagram', type: 'image' },
        { id: 'mem-1', title: 'Cloud Architecture Migration Blueprint', type: 'pdf' },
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
      description: 'Container runtime and packaging format used across local dev and production deployments.',
      memoryCount: 3,
      lastUpdated: 'Dec 20, 2026',
      connectedMemories: [
        { id: 'mem-2', title: 'Docker Production Deployment Guide', type: 'doc' },
        { id: 'mem-7', title: 'Node.js Runtime Upgrade RFC (v18 → v22)', type: 'doc' },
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
      description: 'UI library powering the EchoVault web application, interactive graph, and query workflows.',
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
      description: 'JavaScript runtime for REST APIs, orchestration services, and async queue producers.',
      memoryCount: 4,
      lastUpdated: 'Dec 22, 2026',
      connectedMemories: [
        { id: 'mem-7', title: 'Node.js Runtime Upgrade RFC (v18 → v22)', type: 'doc' },
        { id: 'mem-2', title: 'Docker Production Deployment Guide', type: 'doc' },
        { id: 'mem-8', title: 'System Design: Event-Driven Ingestion', type: 'image' },
      ],
      keyFacts: [
        'Recently evolved from Node.js 18 LTS to Node.js 22 LTS.',
        'Uses built-in fetch API for downstream AI service checks.',
      ],
    },
  },
  {
    id: 'mongodb',
    type: 'entity',
    position: { x: 700, y: 375 },
    data: {
      label: 'MongoDB',
      entityType: 'database',
      description: 'Document database evaluated in vector search benchmarks against PostgreSQL pgvector.',
      memoryCount: 2,
      lastUpdated: 'Dec 15, 2026',
      connectedMemories: [
        { id: 'mem-5', title: 'MongoDB vs PostgreSQL pgvector Benchmark', type: 'pdf' },
      ],
      keyFacts: [
        'Compared on 768-dim recall and p95 latency at 500k vectors.',
        'Flagged for review to avoid dual-write metadata drift.',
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
    style: { stroke: '#818CF8', strokeWidth: 1.8 },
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
    style: { stroke: '#4F46E5', strokeWidth: 1.8 },
  },
  {
    id: 'e-k8s-docker',
    source: 'kubernetes',
    target: 'docker',
    label: 'runs containers',
    style: { stroke: '#818CF8', strokeWidth: 1.8 },
  },
  {
    id: 'e-react-node',
    source: 'react',
    target: 'nodejs',
    label: 'calls REST API',
    animated: true,
    style: { stroke: '#4F46E5', strokeWidth: 1.8 },
  },
  {
    id: 'e-node-docker',
    source: 'nodejs',
    target: 'docker',
    label: 'deployed as image',
    style: { stroke: '#818CF8', strokeWidth: 1.6 },
  },
  {
    id: 'e-node-mongo',
    source: 'nodejs',
    target: 'mongodb',
    label: 'benchmarked with',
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
