import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Compass, Filter, Search, X } from 'lucide-react';
import { getErrorMessage } from '@/services/apiClient';
import { categoriesService, workshopsService } from '@/services/endpoints';
import { Category, Workshop } from '@/types/api';
import { WorkshopCard } from '@/components/workshop/WorkshopCard';
import { PageHeader } from '@/components/common/PageHeader';
import { Pagination } from '@/components/common/Pagination';
import { SkeletonCard } from '@/components/common/LoadingState';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';

const PAGE_SIZE = 9;

export function WorkshopsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeSearch = searchParams.get('search') || '';
  const activeCategory = searchParams.get('categoryId') || '';
  const activePage = Math.max(1, Number(searchParams.get('page') || 1) || 1);

  const [searchInput, setSearchInput] = useState(activeSearch);
  const [categories, setCategories] = useState<Category[]>([]);
  const [workshops, setWorkshops] = useState<Workshop[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSearchInput(activeSearch);
  }, [activeSearch]);

  useEffect(() => {
    categoriesService
      .listPublic()
      .then(setCategories)
      .catch(() => {
        // Non-fatal: catalog still loads without category filter options
      });
  }, []);

  const loadWorkshops = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await workshopsService.listPublic({
        search: activeSearch || undefined,
        categoryId: activeCategory || undefined,
        page: activePage,
        limit: PAGE_SIZE,
      });
      setWorkshops(res.workshops);
      setTotal(res.meta.total);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load published workshops.'));
    } finally {
      setLoading(false);
    }
  }, [activeSearch, activeCategory, activePage]);

  useEffect(() => {
    void loadWorkshops();
  }, [loadWorkshops]);

  const updateParams = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(updates)) {
      if (value && value.trim()) next.set(key, value.trim());
      else next.delete(key);
    }
    setSearchParams(next);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateParams({ search: searchInput, page: '1' });
  };

  const handleClearFilters = () => {
    setSearchInput('');
    setSearchParams({});
  };

  const hasActiveFilters = Boolean(activeSearch || activeCategory);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <PageHeader
        title="Published Workshops"
        description="Explore upcoming and open workshops. Only published workshops are listed publicly."
        breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Workshops' }]}
      />

      {/* Search & Category Controls */}
      <div className="card mb-8 p-4 sm:p-5">
        <form onSubmit={handleSearchSubmit} className="flex flex-col gap-3 md:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search workshops by title..."
              aria-label="Search workshops by title"
              className="input-field pl-10"
            />
          </div>

          <div className="relative md:w-64">
            <Filter className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <select
              value={activeCategory}
              onChange={(e) => updateParams({ categoryId: e.target.value, page: '1' })}
              aria-label="Filter by category"
              className="input-field appearance-none pl-10 pr-8"
            >
              <option value="">All Categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex gap-2">
            <button type="submit" className="btn-primary flex-1 md:flex-none">
              Search
            </button>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="btn-secondary"
                aria-label="Clear filters"
              >
                <X className="h-4 w-4" />
                Clear
              </button>
            )}
          </div>
        </form>
        <p className="mt-2.5 text-xs text-slate-500">
          Showing {total} published workshop{total === 1 ? '' : 's'}
          {activeSearch ? ` matching "${activeSearch}"` : ''}.
        </p>
      </div>

      {/* Results */}
      {loading ? (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={loadWorkshops} />
      ) : workshops.length === 0 ? (
        <EmptyState
          icon={<Compass className="h-6 w-6" />}
          title={
            activePage > 1
              ? 'No workshops on this page'
              : hasActiveFilters
              ? 'No matching workshops found'
              : 'No published workshops yet'
          }
          description={
            activePage > 1
              ? 'This page exceeds the available results. Return to page 1 to view workshops.'
              : hasActiveFilters
              ? 'Try adjusting your search keywords or selecting a different category.'
              : 'Please check back soon for newly published workshops.'
          }
          action={
            activePage > 1 ? (
              <button
                type="button"
                onClick={() => updateParams({ page: '1' })}
                className="btn-secondary"
              >
                Return to Page 1
              </button>
            ) : hasActiveFilters ? (
              <button type="button" onClick={handleClearFilters} className="btn-secondary">
                Clear All Filters
              </button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {workshops.map((workshop) => (
              <WorkshopCard key={workshop.id} workshop={workshop} />
            ))}
          </div>
          <div className="mt-8">
            <Pagination
              page={activePage}
              limit={PAGE_SIZE}
              total={total}
              onPageChange={(nextPage) => {
                updateParams({ page: String(nextPage) });
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          </div>
        </>
      )}
    </div>
  );
}
