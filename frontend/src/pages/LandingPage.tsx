import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Background, ReactFlow } from '@xyflow/react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  FolderOpen,
  GitBranch,
  MessageSquareText,
} from 'lucide-react';
import { Button } from '../components/common/Button';
import { Logo } from '../components/common/Logo';
import { EntityNode } from '../components/graph/EntityNode';
import { initialGraphEdges, initialGraphNodes } from '../data/mockData';
import { cn } from '../utils/helpers';

type HeroTab = 'vault' | 'query' | 'graph';

const pillars = [
  {
    index: '01',
    title: 'Personal Memory Vault',
    body: 'Upload and preview PDFs, Word documents, presentations, spreadsheets, and images inside your private, user-scoped storage.',
  },
  {
    index: '02',
    title: 'AI document understanding',
    body: 'Automatically read text from documents, slides, spreadsheets, and images so everything is ready to search.',
  },
  {
    index: '03',
    title: 'Cited Q&A',
    body: 'Ask questions across all your files or focus on a single document to get answers with page and slide references.',
  },
  {
    index: '04',
    title: 'Interactive Knowledge Graph',
    body: 'Explore entities and relationships extracted from your documents globally or filtered to an individual file.',
  },
];

export function LandingPage() {
  const [heroTab, setHeroTab] = useState<HeroTab>('vault');
  const nodeTypes = useMemo(() => ({ entity: EntityNode }), []);

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#252923]">
      {/* Minimal Header */}
      <header className="sticky top-0 z-30 border-b border-[#EAE9E3] bg-[#FAF9F6]/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-5 sm:px-8">
          <Link to="/" className="flex items-center">
            <Logo />
          </Link>

          <nav className="hidden items-center gap-7 text-[13px] font-medium text-[#666B63] md:flex">
            <a href="#features" className="transition hover:text-[#252923]">
              Features
            </a>
            <a href="#graph" className="transition hover:text-[#252923]">
              Knowledge Graph
            </a>
            <a href="#security" className="transition hover:text-[#252923]">
              Security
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
      <section className="border-b border-[#EAE9E3] bg-white">
        <div className="mx-auto max-w-6xl px-5 pb-20 pt-16 sm:px-8 lg:pt-24">
          <div className="grid items-start gap-12 lg:grid-cols-12 lg:gap-10">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="lg:col-span-6"
            >
              <p className="font-mono-tech text-[11px] font-medium uppercase tracking-[0.1em] text-[#647660]">
                Personal knowledge workspace
              </p>

              <h1 className="font-editorial mt-4 text-[44px] font-normal leading-[1.05] tracking-[-0.02em] text-[#252923] sm:text-[54px]">
                Store, search, and understand your documents in one place.
              </h1>

              <p className="mt-5 max-w-lg text-[15px] leading-relaxed text-[#666B63]">
                EchoVault organizes your PDFs, Office files, spreadsheets, notes, and images. Search
                semantically across your vault, ask questions with source citations, and explore
                connected topics in an interactive graph.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link to="/dashboard">
                  <Button size="lg">
                    Open workspace
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <a href="#features">
                  <Button variant="secondary" size="lg">
                    Explore features
                  </Button>
                </a>
              </div>

              <div className="mt-10 grid max-w-md grid-cols-3 border-t border-[#EAE9E3] pt-5">
                <div>
                  <p className="font-mono-tech text-lg font-medium text-[#252923] tabular-nums">
                    20+ types
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#8C9088]">Docs, slides, sheets, images</p>
                </div>
                <div>
                  <p className="font-mono-tech text-lg font-medium text-[#252923] tabular-nums">
                    Natural
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#8C9088]">Search by meaning</p>
                </div>
                <div>
                  <p className="font-mono-tech text-lg font-medium text-[#252923] tabular-nums">
                    100%
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#8C9088]">Source-cited answers</p>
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
              <div className="overflow-hidden rounded-lg border border-[#EAE9E3] bg-white shadow-[0_12px_40px_rgba(37,41,35,0.06)]">
                {/* Artifact Tab Bar */}
                <div className="flex items-center justify-between border-b border-[#EAE9E3] bg-[#F3F2EE] px-2 pt-2">
                  <div className="flex items-center gap-1">
                    {(
                      [
                        { id: 'vault', label: 'Memory Vault', icon: FolderOpen },
                        { id: 'query', label: 'Ask EchoVault', icon: MessageSquareText },
                        { id: 'graph', label: 'Knowledge Graph', icon: GitBranch },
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
                              ? 'border-[#EAE9E3] bg-white text-[#252923] -mb-[1px]'
                              : 'border-transparent text-[#666B63] hover:text-[#252923]',
                          )}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          {t.label}
                        </button>
                      );
                    })}
                  </div>
                  <span className="hidden font-mono-tech pb-1.5 pr-2 text-[10px] text-[#8C9088] sm:inline">
                    WORKSPACE
                  </span>
                </div>

                {/* Tab Content */}
                <div className="flex min-h-[300px] flex-col justify-between p-5">
                  {heroTab === 'vault' && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="font-mono-tech text-[11px] text-[#647660]">
                            PRIVATE STORAGE · INDEXED
                          </p>
                          <h3 className="mt-1 text-sm font-semibold text-[#252923]">
                            Organize documents and preview them inline
                          </h3>
                        </div>
                        <span className="font-mono-tech rounded border border-[#879B83]/30 bg-[#EEF3ED] px-2 py-0.5 text-[10px] font-medium text-[#3F593D]">
                          RLS Protected
                        </span>
                      </div>

                      <div className="divide-y divide-[#EAE9E3] rounded-md border border-[#EAE9E3] bg-[#FAF9F6] text-xs">
                        <div className="flex items-center justify-between px-3.5 py-2.5">
                          <span className="font-medium text-[#252923]">
                            System Architecture Notes.pdf
                          </span>
                          <span className="font-mono-tech text-[11px] text-[#647660]">
                            PDF · Ready
                          </span>
                        </div>
                        <div className="flex items-center justify-between px-3.5 py-2.5">
                          <span className="font-medium text-[#252923]">
                            Internship Project Presentation.pptx
                          </span>
                          <span className="font-mono-tech text-[11px] text-[#647660]">
                            PPTX · Ready
                          </span>
                        </div>
                        <div className="flex items-center justify-between px-3.5 py-2.5">
                          <span className="font-medium text-[#252923]">
                            Q4 Research Metrics.xlsx
                          </span>
                          <span className="font-mono-tech text-[11px] text-[#647660]">
                            XLSX · Ready
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between border-t border-[#EAE9E3] pt-2 text-xs text-[#666B63]">
                        <span className="font-mono-tech text-[11px]">
                          PDF, DOCX, PPTX, XLSX, CSV, TXT, MD & Images
                        </span>
                        <Link
                          to="/vault"
                          className="inline-flex items-center gap-1 font-medium text-[#647660] hover:underline"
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
                        <p className="font-mono-tech text-[11px] text-[#8C9088]">QUESTION</p>
                        <p className="mt-1 text-sm font-medium text-[#252923]">
                          What backend technologies are used in the project presentation?
                        </p>
                      </div>
                      <div className="border-l-2 border-[#879B83] pl-4 text-[13px] leading-relaxed text-[#464A43]">
                        The project uses{' '}
                        <span className="font-medium text-[#252923]">Python</span> for core logic
                        and <span className="font-medium text-[#252923]">Gemini API</span> for
                        response generation
                        <sup className="ml-0.5 font-mono-tech text-[10px] font-semibold text-[#647660]">
                          [1]
                        </sup>
                        , paired with{' '}
                        <span className="font-medium text-[#252923]">Firebase</span> for
                        authentication and data storage
                        <sup className="ml-0.5 font-mono-tech text-[10px] font-semibold text-[#647660]">
                          [2]
                        </sup>
                        .
                      </div>
                      <div className="space-y-2 border-t border-[#EAE9E3] pt-3">
                        <p className="font-mono-tech text-[11px] text-[#666B63]">
                          <span className="font-semibold text-[#647660]">[1]</span> Internship Project
                          Presentation.pptx · Slide 13
                        </p>
                        <p className="font-mono-tech text-[11px] text-[#666B63]">
                          <span className="font-semibold text-[#647660]">[2]</span> Internship Project
                          Presentation.pptx · Slide 14
                        </p>
                      </div>
                    </div>
                  )}

                  {heroTab === 'graph' && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-semibold text-[#252923]">
                          All Documents & Single Document views
                        </p>
                        <span className="font-mono-tech rounded border border-[#879B83]/30 bg-[#EEF3ED] px-2 py-0.5 text-[10px] font-medium text-[#3F593D]">
                          INTERACTIVE
                        </span>
                      </div>
                      <div className="divide-y divide-[#EAE9E3] border-y border-[#EAE9E3]">
                        <div className="py-3">
                          <p className="text-xs font-medium text-[#252923]">
                            Entity & relationship extraction
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#666B63]">
                            Inspect people, technologies, projects, and how they connect across files.
                          </p>
                        </div>
                        <div className="py-3">
                          <p className="text-xs font-medium text-[#252923]">
                            Direct source navigation
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#666B63]">
                            Click any entity to view its linked documents and jump straight to the page or slide.
                          </p>
                        </div>
                      </div>
                      <Link
                        to="/graph"
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#647660] hover:underline"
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

      {/* Architectural Hairline Grid: Core Features */}
      <section id="features" className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
        <div className="max-w-xl">
          <p className="font-mono-tech text-[11px] font-medium uppercase tracking-[0.1em] text-[#647660]">
            Core capabilities
          </p>
          <h2 className="font-editorial mt-3 text-3xl font-normal tracking-[-0.02em] text-[#252923] sm:text-4xl">
            Everything needed to organize and query personal knowledge.
          </h2>
        </div>

        <div className="mt-12 grid border-t border-[#EAE9E3] md:grid-cols-2">
          {pillars.map((pillar, idx) => (
            <div
              key={pillar.index}
              className={cn(
                'border-b border-[#EAE9E3] py-8',
                idx % 2 === 0 ? 'md:border-r md:pr-10' : 'md:pl-10',
              )}
            >
              <span className="font-mono-tech text-xs font-medium text-[#8C9088]">
                {pillar.index}
              </span>
              <h3 className="mt-3 text-base font-semibold tracking-[-0.01em] text-[#252923]">
                {pillar.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#666B63]">{pillar.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Interactive Knowledge Graph Frame */}
      <section id="graph" className="border-y border-[#EAE9E3] bg-white py-20">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="font-mono-tech text-[11px] font-medium uppercase tracking-[0.1em] text-[#647660]">
                Connected topics
              </p>
              <h2 className="font-editorial mt-2 text-3xl font-normal tracking-[-0.02em] text-[#252923]">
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

          <div className="mt-8 h-[420px] overflow-hidden rounded-lg border border-[#EAE9E3] bg-[#FAF9F6]">
            <ReactFlow
              defaultNodes={initialGraphNodes}
              defaultEdges={initialGraphEdges}
              nodeTypes={nodeTypes}
              fitView
              fitViewOptions={{ padding: 0.22 }}
              proOptions={{ hideAttribution: true }}
            >
              <Background color="#D7D5CC" gap={20} size={1} />
            </ReactFlow>
          </div>
        </div>
      </section>

      {/* Security & Get Started Strip */}
      <section id="security" className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
        <div className="flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
          <div className="max-w-lg">
            <p className="font-mono-tech text-[11px] font-medium uppercase tracking-[0.1em] text-[#647660]">
              Private by design
            </p>
            <h2 className="font-editorial mt-2 text-3xl font-normal tracking-[-0.02em] text-[#252923]">
              Your documents stay isolated to your account.
            </h2>
            <ul className="mt-5 space-y-2.5 text-sm text-[#464A43]">
              {[
                'Private file storage and user-scoped Row Level Security',
                'Semantic search and RAG answers grounded in your uploads',
                'Interactive Knowledge Graph across all files or a single document',
              ].map((line) => (
                <li key={line} className="flex items-center gap-2.5">
                  <Check className="h-4 w-4 shrink-0 text-[#3F593D]" />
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
                Open workspace
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Minimal Footer */}
      <footer className="border-t border-[#EAE9E3] bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 py-7 sm:flex-row sm:px-8">
          <Logo />
          <p className="text-center text-xs text-[#666B63]">
            © {new Date().getFullYear()} EchoVault. All rights reserved. Built with{' '}
            <span className="text-[#647660]" aria-label="love">
              ♥
            </span>{' '}
            by{' '}
            <span className="font-medium text-[#252923] transition-colors hover:text-[#647660]">
              Sriram Gandham
            </span>
            .
          </p>
          <div className="flex items-center gap-5 text-xs text-[#666B63]">
            <Link to="/dashboard" className="transition hover:text-[#252923]">
              Dashboard
            </Link>
            <Link to="/login" className="transition hover:text-[#252923]">
              Sign in
            </Link>
            <Link to="/register" className="transition hover:text-[#252923]">
              Register
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
