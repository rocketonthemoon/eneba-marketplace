import { WishlistHeart } from '@/features/wishlist';
import type { ProductSummary } from '@/shared/types';
import { ProductCard as Card } from '@/shared/ui/ProductCard';

/** The shared product card with the wishlist heart, for catalog pages. */
export function ProductCard({ product, large = false }: { product: ProductSummary; large?: boolean }) {
  return <Card product={product} large={large} heart={(layout) => <WishlistHeart productId={product.id} title={product.title} layout={layout} />} />;
}
