import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Background, ReactFlow } from '@xyflow/react';
import { motion } from 'framer-motion';
import { ArrowRight, ArrowUpRight, Check, GitCompare, MessageSquareText, GitBranch } from 'lucide-react';
import { Button } from '../components/common/Button';
import { Logo } from '../components/common/Logo';
import { EntityNode } from '../components/graph/EntityNode';
import { initialGraphEdges, initialGraphNodes } from '../data/mockData';
import { cn } from '../utils/helpers';

type HeroTab = 'diff' | 'query' | 'impact';

const pillars = [
  {
    index: '01',
    title: 'Versioned history',
    body: 'Notes and documents keep their earlier versions alongside timestamps and source files, so you can see when a decision changed.',
  },
  {
    index: '02',
    title: 'Connected topics',
    body: 'When a technical note mentions Docker, AWS, or Node.js, EchoVault links it to other documents covering those same topics.',
  },
  {
    index: '03',
    title: 'Conflict checks',
    body: 'If a newer file disagrees with an older note, both statements are shown side by side for review.',
  },
  {
    index: '04',
    title: 'Source-linked answers',
    body: 'Questions return concise summaries tied directly to the saved passages they came from.',
  },
];

export function LandingPage() {
  const [heroTab, setHeroTab] = useState<HeroTab>('diff');
  const nodeTypes = useMemo(() => ({ entity: EntityNode }), []);

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#111827]">
      {/* Minimal Header */}
      <header className="sticky top-0 z-30 border-b border-[#E4E7EC] bg-[#FAFAFA]/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-5 sm:px-8">
          <Link to="/" className="flex items-center">
            <Logo />
          </Link>

          <nav className="hidden items-center gap-7 text-[13px] font-medium text-[#5B6472] md:flex">
            <a href="#difference" className="transition hover:text-[#111827]">
              Why EchoVault
            </a>
            <a href="#evolution" className="transition hover:text-[#111827]">
              Evolution
            </a>
            <a href="#graph" className="transition hover:text-[#111827]">
              Knowledge Graph
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <Link to="/login">
              <Button variant="ghost" size="sm">
                Sign in
              </Button>
            </Link>
            <Link to="/dashboard">
              <Button size="sm">
                Open workspace
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Asymmetrical Editorial Hero */}
      <section className="border-b border-[#E4E7EC] bg-white">
        <div className="mx-auto max-w-6xl px-5 pb-20 pt-16 sm:px-8 lg:pt-24">
          <div className="grid items-start gap-12 lg:grid-cols-12 lg:gap-10">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="lg:col-span-6"
            >
              <p className="font-mono-tech text-[11px] font-medium uppercase tracking-[0.1em] text-[#4F46E5]">
                Personal documentation workspace
              </p>

              <h1 className="font-editorial mt-4 text-[44px] font-normal leading-[1.05] tracking-[-0.02em] text-[#111827] sm:text-[56px]">
                Keep track of your notes, links, and what changed.
              </h1>

              <p className="mt-5 max-w-lg text-[15px] leading-relaxed text-[#5B6472]">
                EchoVault organizes PDFs, notes, images, and bookmarks in one place. It links
                related topics, records when facts change, and flags older documents that may
                need updating.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link to="/dashboard">
                  <Button size="lg">
                    Open workspace
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <a href="#difference">
                  <Button variant="secondary" size="lg">
                    How it works
                  </Button>
                </a>
              </div>

              <div className="mt-10 grid max-w-md grid-cols-3 border-t border-[#E4E7EC] pt-5">
                <div>
                  <p className="font-mono-tech text-lg font-medium text-[#111827] tabular-nums">v18→22</p>
                  <p className="mt-0.5 text-[11px] text-[#8B95A5]">Version diffs</p>
                </div>
                <div>
                  <p className="font-mono-tech text-lg font-medium text-[#111827] tabular-nums">100%</p>
                  <p className="mt-0.5 text-[11px] text-[#8B95A5]">With source links</p>
                </div>
                <div>
                  <p className="font-mono-tech text-lg font-medium text-[#111827] tabular-nums">4 types</p>
                  <p className="mt-0.5 text-[11px] text-[#8B95A5]">PDF, note, image, link</p>
                </div>
              </div>
            </motion.div>

            {/* Interactive Product Artifact */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.1 }}
              className="lg:col-span-6"
            >
              <div className="overflow-hidden rounded-lg border border-[#D0D5DD] bg-white shadow-[0_12px_40px_rgba(17,24,39,0.06)]">
                {/* Artifact Tab Bar */}
                <div className="flex items-center justify-between border-b border-[#E4E7EC] bg-[#F4F5F7] px-2 pt-2">
                  <div className="flex items-center gap-1">
                    {(
                      [
                        { id: 'diff', label: 'Change Diff', icon: GitCompare },
                        { id: 'query', label: 'Research Answer', icon: MessageSquareText },
                        { id: 'impact', label: 'Blast Radius', icon: GitBranch },
                      ] as const
                    ).map((t) => {
                      const Icon = t.icon;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setHeroTab(t.id)}
                          className={cn(
                            'inline-flex items-center gap-1.5 rounded-t-md border-x border-t px-3 py-1.5 text-xs font-medium transition cursor-pointer',
                            heroTab === t.id
                              ? 'border-[#E4E7EC] bg-white text-[#111827] -mb-[1px]'
                              : 'border-transparent text-[#5B6472] hover:text-[#111827]',
                          )}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          {t.label}
                        </button>
                      );
                    })}
                  </div>
                  <span className="hidden font-mono-tech pb-1.5 pr-2 text-[10px] text-[#8B95A5] sm:inline">
                    MEM-07
                  </span>
                </div>

                {/* Tab Content */}
                <div className="p-5 min-h-[300px] flex flex-col justify-between">
                  {heroTab === 'diff' && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="font-mono-tech text-[11px] text-[#4F46E5]">
                            EVOLUTION · DEC 22, 2026
                          </p>
                          <h3 className="mt-1 text-sm font-semibold text-[#111827]">
                            Node.js runtime standard upgraded
                          </h3>
                        </div>
                        <span className="font-mono-tech rounded border border-[#16A34A]/20 bg-[#F0FDF4] px-2 py-0.5 text-[10px] font-medium text-[#15803D]">
                          98% conf
                        </span>
                      </div>

                      <div className="overflow-hidden rounded-md border border-[#E4E7EC] font-mono-tech text-[12px]">
                        <div className="flex gap-3 border-b border-[#E4E7EC] bg-[#FEF2F2]/75 px-3.5 py-2.5 text-[#991B1B]">
                          <span className="select-none font-bold">−</span>
                          <span>Project uses Node.js 18 LTS and node:18-alpine base images.</span>
                        </div>
                        <div className="flex gap-3 bg-[#F0FDF4]/80 px-3.5 py-2.5 text-[#166534]">
                          <span className="select-none font-bold">+</span>
                          <span>Standardize all API services on Node.js 22 LTS and node:22-alpine.</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-xs text-[#5B6472] pt-2 border-t border-[#E4E7EC]">
                        <span className="font-mono-tech text-[11px]">nodejs-22-upgrade-rfc.md</span>
                        <Link
                          to="/vault"
                          className="inline-flex items-center gap-1 font-medium text-[#4F46E5] hover:underline"
                        >
                          Open Memory Vault
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>
                  )}

                  {heroTab === 'query' && (
                    <div className="space-y-4">
                      <div>
                        <p className="font-mono-tech text-[11px] text-[#8B95A5]">QUESTION</p>
                        <p className="mt-1 text-sm font-medium text-[#111827]">
                          Which cloud deployment practices changed recently?
                        </p>
                      </div>
                      <div className="border-l-2 border-[#4F46E5] pl-4 text-[13px] leading-relaxed text-[#374151]">
                        Legacy EC2 bastion hosts were retired in favor of{' '}
                        <span className="font-medium text-[#111827]">AWS SSM Session Manager</span>
                        <sup className="ml-0.5 font-mono-tech text-[10px] font-semibold text-[#4F46E5]">[1]</sup>,
                        while containerized Node.js APIs now standardize on{' '}
                        <span className="font-medium text-[#111827]">node:22-alpine</span>
                        <sup className="ml-0.5 font-mono-tech text-[10px] font-semibold text-[#4F46E5]">[2]</sup>.
                      </div>
                      <div className="space-y-2 border-t border-[#E4E7EC] pt-3">
                        <p className="font-mono-tech text-[11px] text-[#5B6472]">
                          <span className="text-[#4F46E5] font-semibold">[1]</span> cloud-architecture-v2.pdf · p.14
                        </p>
                        <p className="font-mono-tech text-[11px] text-[#5B6472]">
                          <span className="text-[#4F46E5] font-semibold">[2]</span> nodejs-22-upgrade-rfc.md · Decision
                        </p>
                      </div>
                    </div>
                  )}

                  {heroTab === 'impact' && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-semibold text-[#111827]">2 memories affected</p>
                        <span className="font-mono-tech rounded border border-[#DC2626]/20 bg-[#FEF2F2] px-2 py-0.5 text-[10px] font-medium text-[#B91C1C]">
                          HIGH
                        </span>
                      </div>
                      <div className="divide-y divide-[#E4E7EC] border-y border-[#E4E7EC]">
                        <div className="py-3">
                          <p className="text-xs font-medium text-[#111827]">
                            Docker Production Deployment Guide
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#5B6472]">
                            Dockerfile snippet still pins legacy node:18-alpine.
                          </p>
                        </div>
                        <div className="py-3">
                          <p className="text-xs font-medium text-[#111827]">
                            System Design: Event-Driven Ingestion
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#5B6472]">
                            Worker annotations reference Node.js 18 compatibility.
                          </p>
                        </div>
                      </div>
                      <Link
                        to="/graph"
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#4F46E5] hover:underline"
                      >
                        Explore Knowledge Graph
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Architectural Hairline Grid: What Makes EchoVault Different */}
      <section id="difference" className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
        <div className="max-w-xl">
          <p className="font-mono-tech text-[11px] font-medium uppercase tracking-[0.1em] text-[#4F46E5]">
            How it works
          </p>
          <h2 className="font-editorial mt-3 text-3xl font-normal tracking-[-0.02em] text-[#111827] sm:text-4xl">
            Built for notes that change over time.
          </h2>
        </div>

        <div className="mt-12 grid border-t border-[#E4E7EC] md:grid-cols-2">
          {pillars.map((pillar, idx) => (
            <div
              key={pillar.index}
              className={cn(
                'border-b border-[#E4E7EC] py-8',
                idx % 2 === 0 ? 'md:border-r md:pr-10' : 'md:pl-10',
              )}
            >
              <span className="font-mono-tech text-xs font-medium text-[#8B95A5]">
                {pillar.index}
              </span>
              <h3 className="mt-3 text-base font-semibold tracking-[-0.01em] text-[#111827]">
                {pillar.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#5B6472]">{pillar.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Interactive Knowledge Graph Frame */}
      <section id="graph" className="border-y border-[#E4E7EC] bg-white py-20">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="font-mono-tech text-[11px] font-medium uppercase tracking-[0.1em] text-[#4F46E5]">
                Connected topics
              </p>
              <h2 className="font-editorial mt-2 text-3xl font-normal tracking-[-0.02em] text-[#111827]">
                Explore relationships between files.
              </h2>
            </div>
            <Link to="/graph">
              <Button variant="secondary" size="sm">
                Open interactive graph
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>

          <div className="mt-8 h-[420px] overflow-hidden rounded-lg border border-[#E4E7EC] bg-[#FAFAFA]">
            <ReactFlow
              defaultNodes={initialGraphNodes}
              defaultEdges={initialGraphEdges}
              nodeTypes={nodeTypes}
              fitView
              fitViewOptions={{ padding: 0.22 }}
              proOptions={{ hideAttribution: true }}
            >
              <Background color="#D0D5DD" gap={20} size={1} />
            </ReactFlow>
          </div>
        </div>
      </section>

      {/* Evolution Strip */}
      <section id="evolution" className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
        <div className="flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
          <div className="max-w-lg">
            <p className="font-mono-tech text-[11px] font-medium uppercase tracking-[0.1em] text-[#4F46E5]">
              Change review
            </p>
            <h2 className="font-editorial mt-2 text-3xl font-normal tracking-[-0.02em] text-[#111827]">
              Find older notes that conflict with newer ones.
            </h2>
            <ul className="mt-5 space-y-2.5 text-sm text-[#374151]">
              {[
                'Information history across PDFs, notes, and bookmarks',
                'Severity labels and direct dependency links',
                'Approve or dismiss review items in one click',
              ].map((line) => (
                <li key={line} className="flex items-center gap-2.5">
                  <Check className="h-4 w-4 text-[#15803D] shrink-0" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link to="/register">
              <Button size="lg">
                Create account
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link to="/dashboard">
              <Button variant="secondary" size="lg">
                Explore live demo
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Minimal Footer */}
      <footer className="border-t border-[#E4E7EC] bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 py-7 sm:flex-row sm:px-8">
          <Logo />
          <p className="text-xs text-[#8B95A5]">
            © {new Date().getFullYear()} EchoVault
          </p>
          <div className="flex items-center gap-5 text-xs text-[#5B6472]">
            <Link to="/dashboard" className="hover:text-[#111827]">
              Dashboard
            </Link>
            <Link to="/login" className="hover:text-[#111827]">
              Sign in
            </Link>
            <Link to="/register" className="hover:text-[#111827]">
              Register
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
