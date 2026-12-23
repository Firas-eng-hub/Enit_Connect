import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Program } from '@/entities/program';
import { programPath } from '../lib';
import { ProgramBanner } from './ProgramBanner';

/** A program with direct links to its topics. */
export function ProgramCard({ program }: { program: Program }) {
  return (
    <section className="flex flex-col overflow-hidden rounded-lg border border-line bg-surface">
      <ProgramBanner program={program} />
      <div className="px-5 pb-3 pt-4">
        <h2 className="break-words text-lg md:text-lg" dir="auto">
          <Link to={programPath(program.id)} className="hover:underline">
            {program.name}
          </Link>
        </h2>
        {program.summary && (
          <p className="mt-1 text-sm" dir="auto">
            {program.summary}
          </p>
        )}
      </div>
      <ul className="border-t border-line p-2">
        {program.pages.map((page) => (
          <li key={page.id}>
            <Link
              to={programPath(program.id, page.id)}
              className="flex items-center justify-between gap-3 rounded-md px-3 py-2 text-sm font-medium text-ink hover:bg-canvas"
            >
              <span className="min-w-0 break-words" dir="auto">
                {page.title}
              </span>
              <ChevronRight className="h-4 w-4 flex-shrink-0 text-neutral-400 rtl:-scale-x-100" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
