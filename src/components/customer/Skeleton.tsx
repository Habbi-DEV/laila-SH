export function ProductCardSkeleton() {
  return (
    <div className="rounded-2xl overflow-hidden bg-white shadow-[0_14px_36px_-6px_rgba(0,0,0,0.22)]">
      <div className="relative aspect-[4/5]">
        <div className="w-full h-full shimmer" />
      </div>
      <div className="p-3 space-y-2">
        <div className="h-3 w-3/4 rounded-full shimmer" />
        <div className="h-3 w-1/3 rounded-full shimmer" />
        <div className="h-4 w-1/2 rounded-full shimmer" />
        <div className="h-8 w-full rounded-full shimmer" />
      </div>
    </div>
  );
}

export function ProductGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-4">
      {Array.from({ length: count }).map((_, i) => <ProductCardSkeleton key={i} />)}
    </div>
  );
}

export function OrderRowSkeleton() {
  return (
    <div className="rounded-2xl border border-black shadow-md p-4 flex items-center gap-3">
      <div className="w-16 h-16 rounded-xl shimmer shrink-0" />
      <div className="flex-1 space-y-2">
        <div className="h-3 w-2/3 rounded-full shimmer" />
        <div className="h-3 w-1/3 rounded-full shimmer" />
        <div className="h-3 w-1/4 rounded-full shimmer" />
      </div>
    </div>
  );
}

export function OrderListSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: count }).map((_, i) => <OrderRowSkeleton key={i} />)}
    </div>
  );
}

export function ProductDetailSkeleton() {
  return (
    <div className="md:grid md:grid-cols-2 md:gap-8">
      <div className="h-[min(calc(82.8vw+42px),56svh)] md:h-auto md:mx-auto md:w-[min(100%,max(336px,calc(80dvh-208px)))] md:aspect-[4/5] md:rounded-3xl shimmer" />
      <div className="relative -mt-[42px] md:mt-0 rounded-t-[42px] md:rounded-3xl bg-white px-5 pt-6 md:p-7 space-y-5">
        <div className="h-6 w-3/5 rounded-full shimmer" />
        <div className="h-8 w-2/5 rounded-full shimmer" />
        <div className="grid grid-cols-4 gap-2">
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-13 rounded-2xl shimmer" />)}
        </div>
        <div className="grid grid-cols-3 gap-2">
          {Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-24 rounded-2xl shimmer" />)}
        </div>
      </div>
    </div>
  );
}
