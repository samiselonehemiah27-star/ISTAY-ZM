import { useEffect, useState } from 'react';
import { AlertTriangle, Loader2, Search, ShieldCheck } from 'lucide-react';
import type { CurrencyCode, Lodge } from '../types.ts';
import { searchWithAi } from '../lib/api.ts';
import { LodgeCard } from './LodgeCard.tsx';

interface AiSearchViewProps {
  initialQuery?: string;
  allLodges: Lodge[];
  currency: CurrencyCode;
  savedIds: string[];
  onToggleSave: (id: string) => void;
  onInspect: (lodge: Lodge) => void;
  onReserve: (lodge: Lodge) => void;
}

const SAMPLE_PROMPTS = [
  'South Luangwa walking safari lodge with Starlink',
  'Lusaka hotel under K5,500 with 24/7 solar backup',
  'Livingstone riverfront resort with boat transfer',
  'Quiet eco-camp with electric safari boat in Kafue'
];

export function AiSearchView({
  initialQuery = '',
  allLodges,
  currency,
  savedIds,
  onToggleSave,
  onInspect,
  onReserve
}: AiSearchViewProps) {
  const [query, setQuery] = useState(initialQuery);
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState(
    'Describe your trip in plain language. Every result is grounded strictly against verified Zambian inventory.'
  );
  const [signals, setSignals] = useState<string[]>([]);
  const [redactions, setRedactions] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<Lodge[]>(allLodges);
  const [hasSearched, setHasSearched] = useState(false);

  const executeSearch = async (text: string) => {
    const clean = text.trim();
    if (clean.length < 2) return;
    setLoading(true);
    setError(null);
    setHasSearched(true);
    try {
      const response = await searchWithAi(clean, currency);
      setSummary(response.conciergeSummary);
      setSignals(response.appliedSignals);
      setRedactions(response.redactionsApplied);
      setResults(response.results);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process AI search.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialQuery.trim().length >= 2) {
      setQuery(initialQuery);
      void executeSearch(initialQuery);
    }
  }, [initialQuery]);

  useEffect(() => {
    if (!hasSearched) {
      setResults(allLodges);
    }
  }, [allLodges, hasSearched]);

  return (
    <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:py-12">
      <div className="max-w-3xl">
        <p className="text-xs font-medium text-[#007A4D] dark:text-[#34D399]">
          AI Search · Prompt & PII Guardrails Active
        </p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl dark:text-slate-100">
          Find verified Zambian stays by describing your trip
        </h1>
        <p className="mt-3 text-[15px] leading-relaxed text-slate-600 dark:text-slate-400">
          NRC numbers, phone numbers, emails, and card digits are automatically scrubbed before any query leaves our server for AI matching.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void executeSearch(query);
        }}
        className="mt-6 flex flex-col gap-3 sm:flex-row"
      >
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            maxLength={280}
            placeholder="e.g. Riverside lodge near Livingstone under K15,000 with Starlink..."
            className="min-h-[50px] w-full rounded-xl border border-[#0F172A]/20 bg-white pl-11 pr-4 text-sm text-slate-900 shadow-sm focus:border-[#00AA6C] focus:outline-none focus:ring-2 focus:ring-[#00AA6C]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
          />
        </div>
        <button
          type="submit"
          disabled={loading || query.trim().length < 2}
          className="flex min-h-[50px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#007A4D] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#006640] disabled:opacity-60"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          <span>{loading ? 'Searching...' : 'Search Stays'}</span>
        </button>
      </form>

      <div className="mt-4 flex flex-wrap gap-2">
        {SAMPLE_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => {
              setQuery(prompt);
              void executeSearch(prompt);
            }}
            className="min-h-[36px] rounded-lg border border-[#E6E4DD] bg-white px-3 py-1.5 text-left text-xs font-medium text-slate-700 transition-colors hover:border-[#00AA6C] hover:text-[#007A4D] dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-[#00AA6C] dark:hover:text-[#34D399]"
          >
            {prompt}
          </button>
        ))}
      </div>

      {error ? (
        <div className="mt-6 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900 dark:border-red-900 dark:bg-red-950/60 dark:text-red-200">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-700 dark:text-red-400" />
          <div>
            <p className="font-semibold">Search could not be completed</p>
            <p className="mt-0.5 text-xs text-red-800 dark:text-red-300">{error}</p>
          </div>
        </div>
      ) : (
        <div className="mt-6 border-y border-[#E6E4DD] py-4 dark:border-slate-800">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#007A4D] dark:text-[#34D399]" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{summary}</p>
              {signals.length > 0 || redactions > 0 ? (
                <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
                  {signals.join(' · ')}
                  {redactions > 0
                    ? `${signals.length > 0 ? ' · ' : ''}${redactions} sensitive field${redactions === 1 ? '' : 's'} automatically redacted before AI processing`
                    : ''}
                </p>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {loading ? (
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((idx) => (
            <div key={idx} className="h-96 animate-pulse rounded-2xl border border-[#E6E4DD] bg-white dark:border-slate-800 dark:bg-slate-900" />
          ))}
        </div>
      ) : results.length === 0 ? (
        <div className="mt-10 rounded-2xl border border-[#E6E4DD] bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
          <p className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
            No verified properties matched every constraint
          </p>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Try loosening your budget or choosing a different Zambian province.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setHasSearched(false);
              setSignals([]);
              setRedactions(0);
              setError(null);
              setResults(allLodges);
              setSummary('Showing all verified Zambian hotels and lodges.');
            }}
            className="mt-5 min-h-[44px] rounded-lg bg-[#0F172A] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#007A4D] dark:bg-[#00AA6C] dark:text-slate-950 dark:hover:bg-[#34D399]"
          >
            Show All Stays
          </button>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {results.map((lodge) => (
            <LodgeCard
              key={lodge.id}
              lodge={lodge}
              currency={currency}
              isSaved={savedIds.includes(lodge.id)}
              onToggleSave={onToggleSave}
              onInspect={onInspect}
              onReserve={onReserve}
            />
          ))}
        </div>
      )}
    </section>
  );
}
